pub mod backup;
pub mod commands;
pub mod db;
pub mod error;
pub mod fs_ops;
pub mod logger;
pub mod recovery;
pub mod security;
pub mod workspace;

use std::sync::Mutex;
use tauri::Manager;

pub struct AppState {
    pub active_workspace: Mutex<Option<workspace::ActiveWorkspace>>,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .manage(AppState {
            active_workspace: Mutex::new(None),
        })
        .setup(|app| {
            let app_data = app.path().app_data_dir()?;
            std::fs::create_dir_all(&app_data)?;
            let _ = logger::init_app_logger(&app_data);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_app_state,
            commands::save_app_settings,
            commands::remove_recent_workspace,
            commands::open_workspace,
            commands::create_workspace,
            commands::close_workspace,
            commands::scaffold_workspace_folders,
            commands::list_directory,
            commands::get_workspace_tree,
            commands::create_folder,
            commands::create_file,
            commands::read_text_file,
            commands::write_text_file_atomic,
            commands::read_binary_file,
            commands::write_binary_file_atomic,
            commands::rename_entry,
            commands::delete_entry,
            commands::copy_entry,
            commands::move_entry,
            commands::duplicate_entry,
            commands::get_file_stat,
            commands::record_recent_file,
            commands::list_recent_files,
            commands::search_workspace_files,
            commands::save_recovery_checkpoint,
            commands::list_recovery_checkpoints,
            commands::clear_recovery_checkpoint,
            commands::create_backup,
            commands::list_backups,
            commands::verify_backup,
            commands::restore_backup,
            commands::check_database_integrity,
            commands::get_diagnostic_logs,
        ])
        .run(tauri::generate_context!())
        .expect("error while running OFFLY");
}
