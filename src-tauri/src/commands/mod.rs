use tauri::State;

use crate::audio::import::{self, ImportedAudio};
use crate::export::{self, ExportResult, ExportStartConfig, ExportState};
use crate::filesystem::ops::{self, DirEntryInfo, FileInfo};
use crate::project;
use crate::state::{AppPaths, AppState};

#[tauri::command]
pub fn resolve_paths(state: State<'_, AppState>) -> AppPaths {
    state.paths.clone()
}

/// Decode an audio file off the UI thread and prepare the playback cache.
#[tauri::command]
pub async fn import_audio(
    state: State<'_, AppState>,
    source_path: String,
) -> Result<ImportedAudio, String> {
    let cache_dir = state.paths.media_cache.clone();
    tauri::async_runtime::spawn_blocking(move || import::import_audio(&source_path, &cache_dir))
        .await
        .map_err(|e| format!("audio import task failed: {e}"))?
}

#[tauri::command]
pub fn read_text_file(path: String) -> Result<String, String> {
    ops::read_text_file(&path)
}

#[tauri::command]
pub fn write_text_file(path: String, contents: String) -> Result<(), String> {
    ops::write_text_file(&path, &contents)
}

#[tauri::command]
pub fn read_file_b64(path: String) -> Result<String, String> {
    ops::read_file_b64(&path)
}

#[tauri::command]
pub fn write_file_b64(path: String, data: String) -> Result<(), String> {
    ops::write_file_b64(&path, &data)
}

#[tauri::command]
pub fn list_dir(path: String) -> Result<Vec<DirEntryInfo>, String> {
    ops::list_dir(&path)
}

#[tauri::command]
pub fn create_dir_all(path: String) -> Result<(), String> {
    ops::create_dir_all(&path)
}

#[tauri::command]
pub fn copy_file(from: String, to: String) -> Result<(), String> {
    ops::copy_file(&from, &to)
}

#[tauri::command]
pub fn delete_path(path: String) -> Result<(), String> {
    ops::delete_path(&path)
}

#[tauri::command]
pub fn file_exists(path: String) -> bool {
    ops::file_exists(&path)
}

#[tauri::command]
pub fn stat_file(path: String) -> Result<FileInfo, String> {
    ops::stat_file(&path)
}

#[tauri::command]
pub fn append_log(state: State<'_, AppState>, message: String) {
    ops::append_log(&state.paths, &message);
}

#[tauri::command]
pub fn save_project(path: String, contents: String) -> Result<(), String> {
    project::save_project(&path, &contents)
}

/// Reveal a file in the OS file manager (Finder / Explorer).
#[tauri::command]
pub fn reveal_in_finder(path: String) -> Result<(), String> {
    let (program, args): (&str, Vec<String>) = if cfg!(target_os = "windows") {
        ("explorer", vec![format!("/select,{path}")])
    } else {
        ("open", vec!["-R".to_string(), path.clone()])
    };
    std::process::Command::new(program)
        .args(&args)
        .spawn()
        .map_err(|e| format!("cannot reveal file: {e}"))?;
    Ok(())
}

/* ------------------------------ video export ------------------------------ */

#[tauri::command]
pub fn export_encoder_info() -> Result<String, String> {
    export::encoder_info()
}

#[tauri::command]
pub fn export_start(state: State<'_, ExportState>, config: ExportStartConfig) -> Result<(), String> {
    export::start_export(&state, &config)
}

/// Accepts a raw JPEG frame body (invoke with a Uint8Array argument).
#[tauri::command]
pub fn export_write_frame(
    state: State<'_, ExportState>,
    request: tauri::ipc::Request,
) -> Result<u32, String> {
    match request.body() {
        tauri::ipc::InvokeBody::Raw(bytes) => export::write_frame(&state, bytes),
        _ => Err("expected a raw frame payload".to_string()),
    }
}

#[tauri::command]
pub fn export_finish(state: State<'_, ExportState>) -> Result<ExportResult, String> {
    export::finish_export(&state)
}

#[tauri::command]
pub fn export_cancel(state: State<'_, ExportState>) -> Result<(), String> {
    export::cancel_export(&state)
}

#[tauri::command]
pub fn disk_free_bytes(path: String) -> u64 {
    export::disk_free_bytes(&path)
}

/// Generate a short sine tone WAV used by the built-in export self-test.
#[tauri::command]
pub fn generate_test_tone(path: String, seconds: f64, freq: f64) -> Result<(), String> {
    let sample_rate = 44100u32;
    let frames = (sample_rate as f64 * seconds) as usize;
    let mut samples: Vec<i16> = Vec::with_capacity(frames * 2);
    for i in 0..frames {
        let t = i as f64 / sample_rate as f64;
        let env = if t < 0.02 { t / 0.02 } else { 1.0 };
        let v = ((t * freq * 2.0 * std::f64::consts::PI).sin() * 0.45 * env) as f64;
        let s = (v * 32767.0) as i16;
        samples.push(s);
        samples.push(s);
    }
    let p = std::path::Path::new(&path);
    if let Some(parent) = p.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    crate::audio::wav::write_wav_i16(p, sample_rate, 2, &samples)
        .map_err(|e| format!("cannot write test tone: {e}"))
}

/// True when the app was launched with CAV_SELFTEST_EXPORT=1 (QA harness).
#[tauri::command]
pub fn selftest_requested() -> bool {
    std::env::var("CAV_SELFTEST_EXPORT").map(|v| v == "1").unwrap_or(false)
}

/// Development-only entitlement override.
///
/// Enabled ONLY when the process was started with CAV_DEV_ENTITLEMENTS=<list>,
/// e.g. CAV_DEV_ENTITLEMENTS=premiumVisualizers,watermarkRemoval. Returns an
/// empty map in normal production runs, so ordinary users can never reach the
/// override.
#[tauri::command]
pub fn dev_entitlements() -> std::collections::HashMap<String, bool> {
    let mut map = std::collections::HashMap::new();
    if let Ok(list) = std::env::var("CAV_DEV_ENTITLEMENTS") {
        for key in list.split(',').map(|s| s.trim()).filter(|s| !s.is_empty()) {
            map.insert(key.to_string(), true);
        }
    }
    map
}
