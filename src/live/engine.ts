// LiveEngine: turns real-time capture events into AnalysisFrame data for the
// existing visualizers, applying live-only DSP (gain, envelopes, noise gate,
// interpolation). Nothing here records or stores audio.

import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import type { AnalysisFrame, BeatInfo, StereoInfo } from "../types";
import { BAND_COUNT } from "../audio/analysis";
import type {
  LiveAnalysisPayload,
  LiveCaptureConfig,
  LiveDeviceInfo,
  LiveDspSettings,
} from "./types";
import { DEFAULT_LIVE_DSP } from "./types";

const SPECTRUM_OUT = 256;

export class LiveEngine {
  private latest: LiveAnalysisPayload | null = null;
  private smoothed: LiveAnalysisPayload | null = null;
  private unlisten: UnlistenFn | null = null;
  private unlistenError: UnlistenFn | null = null;
  private dsp: LiveDspSettings = { ...DEFAULT_LIVE_DSP };
  private wallStart = performance.now();
  private lastEventAt = 0;
  private envelope: Record<string, number> = {};
  private error: string | null = null;
  private running = false;

  async start(config: LiveCaptureConfig): Promise<{ device: string; channels: number; sampleRate: number }> {
    await this.stop();
    const info = await invoke<{ device: string; channels: number; sampleRate: number }>(
      "live_start_capture",
      { config },
    );
    this.running = true;
    this.wallStart = performance.now();
    this.lastEventAt = performance.now();
    this.unlisten = await listen<LiveAnalysisPayload>("live_analysis", (event) => {
      this.latest = event.payload;
      this.lastEventAt = performance.now();
    });
    this.unlistenError = await listen<{ message: string }>("live_input_error", (event) => {
      this.error = event.payload.message;
    });
    return info;
  }

  async stop(): Promise<void> {
    this.unlisten?.();
    this.unlistenError?.();
    this.unlisten = null;
    this.unlistenError = null;
    try {
      await invoke("live_stop_capture");
    } catch {
      /* already stopped */
    }
    this.running = false;
    this.latest = null;
    this.smoothed = null;
    this.error = null;
  }

  isRunning(): boolean {
    return this.running;
  }

  getError(): string | null {
    return this.error;
  }

  getLastErrorMs(): number {
    return this.lastEventAt === 0 ? Infinity : performance.now() - this.lastEventAt;
  }

  setDsp(patch: Partial<LiveDspSettings>): void {
    this.dsp = { ...this.dsp, ...patch };
  }

  getDsp(): LiveDspSettings {
    return this.dsp;
  }

  latestPayload(): LiveAnalysisPayload | null {
    return this.latest;
  }

  /** Test-only: feed a synthetic analysis payload (used by unit tests). */
  ingestForTests(payload: LiveAnalysisPayload): void {
    this.latest = payload;
    this.lastEventAt = performance.now();
    this.running = true;
  }

  private envelopeTo(key: string, target: number): number {
    const prev = this.envelope[key] ?? 0;
    const attack = Math.max(0.01, this.dsp.attack);
    const release = Math.max(0.05, this.dsp.release);
    const k = target > prev ? attack : release;
    const next = prev + (target - prev) * k;
    this.envelope[key] = next;
    return next;
  }

  /**
   * Build an AnalysisFrame from live data. Interpolates between events so
   * visuals glide at 60 FPS even though analysis arrives at ~60 Hz bursts.
   */
  captureFrame(): AnalysisFrame {
    const now = performance.now();
    const src = this.latest;
    if (!src) {
      return this.emptyFrame();
    }

    // light temporal smoothing between events
    if (!this.smoothed) {
      this.smoothed = { ...src };
    } else {
      const age = Math.min(0.5, (now - this.lastEventAt) / 1000);
      const follow = Math.min(1, 0.55 + age * 3);
      const prev = this.smoothed;
      const mix = (a: number, b: number) => a + (b - a) * follow;
      this.smoothed = {
        ...src,
        bass: mix(prev.bass, src.bass),
        mid: mix(prev.mid, src.mid),
        treble: mix(prev.treble, src.treble),
        rms: mix(prev.rms, src.rms),
        peak: mix(prev.peak, src.peak),
        energy: mix(prev.energy, src.energy),
      };
    }
    const s = this.smoothed;
    const dsp = this.dsp;

    // noise gate: silence low-level noise between musical moments
    const gateTarget =
      s.rms < dsp.noiseThreshold ? 0 : s.rms < dsp.noiseThreshold * (1 + dsp.noiseGate * 8) ? 0.35 : 1;
    const gate = this.envelopeTo("gate", gateTarget);

    const gain = dsp.gain * dsp.sensitivity;
    const applyGate = (v: number) => Math.min(1, v * gain * gate);

    const bass = this.envelopeTo("bass", applyGate(s.bass) * dsp.bassResponse);
    const mid = this.envelopeTo("mid", applyGate(s.mid) * dsp.midResponse);
    const treble = this.envelopeTo("treble", applyGate(s.treble) * dsp.trebleResponse);
    const rms = this.envelopeTo("rms", applyGate(s.rms));
    const energy = Math.min(1, rms * 2.2);

    // spectrum + bands with live smoothing
    const spectrum = new Float32Array(SPECTRUM_OUT);
    const srcSpec = s.spectrum;
    for (let i = 0; i < SPECTRUM_OUT; i++) {
      const t = i / SPECTRUM_OUT;
      const srcIdx = Math.min(srcSpec.length - 1, Math.floor(t * srcSpec.length));
      const v = Math.min(1, srcSpec[srcIdx] * gain * gate);
      spectrum[i] = v;
    }
    const bands = new Float32Array(BAND_COUNT);
    for (let i = 0; i < BAND_COUNT; i++) {
      const srcIdx = Math.min(s.bands.length - 1, Math.floor((i / BAND_COUNT) * s.bands.length));
      bands[i] = Math.min(1, s.bands[srcIdx] * gain * gate);
    }

    // real waveform for oscilloscope presets (interpolated to fft-size length)
    const waveLen = 512;
    const waveform = new Float32Array(waveLen);
    const srcWave = s.waveform;
    for (let i = 0; i < waveLen; i++) {
      const srcIdx = Math.min(srcWave.length - 1, Math.floor((i / waveLen) * srcWave.length));
      waveform[i] = (srcWave[srcIdx] ?? 0) * gain;
    }

    const beat: BeatInfo = {
      pulse: Math.min(1, s.beat.pulse * dsp.beatSensitivity),
      strength: Math.min(1, s.beat.strength * dsp.beatSensitivity),
      bpm: s.beat.bpm,
      isBeat: s.beat.isBeat,
    };
    const stereo: StereoInfo = {
      left: s.left * gain,
      right: s.right * gain,
      width: s.width,
    };

    return {
      spectrum,
      bands,
      waveform,
      waveformL: waveform,
      waveformR: waveform,
      bass,
      mid,
      treble,
      rms,
      energy,
      peak: Math.min(1, s.peak * gain),
      stereo,
      beat,
      sampleRate: 48000,
      fftSize: 2048,
      time: (now - this.wallStart) / 1000,
    };
  }

  private emptyFrame(): AnalysisFrame {
    return {
      spectrum: new Float32Array(SPECTRUM_OUT),
      bands: new Float32Array(BAND_COUNT),
      waveform: new Float32Array(512),
      waveformL: new Float32Array(512),
      waveformR: new Float32Array(512),
      bass: 0,
      mid: 0,
      treble: 0,
      rms: 0,
      energy: 0,
      peak: 0,
      stereo: { left: 0, right: 0, width: 0 },
      beat: { pulse: 0, strength: 0, bpm: 0, isBeat: false },
      sampleRate: 48000,
      fftSize: 2048,
      time: (performance.now() - this.wallStart) / 1000,
    };
  }
}

export async function listInputDevices(): Promise<LiveDeviceInfo[]> {
  return invoke<LiveDeviceInfo[]>("live_list_devices");
}

export const liveEngine = new LiveEngine();
