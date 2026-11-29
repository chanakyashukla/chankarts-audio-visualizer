// Live Performance Mode: native audio capture (CPAL) + real-time DSP.
//
// Architecture:
//   Audio device → CPAL input stream → RT-safe ring buffer (rtrb)
//   → analysis thread (windowed FFT, bands, beat detection)
//   → compact analysis events to the frontend at ~60 Hz.
//
// The capture callback never allocates and never blocks: it pushes samples
// into the ring buffer only. All FFT work runs outside the audio callback.
// Live audio is never recorded, saved or transmitted.

use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex};

use cpal::traits::{DeviceTrait, HostTrait, StreamTrait};
use rustfft::{num_complex::Complex, Fft, FftPlanner};
use serde::Serialize;
use tauri::Emitter;

pub const BAND_COUNT: usize = 64;
pub const FFT_SIZE: usize = 2048;
pub const SPECTRUM_BINS_OUT: usize = 128;

/* ----------------------------- data types ----------------------------- */

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveDeviceInfo {
    pub name: String,
    pub is_default: bool,
    pub max_input_channels: u16,
    pub sample_rates: Vec<u32>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveBeat {
    pub pulse: f32,
    pub strength: f32,
    pub bpm: f32,
    pub is_beat: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveAnalysis {
    pub bands: Vec<f32>,
    pub spectrum: Vec<f32>,
    pub bass: f32,
    pub mid: f32,
    pub treble: f32,
    pub rms: f32,
    pub peak: f32,
    pub energy: f32,
    pub centroid: f32,
    pub flux: f32,
    pub beat: LiveBeat,
    pub waveform: Vec<f32>,
    pub left: f32,
    pub right: f32,
    pub width: f32,
    pub clip: bool,
    pub noise_floor: f32,
    pub signal_detected: bool,
    pub time_ms: u64,
}

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveCaptureConfig {
    /// None = system default input.
    pub device: Option<String>,
    /// 1 = mono, 2 = stereo (negotiated against device support).
    pub channels: u16,
    /// Preferred sample rate; falls back to the device default.
    pub sample_rate: Option<u32>,
}

/* ------------------------------- state -------------------------------- */

pub struct LiveSession {
    pub stop: Arc<AtomicBool>,
    pub device_name: String,
    pub channels: u16,
    pub sample_rate: u32,
    /// Signals the dedicated capture thread to drop the stream and exit.
    /// (cpal::Stream is !Send on macOS - it lives and dies on its own thread.)
    pub stop_tx: std::sync::mpsc::Sender<()>,
}

#[derive(Default)]
pub struct LiveState(pub Mutex<Option<LiveSession>>);

/* --------------------------- device listing --------------------------- */

fn input_devices() -> Vec<cpal::Device> {
    let host = cpal::default_host();
    host.input_devices().map(|it| it.collect()).unwrap_or_default()
}

pub fn list_devices() -> Result<Vec<LiveDeviceInfo>, String> {
    let host = cpal::default_host();
    let default_name = host
        .default_input_device()
        .and_then(|d| d.name().ok());
    let mut out = Vec::new();
    for device in input_devices() {
        let name = device.name().unwrap_or_else(|_| "Unknown input".to_string());
        let default_input = device.default_input_config().ok();
        let max_input_channels = default_input
            .as_ref()
            .map(|c| c.channels())
            .unwrap_or(0);
        let mut sample_rates = vec![44100, 48000];
        if let Ok(configs) = device.supported_input_configs() {
            for c in configs {
                let range = c.min_sample_rate().0..=c.max_sample_rate().0;
                for r in [44100u32, 48000, 88200, 96000] {
                    if range.contains(&r) && !sample_rates.contains(&r) {
                        sample_rates.push(r);
                    }
                }
            }
        }
        sample_rates.sort_unstable();
        out.push(LiveDeviceInfo {
            is_default: default_name.as_deref() == Some(name.as_str()),
            name,
            max_input_channels,
            sample_rates,
        });
    }
    Ok(out)
}

/* ------------------------------ analysis ------------------------------ */

struct BeatTracker {
    history: Vec<f32>,
    last_beat: f64,
    intervals: Vec<f64>,
    bpm: f32,
    strength: f32,
}

impl BeatTracker {
    fn new() -> Self {
        Self {
            history: Vec::with_capacity(64),
            last_beat: -10.0,
            intervals: Vec::with_capacity(24),
            bpm: 0.0,
            strength: 0.0,
        }
    }

    fn push(&mut self, flux: f32, time: f64) -> LiveBeat {
        self.history.push(flux);
        if self.history.len() > 48 {
            self.history.remove(0);
        }
        let n = self.history.len() as f32;
        let mean = self.history.iter().sum::<f32>() / n;
        let var = self
            .history
            .iter()
            .map(|v| (v - mean) * (v - mean))
            .sum::<f32>()
            / n;
        let std = var.sqrt();
        let threshold = mean + 1.35 * std;

        let mut is_beat = false;
        let dt = time - self.last_beat;
        if self.history.len() > 24 && flux > threshold && flux > mean * 1.2 && dt > 0.22 {
            is_beat = true;
            self.last_beat = time;
            self.strength = ((flux - threshold) / (std * 3.0 + 1e-6)).min(1.0);
            if dt > 0.25 && dt < 2.5 {
                self.intervals.push(dt);
                if self.intervals.len() > 24 {
                    self.intervals.remove(0);
                }
                let mut sorted = self.intervals.clone();
                sorted.sort_by(|a, b| a.partial_cmp(b).unwrap());
                let median = sorted[sorted.len() / 2];
                let instant = (60.0 / median) as f32;
                self.bpm = if self.bpm == 0.0 {
                    instant
                } else {
                    self.bpm * 0.85 + instant * 0.15
                };
            }
        }
        let pulse = (1.0 - (time - self.last_beat) as f32 / 0.38).max(0.0);
        LiveBeat {
            pulse: if is_beat { 1.0 } else { pulse },
            strength: self.strength,
            bpm: self.bpm,
            is_beat,
        }
    }
}

struct Analyzer {
    fft: Arc<dyn Fft<f32>>,
    window: Vec<f32>,
    prev_spectrum: Vec<f32>,
    smooth_spectrum: Vec<f32>,
    beat: BeatTracker,
    noise_floor: f32,
    samples_seen: u64,
}

impl Analyzer {
    fn new() -> Self {
        let mut planner = FftPlanner::new();
        let fft = planner.plan_fft_forward(FFT_SIZE);
        let window = (0..FFT_SIZE)
            .map(|i| 0.5 * (1.0 - ((2.0 * std::f32::consts::PI * i as f32) / (FFT_SIZE as f32 - 1.0)).cos()))
            .collect();
        Self {
            fft,
            window,
            prev_spectrum: vec![0.0; FFT_SIZE / 2],
            smooth_spectrum: vec![0.0; FFT_SIZE / 2],
            beat: BeatTracker::new(),
            noise_floor: 0.0,
            samples_seen: 0,
        }
    }

    fn analyze(&mut self, mono: &[f32], left_rms: f32, right_rms: f32, sample_rate: u32, time: f64) -> LiveAnalysis {
        let mut buf: Vec<Complex<f32>> = mono
            .iter()
            .zip(self.window.iter())
            .map(|(s, w)| Complex::new(*s * *w, 0.0))
            .collect();
        buf.resize(FFT_SIZE, Complex::new(0.0, 0.0));
        self.fft.process(&mut buf);

        let bins = FFT_SIZE / 2;
        let mut spectrum = vec![0.0f32; bins];
        let mut flux = 0.0f32;
        for i in 0..bins {
            let mag = (buf[i].re * buf[i].re + buf[i].im * buf[i].im).sqrt() / (FFT_SIZE as f32 / 2.0);
            let db = 20.0 * (mag + 1e-12).log10();
            let v = ((db - (-90.0)) / 82.0).clamp(0.0, 1.0);
            // gentle exponential smoothing for stable visuals
            self.smooth_spectrum[i] = self.smooth_spectrum[i] * 0.55 + v * 0.45;
            spectrum[i] = self.smooth_spectrum[i];
            let d = v - self.prev_spectrum[i];
            if d > 0.0 {
                flux += d;
            }
            self.prev_spectrum[i] = v;
        }

        // log-spaced bands matching the frontend analyser mapping
        let nyquist = sample_rate as f32 / 2.0;
        let f_min = 20.0f32;
        let f_max = nyquist.min(16000.0).max(f_min + 1.0);
        let bin_hz = sample_rate as f32 / FFT_SIZE as f32;
        let log_min = f_min.ln();
        let log_max = f_max.ln();
        let mut bands = vec![0.0f32; BAND_COUNT];
        for b in 0..BAND_COUNT {
            let fa = (log_min + (log_max - log_min) * b as f32 / BAND_COUNT as f32).exp();
            let fb = (log_min + (log_max - log_min) * (b + 1) as f32 / BAND_COUNT as f32).exp();
            let i0 = (fa / bin_hz).floor().max(0.0) as usize;
            let i1 = ((fb / bin_hz).ceil() as usize).min(bins - 1).max(i0 + 1);
            let mut sum = 0.0;
            for i in i0..=i1 {
                sum += spectrum[i];
            }
            bands[b] = sum / (i1 - i0 + 1) as f32;
        }

        let range_energy = |f0: f32, f1: f32| -> f32 {
            let i0 = (f0 / bin_hz).floor().max(0.0) as usize;
            let i1 = ((f1 / bin_hz).ceil() as usize).min(bins - 1).max(i0 + 1);
            let mut s = 0.0;
            for i in i0..=i1 {
                s += spectrum[i];
            }
            s / (i1 - i0 + 1) as f32
        };
        let bass = range_energy(20.0, 250.0);
        let mid = range_energy(250.0, 2000.0);
        let treble = range_energy(2000.0, 16000.0);

        // spectral centroid
        let mut num = 0.0;
        let mut den = 0.0;
        for i in 0..bins {
            let f = i as f32 * bin_hz;
            num += f * spectrum[i];
            den += spectrum[i];
        }
        let centroid = if den > 1e-6 { num / den } else { 0.0 };

        // RMS / peak over the analysis window
        let mut sq = 0.0f32;
        let mut peak = 0.0f32;
        for &s in mono {
            sq += s * s;
            peak = peak.max(s.abs());
        }
        let rms = (sq / mono.len().max(1) as f32).sqrt();
        self.samples_seen += mono.len() as u64;

        // adaptive noise floor (slow minimum tracker)
        self.noise_floor = if self.noise_floor == 0.0 {
            rms
        } else {
            self.noise_floor.min(rms).max(rms * 0.25) * 0.995 + rms * 0.005
        };

        let beat = self.beat.push(flux, time);
        let clip = peak >= 0.99;

        // real time-domain window for oscilloscope-style visualizers
        let wave_len = 256.min(mono.len());
        let waveform: Vec<f32> = mono[mono.len() - wave_len..].to_vec();

        // compact 128-bin spectrum output
        let mut out_spectrum = vec![0.0f32; SPECTRUM_BINS_OUT];
        for i in 0..SPECTRUM_BINS_OUT {
            let src = i * bins / SPECTRUM_BINS_OUT;
            let src1 = ((i + 1) * bins / SPECTRUM_BINS_OUT).max(src + 1);
            let mut m = 0.0f32;
            for j in src..src1 {
                m = m.max(spectrum[j]);
            }
            out_spectrum[i] = m;
        }

        LiveAnalysis {
            bands: bands.to_vec(),
            spectrum: out_spectrum,
            bass,
            mid,
            treble,
            rms,
            peak,
            energy: (rms * 2.0).min(1.0),
            centroid,
            flux,
            beat,
            waveform,
            left: left_rms,
            right: right_rms,
            width: ((left_rms - right_rms).abs() * 2.5).min(1.0),
            clip,
            noise_floor: self.noise_floor,
            signal_detected: rms > 0.004 || self.samples_seen < 48000,
            time_ms: (time * 1000.0) as u64,
        }
    }
}

/* ---------------------------- capture start ---------------------------- */

pub fn start_capture(
    app: tauri::AppHandle,
    state: &LiveState,
    config: LiveCaptureConfig,
) -> Result<(String, u16, u32), String> {
    let mut guard = state.0.lock().map_err(|_| "live state poisoned".to_string())?;
    if guard.is_some() {
        return Err("a live capture is already running".to_string());
    }

    let host = cpal::default_host();
    let device = match &config.device {
        Some(name) => input_devices()
            .into_iter()
            .find(|d| d.name().map(|n| &n == name).unwrap_or(false))
            .ok_or_else(|| format!("input device '{name}' was not found"))?,
        None => host
            .default_input_device()
            .ok_or("no audio input device available")?,
    };
    let device_name = device.name().unwrap_or_else(|_| "Unknown input".to_string());

    let default_config = device
        .default_input_config()
        .map_err(|e| format!("cannot read device configuration: {e}"))?;

    // negotiate channels: prefer the requested count when supported
    let mut channels = config.channels.clamp(1, 2);
    if let Ok(configs) = device.supported_input_configs() {
        let mut best: Option<u16> = None;
        for c in configs {
            if c.channels() >= channels {
                best = Some(best.map_or(c.channels(), |b: u16| b.min(c.channels())));
            }
        }
        if let Some(ch) = best {
            channels = ch.min(channels);
        } else {
            channels = default_config.channels().min(2).max(1);
        }
    } else {
        channels = default_config.channels().min(2).max(1);
    }

    // negotiate sample rate: prefer 48 kHz when supported
    let mut sample_rate = config.sample_rate.unwrap_or(48000);
    let mut supported = device
        .supported_input_configs()
        .map(|it| {
            it.filter(|c| c.channels() == channels)
                .map(|c| (c.min_sample_rate().0, c.max_sample_rate().0))
                .collect::<Vec<_>>()
        })
        .unwrap_or_default();
    if supported.is_empty() {
        supported.push((default_config.sample_rate().0, default_config.sample_rate().0));
    }
    let rate_ok = supported
        .iter()
        .any(|(lo, hi)| sample_rate >= *lo && sample_rate <= *hi);
    if !rate_ok {
        sample_rate = default_config.sample_rate().0;
    }

    let stream_config = cpal::StreamConfig {
        channels,
        sample_rate: cpal::SampleRate(sample_rate),
        buffer_size: cpal::BufferSize::Default,
    };

    // RT-safe ring buffer between capture and analysis
    let (producer, mut consumer) = rtrb::RingBuffer::<f32>::new(1 << 16);
    let producer = Arc::new(Mutex::new(producer));
    let stop = Arc::new(AtomicBool::new(false));
    let (stop_tx, stop_rx) = std::sync::mpsc::channel::<()>();

    // The cpal stream is !Send (CoreAudio) - it is created, played and kept
    // alive inside one dedicated thread that parks until told to stop.
    let (ready_tx, ready_rx) = std::sync::mpsc::channel::<Result<(String, u16, u32), String>>();
    let stop_flag = stop.clone();
    let device_name_for_thread = device_name.clone();
    let app2 = app.clone();
    std::thread::spawn(move || {
        let err_app = app;
        let error_callback = move |e: cpal::StreamError| {
            let _ = err_app.emit(
                "live_input_error",
                serde_json::json!({ "message": format!("audio input error: {e}") }),
            );
        };

        let sample_format = default_config.sample_format();
        let prod = producer.clone();
        let prod_i16 = producer.clone();
        let prod_u16 = producer.clone();
        let stream = match sample_format {
            cpal::SampleFormat::F32 => device.build_input_stream(
                &stream_config,
                move |data: &[f32], _| {
                    if let Ok(mut p) = prod.lock() {
                        for &s in data {
                            let _ = p.push(s);
                        }
                    }
                },
                error_callback,
                None,
            ),
            cpal::SampleFormat::I16 => device.build_input_stream(
                &stream_config,
                move |data: &[i16], _| {
                    if let Ok(mut p) = prod_i16.lock() {
                        for &s in data {
                            let _ = p.push(f32::from(s) / 32768.0);
                        }
                    }
                },
                error_callback,
                None,
            ),
            cpal::SampleFormat::U16 => device.build_input_stream(
                &stream_config,
                move |data: &[u16], _| {
                    if let Ok(mut p) = prod_u16.lock() {
                        for &s in data {
                            let _ = p.push((f32::from(s) / 32768.0) - 1.0);
                        }
                    }
                },
                error_callback,
                None,
            ),
            other => {
                let _ = ready_tx.send(Err(format!("unsupported input sample format: {other:?}")));
                return;
            }
        };

        let stream = match stream {
            Ok(s) => s,
            Err(e) => {
                let _ = ready_tx.send(Err(format!("cannot open audio stream: {e}")));
                return;
            }
        };
        if let Err(e) = stream.play() {
            let _ = ready_tx.send(Err(format!("cannot start audio stream: {e}")));
            return;
        }
        let _ = ready_tx.send(Ok((device_name_for_thread, channels, sample_rate)));

        // keep the stream alive until stop is requested
        let _ = stop_rx.recv();
        stop_flag.store(true, Ordering::Relaxed);
        drop(stream);
    });

    let (device_name, channels, sample_rate) = ready_rx
        .recv_timeout(std::time::Duration::from_secs(5))
        .map_err(|_| "audio device did not start in time".to_string())??;

    // analysis thread: drains the ring, runs FFT at ~60 Hz, emits events
    let stop2 = stop.clone();
    let ch = channels as usize;
    let sr = sample_rate;
    std::thread::spawn(move || {
        let mut analyzer = Analyzer::new();
        let mut pending: Vec<f32> = Vec::with_capacity(FFT_SIZE * 4);
        let mut mono = vec![0.0f32; FFT_SIZE];
        let mut last_emit = std::time::Instant::now();
        let mut window_l: Vec<f32> = vec![0.0; FFT_SIZE];
        let mut window_r: Vec<f32> = vec![0.0; FFT_SIZE];

        while !stop2.load(Ordering::Relaxed) {
            // drain the ring without blocking
            while let Ok(v) = consumer.pop() {
                pending.push(v);
                if pending.len() > FFT_SIZE * 8 {
                    let drop = pending.len() - FFT_SIZE * 8;
                    pending.drain(0..drop);
                }
            }

            let frames = pending.len() / ch;
            if frames > 0 {
                for f in 0..frames {
                    let l = pending[f * ch];
                    let r = if ch > 1 { pending[f * ch + 1] } else { l };
                    window_l.copy_within(1.., 0);
                    window_l[FFT_SIZE - 1] = l;
                    window_r.copy_within(1.., 0);
                    window_r[FFT_SIZE - 1] = r;
                }
                pending.clear();
            }

            if last_emit.elapsed() >= std::time::Duration::from_millis(16) {
                for i in 0..FFT_SIZE {
                    mono[i] = (window_l[i] + window_r[i]) * 0.5;
                }
                let rms_l = window_l.iter().map(|s| s * s).sum::<f32>() / FFT_SIZE as f32;
                let rms_r = window_r.iter().map(|s| s * s).sum::<f32>() / FFT_SIZE as f32;
                let time = std::time::SystemTime::now()
                    .duration_since(std::time::UNIX_EPOCH)
                    .map(|d| d.as_secs_f64())
                    .unwrap_or(0.0);
                let analysis = analyzer.analyze(&mono, rms_l.sqrt(), rms_r.sqrt(), sr, time);
                let _ = app2.emit("live_analysis", &analysis);
                last_emit = std::time::Instant::now();
            } else {
                std::thread::sleep(std::time::Duration::from_millis(2));
            }
        }
    });

    *guard = Some(LiveSession {
        stop,
        device_name,
        channels,
        sample_rate,
        stop_tx,
    });
    let session = guard.as_ref().unwrap();
    Ok((session.device_name.clone(), session.channels, session.sample_rate))
}

pub fn stop_capture(state: &LiveState) -> Result<(), String> {
    let mut guard = state.0.lock().map_err(|_| "live state poisoned".to_string())?;
    if let Some(session) = guard.take() {
        session.stop.store(true, Ordering::Relaxed);
        let _ = session.stop_tx.send(());
    }
    Ok(())
}

/* ------------------------------- tests -------------------------------- */

#[cfg(test)]
mod tests {
    use super::*;

    fn sine(freq: f32, seconds: f32, sr: u32, amp: f32) -> Vec<f32> {
        (0..(seconds * sr as f32) as usize)
            .map(|i| {
                ((i as f32 / sr as f32) * freq * 2.0 * std::f32::consts::PI).sin() * amp
            })
            .collect()
    }

    fn analyze_signal(samples: &[f32], sr: u32) -> (LiveAnalysis, Analyzer) {
        let mut analyzer = Analyzer::new();
        let mut last = None;
        let mut t = 0.0;
        let mut mono = vec![0.0f32; FFT_SIZE];
        for chunk in samples.chunks_exact(FFT_SIZE) {
            mono.fill(0.0);
            mono[..chunk.len()].copy_from_slice(chunk);
            let rms = chunk.iter().map(|s| s * s).sum::<f32>() / chunk.len() as f32;
            last = Some(analyzer.analyze(&mono, rms.sqrt(), rms.sqrt(), sr, t));
            t += FFT_SIZE as f64 / sr as f64;
        }
        (last.unwrap(), analyzer)
    }

    #[test]
    fn rms_and_peak_of_sine_are_accurate() {
        let amp = 0.5f32;
        let samples = sine(440.0, 1.0, 48000, amp);
        let (a, _) = analyze_signal(&samples, 48000);
        // RMS of a sine = amp / sqrt(2)
        assert!((a.rms - amp / 2.0f32.sqrt()).abs() < 0.03, "rms {}", a.rms);
        assert!((a.peak - amp).abs() < 0.03, "peak {}", a.peak);
    }

    #[test]
    fn bass_sine_lands_in_low_bands_and_high_energy_bass() {
        let samples = sine(60.0, 1.0, 48000, 0.6);
        let (a, _) = analyze_signal(&samples, 48000);
        assert!(a.bass > 0.2, "bass {}", a.bass);
        assert!(a.bass > a.mid && a.mid > a.treble);
    }

    #[test]
    fn treble_sine_lands_high() {
        let samples = sine(8000.0, 1.0, 48000, 0.6);
        let (a, _) = analyze_signal(&samples, 48000);
        assert!(a.treble > a.bass, "treble {} bass {}", a.treble, a.bass);
    }

    #[test]
    fn spectral_centroid_tracks_frequency() {
        let (low, _) = analyze_signal(&sine(200.0, 1.0, 48000, 0.5), 48000);
        let (high, _) = analyze_signal(&sine(4000.0, 1.0, 48000, 0.5), 48000);
        assert!(high.centroid > low.centroid * 4.0);
    }

    #[test]
    fn clipping_is_detected() {
        let mut samples = sine(440.0, 0.5, 48000, 1.2);
        for s in &mut samples {
            *s = s.clamp(-1.0, 1.0);
        }
        let (a, _) = analyze_signal(&samples, 48000);
        assert!(a.clip);
    }

    #[test]
    fn beat_detector_follows_pulse_train() {
        let sr = 48000u32;
        let mut samples = Vec::new();
        // 120 BPM kick pattern: short burst every 0.5 s
        for beat in 0..24 {
            let start = (beat as f32 * 0.5 * sr as f32) as usize;
            samples.resize(samples.len().max(start + 2400), 0.0);
            for i in 0..2400 {
                let env = 1.0 - i as f32 / 2400.0;
                samples[start + i] = ((i as f32 / sr as f32) * 70.0 * 2.0 * std::f32::consts::PI).sin() * env * 0.9;
            }
        }
        let mut analyzer = Analyzer::new();
        let mut mono = vec![0.0f32; FFT_SIZE];
        let mut beats = 0;
        let mut t = 0.0;
        for chunk in samples.chunks(256) {
            mono.copy_within(chunk.len().., 0);
            mono[FFT_SIZE - chunk.len()..].copy_from_slice(chunk);
            let a = analyzer.analyze(&mono, 0.1, 0.1, sr, t);
            if a.beat.is_beat {
                beats += 1;
            }
            t += 256.0 / sr as f64;
        }
        assert!(beats >= 8, "expected beats, got {beats}");
    }

    #[test]
    fn silence_produces_no_signal() {
        let samples = vec![0.0f32; 48000];
        let (a, _) = analyze_signal(&samples, 48000);
        assert!(a.rms < 0.01);
        assert!(a.bass < 0.05);
        assert!(!a.clip);
    }
}
