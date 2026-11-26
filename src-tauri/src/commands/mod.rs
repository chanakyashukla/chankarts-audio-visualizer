use tauri::State;

use crate::audio::import::{self, ImportedAudio};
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
