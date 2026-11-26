// Video export backend: streams MJPEG frames from the frontend renderer into
// a bundled FFmpeg sidecar and muxes the original audio into an H.264/AAC MP4.

use std::io::Write;
use std::path::{Path, PathBuf};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::Mutex;

use serde::{Deserialize, Serialize};

pub struct ExportJob {
    child: Option<Child>,
    stdin: Option<ChildStdin>,
    frames_written: u32,
    output_path: Option<PathBuf>,
    stderr_path: Option<PathBuf>,
}

pub struct ExportState(pub Mutex<ExportJob>);

impl Default for ExportState {
    fn default() -> Self {
        Self(Mutex::new(ExportJob {
            child: None,
            stdin: None,
            frames_written: 0,
            output_path: None,
            stderr_path: None,
        }))
    }
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportStartConfig {
    pub output_path: String,
    pub width: u32,
    pub height: u32,
    pub fps: u32,
    pub crf: u32,
    pub preset: String,
    pub audio_path: Option<String>,
    pub audio_bitrate_kbps: u32,
    /// Where to write ffmpeg error logs on failure.
    pub log_dir: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportResult {
    pub output_path: String,
    pub size_bytes: u64,
    pub duration_seconds: f64,
    pub width: u32,
    pub height: u32,
    pub has_audio: bool,
    pub frames_written: u32,
}

/// Current target triple as used by Tauri sidecar naming.
pub fn target_triple() -> String {
    let arch = std::env::consts::ARCH;
    let os = match std::env::consts::OS {
        "macos" => "apple-darwin",
        "windows" => "pc-windows-msvc",
        _ => "unknown-linux-gnu",
    };
    format!("{arch}-{os}")
}

/// Resolve a bundled sidecar binary. Search order:
/// 1. `<exe_dir>/<name>-<target-triple>` (Tauri externalBin layout)
/// 2. `<exe_dir>/<name>` (portable fallback)
/// 3. `<exe_dir>/../Resources/binaries/<name>-<target-triple>>` (macOS bundle)
/// 4. PATH
pub fn resolve_sidecar(name: &str) -> Result<PathBuf, String> {
    let triple = target_triple();
    let exe = std::env::current_exe().map_err(|e| format!("cannot locate executable: {e}"))?;
    let exe_dir = exe.parent().ok_or("executable has no directory")?;

    let candidates = [
        exe_dir.join(format!("{name}-{triple}")),
        exe_dir.join(name),
        exe_dir
            .join("..")
            .join("Resources")
            .join("binaries")
            .join(format!("{name}-{triple}")),
    ];
    for c in candidates {
        if c.exists() {
            return Ok(c.canonicalize().unwrap_or(c));
        }
    }
    // PATH fallback
    if let Ok(path_var) = std::env::var("PATH") {
        for dir in std::env::split_paths(&path_var) {
            let p = dir.join(name);
            if p.exists() {
                return Ok(p);
            }
            let p_exe = dir.join(format!("{name}.exe"));
            if p_exe.exists() {
                return Ok(p_exe);
            }
        }
    }
    Err(format!(
        "bundled encoder '{name}' was not found next to the application ({triple}). \
         Reinstall the application or place {name}-{triple} in the Application folder."
    ))
}

/// Build the FFmpeg argument list (shared by tests and the live exporter).
pub fn build_ffmpeg_args(cfg: &ExportStartConfig) -> Vec<String> {
    let mut args: Vec<String> = vec![
        "-y".into(),
        "-hide_banner".into(),
        "-loglevel".into(),
        "error".into(),
        "-f".into(),
        "mjpeg".into(),
        "-framerate".into(),
        cfg.fps.to_string(),
        "-i".into(),
        "pipe:0".into(),
    ];
    if let Some(audio) = &cfg.audio_path {
        args.extend(["-i".into(), audio.clone()]);
    }
    args.extend([
        "-c:v".into(),
        "libx264".into(),
        "-preset".into(),
        cfg.preset.clone(),
        "-crf".into(),
        cfg.crf.to_string(),
        "-pix_fmt".into(),
        "yuv420p".into(),
        "-r".into(),
        cfg.fps.to_string(),
        "-movflags".into(),
        "+faststart".into(),
    ]);
    if cfg.audio_path.is_some() {
        args.extend([
            "-c:a".into(),
            "aac".into(),
            "-b:a".into(),
            format!("{}k", cfg.audio_bitrate_kbps),
            "-shortest".into(),
        ]);
    } else {
        args.extend(["-an".into()]);
    }
    args.push(cfg.output_path.clone());
    args
}

pub fn start_export(state: &ExportState, cfg: &ExportStartConfig) -> Result<(), String> {
    let mut job = state.0.lock().map_err(|_| "export lock poisoned")?;
    if job.child.is_some() {
        return Err("an export is already running".into());
    }
    let ffmpeg = resolve_sidecar("ffmpeg")?;

    if let Some(parent) = Path::new(&cfg.output_path).parent() {
        std::fs::create_dir_all(parent).map_err(|e| format!("cannot create output folder: {e}"))?;
    }

    let stderr_path = Path::new(&cfg.log_dir).join("export-ffmpeg.log");
    let stderr_file = std::fs::File::create(&stderr_path)
        .map_err(|e| format!("cannot create export log: {e}"))?;

    let args = build_ffmpeg_args(cfg);
    let mut child = Command::new(&ffmpeg)
        .args(&args)
        .stdin(Stdio::piped())
        .stdout(Stdio::null())
        .stderr(Stdio::from(stderr_file))
        .spawn()
        .map_err(|e| format!("cannot start encoder {}: {e}", ffmpeg.display()))?;

    job.stdin = child.stdin.take();
    job.child = Some(child);
    job.frames_written = 0;
    job.output_path = Some(PathBuf::from(&cfg.output_path));
    job.stderr_path = Some(stderr_path);
    Ok(())
}

pub fn write_frame(state: &ExportState, bytes: &[u8]) -> Result<u32, String> {
    let mut job = state.0.lock().map_err(|_| "export lock poisoned")?;
    let stdin = job.stdin.as_mut().ok_or("no export in progress")?;
    stdin
        .write_all(bytes)
        .map_err(|e| format!("frame transport failed: {e}"))?;
    job.frames_written += 1;
    Ok(job.frames_written)
}

pub fn cancel_export(state: &ExportState) -> Result<(), String> {
    let mut job = state.0.lock().map_err(|_| "export lock poisoned")?;
    job.stdin = None;
    if let Some(mut child) = job.child.take() {
        let _ = child.kill();
        let _ = child.wait();
    }
    if let Some(path) = job.output_path.take() {
        let _ = std::fs::remove_file(&path);
    }
    job.frames_written = 0;
    Ok(())
}

pub fn finish_export(state: &ExportState) -> Result<ExportResult, String> {
    let (mut child, output_path, frames_written, stderr_path) = {
        let mut job = state.0.lock().map_err(|_| "export lock poisoned")?;
        job.stdin = None; // close pipe → ffmpeg finalizes
        let child = job.child.take().ok_or("no export in progress")?;
        let out = job
            .output_path
            .take()
            .ok_or("no export in progress")?;
        let frames = job.frames_written;
        let err = job.stderr_path.take();
        job.frames_written = 0;
        (child, out, frames, err)
    };

    let status = child.wait().map_err(|e| format!("encoder wait failed: {e}"))?;
    if !status.success() {
        let log_tail = stderr_path
            .and_then(|p| std::fs::read_to_string(p).ok())
            .map(|s| s.lines().rev().take(6).collect::<Vec<_>>().join(" | "))
            .unwrap_or_default();
        let _ = std::fs::remove_file(&output_path);
        return Err(format!(
            "encoder failed (exit {:?}). {}",
            status.code(),
            log_tail
        ));
    }

    let meta = std::fs::metadata(&output_path)
        .map_err(|e| format!("output file missing after encode: {e}"))?;
    if meta.len() < 1024 {
        let _ = std::fs::remove_file(&output_path);
        return Err("encoder produced an empty file".into());
    }

    // Validate with ffprobe when available (bundled sidecar).
    let (duration, width, height, has_audio) = match resolve_sidecar("ffprobe") {
        Ok(ffprobe) => probe_output(&ffprobe, &output_path).unwrap_or((0.0, 0, 0, false)),
        Err(_) => (0.0, 0, 0, false),
    };

    Ok(ExportResult {
        output_path: output_path.to_string_lossy().into_owned(),
        size_bytes: meta.len(),
        duration_seconds: duration,
        width,
        height,
        has_audio,
        frames_written,
    })
}

fn probe_output(
    ffprobe: &Path,
    output: &Path,
) -> Result<(f64, u32, u32, bool), String> {
    let out = Command::new(ffprobe)
        .args([
            "-v",
            "error",
            "-show_entries",
            "format=duration",
            "-show_entries",
            "stream=codec_type,width,height",
            "-of",
            "json",
        ])
        .arg(output)
        .output()
        .map_err(|e| format!("ffprobe failed: {e}"))?;
    let text = String::from_utf8_lossy(&out.stdout);
    let json: serde_json::Value =
        serde_json::from_str(&text).map_err(|e| format!("ffprobe parse: {e}"))?;

    let duration = json["format"]["duration"]
        .as_str()
        .and_then(|s| s.parse::<f64>().ok())
        .unwrap_or(0.0);
    let mut width = 0u32;
    let mut height = 0u32;
    let mut has_audio = false;
    if let Some(streams) = json["streams"].as_array() {
        for s in streams {
            match s["codec_type"].as_str() {
                Some("video") => {
                    width = s["width"].as_u64().unwrap_or(0) as u32;
                    height = s["height"].as_u64().unwrap_or(0) as u32;
                }
                Some("audio") => has_audio = true,
                _ => {}
            }
        }
    }
    Ok((duration, width, height, has_audio))
}

/// First line of `ffmpeg -version` - used by the UI to prove the encoder works.
pub fn encoder_info() -> Result<String, String> {
    let ffmpeg = resolve_sidecar("ffmpeg")?;
    let out = Command::new(&ffmpeg)
        .arg("-version")
        .output()
        .map_err(|e| format!("cannot run encoder: {e}"))?;
    let text = String::from_utf8_lossy(&out.stdout);
    Ok(text.lines().next().unwrap_or("ffmpeg").to_string())
}

/// Free disk space in bytes for the drive containing `path` (0 = unknown).
pub fn disk_free_bytes(path: &str) -> u64 {
    fs4::available_space(Path::new(path))
        .map(|s| s as u64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn cfg(audio: bool) -> ExportStartConfig {
        ExportStartConfig {
            output_path: "/tmp/out.mp4".into(),
            width: 1280,
            height: 720,
            fps: 30,
            crf: 21,
            preset: "fast".into(),
            audio_path: if audio { Some("/tmp/a.wav".into()) } else { None },
            audio_bitrate_kbps: 192,
            log_dir: "/tmp".into(),
        }
    }

    #[test]
    fn ffmpeg_args_include_faststart_x264_and_audio() {
        let args = build_ffmpeg_args(&cfg(true));
        let joined = args.join(" ");
        assert!(joined.contains("libx264"));
        assert!(joined.contains("+faststart"));
        assert!(joined.contains("-c:a aac"));
        assert!(joined.contains("-b:a 192k"));
        assert!(joined.contains("-shortest"));
        assert!(joined.contains("pipe:0"));
        assert!(joined.ends_with("/tmp/out.mp4"));
    }

    #[test]
    fn ffmpeg_args_omit_audio_when_disabled() {
        let args = build_ffmpeg_args(&cfg(false));
        assert!(args.contains(&"-an".to_string()));
        assert!(!args.contains(&"-shortest".to_string()));
    }

    #[test]
    fn target_triple_matches_tauri_naming() {
        let t = target_triple();
        assert!(t.contains('-'));
        if cfg!(target_os = "macos") {
            assert!(t.ends_with("apple-darwin"));
        }
    }
}
