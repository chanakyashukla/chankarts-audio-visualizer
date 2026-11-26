use std::path::Path;

use serde::Serialize;
use symphonia::core::audio::SampleBuffer;
use symphonia::core::codecs::{DecoderOptions, CODEC_TYPE_NULL};
use symphonia::core::errors::Error as SymphoniaError;
use symphonia::core::formats::FormatOptions;
use symphonia::core::io::MediaSourceStream;
use symphonia::core::meta::{Metadata, MetadataOptions, StandardTagKey};
use symphonia::core::probe::Hint;

use super::wav;
use crate::filesystem::paths::{cache_key, sanitize_stem};

pub const PEAK_BUCKETS: usize = 2048;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioMetadata {
    pub title: Option<String>,
    pub artist: Option<String>,
    pub album: Option<String>,
    pub album_artist: Option<String>,
    pub genre: Option<String>,
    pub year: Option<String>,
    pub track_number: Option<String>,
    pub composer: Option<String>,
    pub duration_seconds: f64,
    pub sample_rate: u32,
    pub channels: usize,
    pub bits_per_sample: u32,
    pub codec: String,
    pub bit_rate: u64,
    pub file_name: String,
    pub file_size_bytes: u64,
    pub source_path: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedAudio {
    pub metadata: AudioMetadata,
    /// Decoded WAV cache used for playback and analysis. None when the
    /// container is unsupported by the bundled decoder (native fallback).
    pub cache_wav_path: Option<String>,
    pub native_fallback: bool,
    /// Embedded cover art extracted to the media cache, when present.
    pub cover_path: Option<String>,
    /// Normalized [min, max] waveform peak pairs (PEAK_BUCKETS buckets).
    pub peaks: Vec<f32>,
    pub decode_warnings: u32,
}

/// Compute [min,max] peak pairs over a mono mixdown of interleaved samples.
pub fn compute_peaks(interleaved: &[i16], channels: usize, buckets: usize) -> Vec<f32> {
    if interleaved.is_empty() || channels == 0 {
        return vec![0.0; buckets * 2];
    }
    let frames = interleaved.len() / channels;
    let mut peaks = vec![0.0f32; buckets * 2];
    if frames == 0 {
        return peaks;
    }
    for b in 0..buckets {
        let start = b * frames / buckets;
        let end = ((b + 1) * frames / buckets).max(start + 1).min(frames);
        let mut lo = 0.0f32;
        let mut hi = 0.0f32;
        for frame in start..end {
            let mut mono = 0.0f32;
            for ch in 0..channels {
                mono += f32::from(interleaved[frame * channels + ch]) / 32767.0;
            }
            mono /= channels as f32;
            lo = lo.min(mono);
            hi = hi.max(mono);
        }
        peaks[b * 2] = lo;
        peaks[b * 2 + 1] = hi;
    }
    peaks
}

fn read_tags(meta: Option<Metadata<'_>>, into: &mut Vec<(String, String)>) {
    let Some(meta) = meta else { return };
    let Some(rev) = meta.current() else { return };
    for tag in rev.tags() {
        let key = match tag.std_key {
            Some(StandardTagKey::TrackTitle) => "title",
            Some(StandardTagKey::Artist) => "artist",
            Some(StandardTagKey::Album) => "album",
            Some(StandardTagKey::AlbumArtist) => "album_artist",
            Some(StandardTagKey::Genre) => "genre",
            Some(StandardTagKey::Date) => "year",
            Some(StandardTagKey::TrackNumber) => "track_number",
            Some(StandardTagKey::Composer) => "composer",
            _ => continue,
        };
        let value = tag.value.to_string();
        let value = value.trim();
        if !value.is_empty() {
            into.push((key.to_string(), value.to_string()));
        }
    }
}

fn pick(tags: &[(String, String)], key: &str) -> Option<String> {
    tags.iter()
        .rev() // prefer the latest revision values
        .find(|(k, _)| k == key)
        .map(|(_, v)| v.clone())
}

/// Extract the first embedded cover image (media type + bytes), if any.
fn first_visual(meta: Option<Metadata<'_>>) -> Option<(String, Vec<u8>)> {
    let meta = meta?;
    let rev = meta.current()?;
    let visual = rev
        .visuals()
        .iter()
        .find(|v| v.media_type.starts_with("image/"))?;
    Some((visual.media_type.clone(), visual.data.to_vec()))
}

fn file_fallback_metadata(source_path: &str) -> AudioMetadata {
    let p = Path::new(source_path);
    let file_name = p
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .unwrap_or_else(|| source_path.to_string());
    let size = std::fs::metadata(p).map(|m| m.len()).unwrap_or(0);
    let ext = p
        .extension()
        .map(|e| e.to_string_lossy().to_uppercase())
        .unwrap_or_default();
    AudioMetadata {
        title: Some(sanitize_stem(&file_name)),
        artist: None,
        album: None,
        album_artist: None,
        genre: None,
        year: None,
        track_number: None,
        composer: None,
        duration_seconds: 0.0,
        sample_rate: 0,
        channels: 0,
        bits_per_sample: 0,
        codec: if ext.is_empty() { "unknown".into() } else { ext },
        bit_rate: 0,
        file_name,
        file_size_bytes: size,
        source_path: source_path.to_string(),
    }
}

/// Decode an audio file with Symphonia into a 16-bit WAV cache file and
/// compute waveform peaks and metadata. Heavy work runs off the UI thread
/// (invoked via spawn_blocking in the command layer).
pub fn import_audio(source_path: &str, cache_dir: &str) -> Result<ImportedAudio, String> {
    let path = Path::new(source_path);
    let file = std::fs::File::open(path).map_err(|e| format!("cannot open audio file: {e}"))?;
    let file_meta = file
        .metadata()
        .map_err(|e| format!("cannot stat audio file: {e}"))?;
    let modified_ms = file_meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);

    let mss = MediaSourceStream::new(Box::new(file), Default::default());
    let mut hint = Hint::new();
    if let Some(ext) = path.extension().and_then(|e| e.to_str()) {
        hint.with_extension(ext);
    }

    let probed = match symphonia::default::get_probe().format(
        &hint,
        mss,
        &FormatOptions::default(),
        &MetadataOptions::default(),
    ) {
        Ok(p) => p,
        Err(SymphoniaError::Unsupported(_)) => {
            return Ok(ImportedAudio {
                metadata: file_fallback_metadata(source_path),
                cache_wav_path: None,
                native_fallback: true,
                cover_path: None,
                peaks: Vec::new(),
                decode_warnings: 0,
            });
        }
        Err(e) => return Err(format!("cannot read audio container: {e}")),
    };

    let mut probed_meta = probed.metadata;
    let mut format = probed.format;
    let mut tags: Vec<(String, String)> = Vec::new();
    read_tags(probed_meta.get(), &mut tags);
    read_tags(Some(format.metadata()), &mut tags);
    let cover = first_visual(probed_meta.get()).or_else(|| first_visual(Some(format.metadata())));

    let native_fallback = |source_path: &str| -> Result<ImportedAudio, String> {
        Ok(ImportedAudio {
            metadata: file_fallback_metadata(source_path),
            cache_wav_path: None,
            native_fallback: true,
            cover_path: None,
            peaks: Vec::new(),
            decode_warnings: 0,
        })
    };

    // Extract scalars and build the decoder inside a scope so the borrow of
    // `format` ends before the decode loop needs `&mut format`.
    let mut decoder: Box<dyn symphonia::core::codecs::Decoder>;
    let track_id: u32;
    let codec_desc: String;
    let mut channels: usize;
    let mut sample_rate: u32;
    {
        let track = match format
            .tracks()
            .iter()
            .find(|t| t.codec_params.codec != CODEC_TYPE_NULL)
        {
            Some(t) => t,
            None => return native_fallback(source_path),
        };
        track_id = track.id;
        codec_desc = format!("{:?}", track.codec_params.codec);
        channels = track.codec_params.channels.map(|c| c.count()).unwrap_or(2);
        sample_rate = track.codec_params.sample_rate.unwrap_or(44100);

        decoder = match symphonia::default::get_codecs()
            .make(&track.codec_params, &DecoderOptions::default())
        {
            Ok(d) => d,
            Err(SymphoniaError::Unsupported(_)) => return native_fallback(source_path),
            Err(e) => return Err(format!("cannot create decoder: {e}")),
        };
    }

    let mut interleaved: Vec<i16> = Vec::new();
    let mut decode_warnings: u32 = 0;

    loop {
        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(SymphoniaError::IoError(e))
                if e.kind() == std::io::ErrorKind::UnexpectedEof =>
            {
                break;
            }
            Err(SymphoniaError::ResetRequired) => {
                return Err("stream requires an unsupported decoder reset".to_string());
            }
            Err(SymphoniaError::IoError(e)) => {
                return Err(format!("audio read error: {e}"));
            }
            Err(e) => {
                decode_warnings += 1;
                if decode_warnings > 1000 {
                    return Err(format!("too many container errors: {e}"));
                }
                continue;
            }
        };

        if packet.track_id() != track_id {
            continue;
        }

        match decoder.decode(&packet) {
            Ok(audio_buf) => {
                let spec = *audio_buf.spec();
                channels = spec.channels.count();
                sample_rate = spec.rate;
                let mut sb = SampleBuffer::<f32>::new(audio_buf.capacity() as u64, spec);
                sb.copy_interleaved_ref(audio_buf);
                for &s in sb.samples() {
                    let v = (s.clamp(-1.0, 1.0) * 32767.0).round() as i16;
                    interleaved.push(v);
                }
            }
            Err(SymphoniaError::DecodeError(_)) => {
                decode_warnings += 1;
                if decode_warnings > 5000 {
                    break;
                }
                continue;
            }
            Err(SymphoniaError::IoError(e))
                if e.kind() == std::io::ErrorKind::UnexpectedEof =>
            {
                break;
            }
            Err(e) => return Err(format!("decode failed: {e}")),
        }
    }

    if interleaved.is_empty() || channels == 0 {
        return Err("no decodable audio frames found in file".to_string());
    }

    let peaks = compute_peaks(&interleaved, channels, PEAK_BUCKETS);
    let frames = interleaved.len() / channels;
    let duration_seconds = frames as f64 / f64::from(sample_rate);
    // Symphonia 0.5 does not expose a bitrate; estimate it from file size.
    let bit_rate: u64 = if duration_seconds > 0.0 {
        ((file_meta.len() as f64) * 8.0 / duration_seconds) as u64
    } else {
        0
    };

    let cache_stem = format!(
        "{}-{}",
        sanitize_stem(&file_fallback_metadata(source_path).file_name),
        cache_key(source_path, file_meta.len(), modified_ms)
    );
    let cache_path = Path::new(cache_dir).join(format!("{cache_stem}.wav"));
    wav::write_wav_i16(
        &cache_path,
        sample_rate,
        channels as u16,
        &interleaved,
    )
    .map_err(|e| format!("cannot write decode cache: {e}"))?;

    let cover_path = cover.and_then(|(media_type, data)| {
        let ext = if media_type.contains("png") {
            "png"
        } else if media_type.contains("webp") {
            "webp"
        } else if media_type.contains("gif") {
            "gif"
        } else {
            "jpg"
        };
        let p = Path::new(cache_dir).join(format!("{cache_stem}-cover.{ext}"));
        std::fs::write(&p, data)
            .ok()
            .map(|_| p.to_string_lossy().into_owned())
    });

    let mut meta = file_fallback_metadata(source_path);
    meta.title = pick(&tags, "title").or(meta.title);
    meta.artist = pick(&tags, "artist");
    meta.album = pick(&tags, "album");
    meta.album_artist = pick(&tags, "album_artist");
    meta.genre = pick(&tags, "genre");
    meta.year = pick(&tags, "year");
    meta.track_number = pick(&tags, "track_number");
    meta.composer = pick(&tags, "composer");
    meta.duration_seconds = duration_seconds;
    meta.sample_rate = sample_rate;
    meta.channels = channels;
    meta.bits_per_sample = 16;
    meta.codec = codec_desc;
    meta.bit_rate = bit_rate;

    Ok(ImportedAudio {
        metadata: meta,
        cache_wav_path: Some(cache_path.to_string_lossy().into_owned()),
        native_fallback: false,
        cover_path,
        peaks,
        decode_warnings,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn peaks_capture_extremes() {
        // 2-channel frame pairs; mono mixdown is the average of both.
        let samples: Vec<i16> = vec![32767, 32767, -32767, -32767, 0, 0, 16384, 16384];
        let peaks = compute_peaks(&samples, 2, 2);
        assert_eq!(peaks.len(), 4);
        // bucket 0: frames 0-1 -> max 1.0, min -1.0
        assert!((peaks[1] - 1.0).abs() < 1e-4);
        assert!((peaks[0] + 1.0).abs() < 1e-4);
        // bucket 1: frames 2-3 -> min 0, max 0.5
        assert!((peaks[2] - 0.0).abs() < 1e-4);
        assert!((peaks[3] - 0.5).abs() < 1e-4);
    }

    #[test]
    fn peaks_of_silence_are_flat() {
        let peaks = compute_peaks(&[0; 100], 1, 8);
        assert!(peaks.iter().all(|v| *v == 0.0));
    }

    #[test]
    fn import_rejects_missing_file() {
        let dir = std::env::temp_dir().join("cav-import-test");
        std::fs::create_dir_all(&dir).unwrap();
        let out = import_audio(
            "/nonexistent/nope.mp3",
            &dir.to_string_lossy().into_owned(),
        );
        assert!(out.is_err());
        let _ = std::fs::remove_dir_all(&dir);
    }
}
