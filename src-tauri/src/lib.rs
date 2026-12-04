pub mod audio;
pub mod commands;
pub mod export;
pub mod licensing;
pub mod live;
pub mod filesystem;
pub mod project;
pub mod state;

/// Application entry: wires portable-path resolution, state and command handlers.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let paths = state::resolve_paths();

    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(state::AppState {
            paths: paths.clone(),
        })
        .manage(export::ExportState::default())
        .manage(live::LiveState::default())
        .invoke_handler(tauri::generate_handler![
            commands::resolve_paths,
            commands::import_audio,
            commands::read_text_file,
            commands::write_text_file,
            commands::read_file_b64,
            commands::write_file_b64,
            commands::list_dir,
            commands::create_dir_all,
            commands::copy_file,
            commands::delete_path,
            commands::file_exists,
            commands::stat_file,
            commands::append_log,
            commands::reveal_in_finder,
            commands::reveal_url,
            licensing::licence_activation_id,
            licensing::verify_licence,
            commands::save_project,
            commands::export_encoder_info,
            commands::export_start,
            commands::export_write_frame,
            commands::export_finish,
            commands::export_cancel,
            commands::disk_free_bytes,
            commands::generate_test_tone,
            commands::generate_sample_audio,
            commands::selftest_requested,
            commands::dev_entitlements,
            commands::live_list_devices,
            commands::live_start_capture,
            commands::live_stop_capture,
            commands::live_status,
        ])
        .setup(move |_app| {
            filesystem::ops::append_log(&paths, "Application started");
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running ChankArts Audio Visualizer");
}
