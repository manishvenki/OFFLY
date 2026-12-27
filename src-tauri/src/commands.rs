use chrono::Utc;
use rusqlite::params;
use serde::{Deserialize, Serialize};
use std::path::PathBuf;
use tauri::{AppHandle, Manager, State};

use crate::backup::{self, BackupRecord, BackupVerification};
use crate::db::{self, IntegrityReport};
use crate::error::{OfflyError, OfflyResult};
use crate::fs_ops::{self, FileEntry, FileReadResult, WriteResult};
use crate::logger::{self, DiagnosticLogEntry};
use crate::recovery::{self, RecoveryCheckpoint};
use crate::workspace::{self, AppSettings, PersistedAppState, WorkspaceInfo};
use crate::AppState;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentFile {
    pub relative_path: String,
    pub name: String,
    pub file_kind: String,
    pub opened_at: String,
}

fn app_data_dir(app: &AppHandle) -> OfflyResult<PathBuf> {
    app.path()
        .app_data_dir()
        .map_err(|e| OfflyError::Io(e.to_string()))
}

#[tauri::command]
pub fn get_app_state(app: AppHandle) -> OfflyResult<PersistedAppState> {
    Ok(workspace::load_app_state(&app_data_dir(&app)?))
}

#[tauri::command]
pub fn save_app_settings(app: AppHandle, settings: AppSettings) -> OfflyResult<PersistedAppState> {
    let dir = app_data_dir(&app)?;
    let mut state = workspace::load_app_state(&dir);
    state.settings = settings;
    workspace::save_app_state(&dir, &state)?;
    Ok(state)
}

#[tauri::command]
pub fn remove_recent_workspace(app: AppHandle, path: String) -> OfflyResult<PersistedAppState> {
    let dir = app_data_dir(&app)?;
    let mut state = workspace::load_app_state(&dir);
    state.recent_workspaces.retain(|w| w.path != path);
    if state.settings.last_workspace_path.as_deref() == Some(path.as_str()) {
        state.settings.last_workspace_path = None;
    }
    workspace::save_app_state(&dir, &state)?;
    Ok(state)
}

#[tauri::command]
pub fn open_workspace(
    app: AppHandle,
    state: State<'_, AppState>,
    path: String,
) -> OfflyResult<WorkspaceInfo> {
    let ws = workspace::open_existing_workspace(std::path::Path::new(&path))?;
    let info = ws.info.clone();
    {
        let mut guard = state
            .active_workspace
            .lock()
            .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
        *guard = Some(ws);
    }
    let dir = app_data_dir(&app)?;
    let mut app_state = workspace::load_app_state(&dir);
    workspace::upsert_recent(&mut app_state, &info);
    workspace::save_app_state(&dir, &app_state)?;
    Ok(info)
}

#[tauri::command]
pub fn create_workspace(
    app: AppHandle,
    state: State<'_, AppState>,
    parent_dir: String,
    name: String,
) -> OfflyResult<WorkspaceInfo> {
    let ws = workspace::create_new_workspace(std::path::Path::new(&parent_dir), &name)?;
    let info = ws.info.clone();
    {
        let mut guard = state
            .active_workspace
            .lock()
            .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
        *guard = Some(ws);
    }
    let dir = app_data_dir(&app)?;
    let mut app_state = workspace::load_app_state(&dir);
    workspace::upsert_recent(&mut app_state, &info);
    workspace::save_app_state(&dir, &app_state)?;
    Ok(info)
}

#[tauri::command]
pub fn close_workspace(state: State<'_, AppState>) -> OfflyResult<()> {
    let mut guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    *guard = None;
    Ok(())
}

#[tauri::command]
pub fn scaffold_workspace_folders(state: State<'_, AppState>) -> OfflyResult<WorkspaceInfo> {
    let mut guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_mut().ok_or(OfflyError::NoWorkspace)?;
    workspace::scaffold_folders(&ws.root_path)?;
    ws.info.has_scaffold = true;
    Ok(ws.info.clone())
}

#[tauri::command]
pub fn list_directory(
    state: State<'_, AppState>,
    relative_path: String,
) -> OfflyResult<Vec<FileEntry>> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    fs_ops::list_directory(&ws.root_path, &relative_path)
}

#[tauri::command]
pub fn get_workspace_tree(state: State<'_, AppState>) -> OfflyResult<Vec<FileEntry>> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    fs_ops::get_workspace_tree(&ws.root_path, 2000)
}

#[tauri::command]
pub fn create_folder(
    state: State<'_, AppState>,
    parent_path: String,
    name: String,
) -> OfflyResult<FileEntry> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    fs_ops::create_folder(&ws.root_path, &parent_path, &name)
}

#[tauri::command]
pub fn create_file(
    state: State<'_, AppState>,
    relative_path: String,
    initial_content: String,
) -> OfflyResult<WriteResult> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    fs_ops::write_bytes_atomic(
        &ws.root_path,
        &relative_path,
        initial_content.as_bytes(),
        None,
    )
}

#[tauri::command]
pub fn read_text_file(
    state: State<'_, AppState>,
    relative_path: String,
) -> OfflyResult<FileReadResult> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    fs_ops::read_text_file(&ws.root_path, &relative_path)
}

#[tauri::command]
pub fn write_text_file_atomic(
    state: State<'_, AppState>,
    relative_path: String,
    content: String,
    expected_hash: Option<String>,
) -> OfflyResult<WriteResult> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    let res = fs_ops::write_bytes_atomic(
        &ws.root_path,
        &relative_path,
        content.as_bytes(),
        expected_hash.as_deref(),
    )?;
    let _ = recovery::clear_checkpoint(&ws.conn, &res.relative_path);
    Ok(res)
}

#[tauri::command]
pub fn read_binary_file(
    state: State<'_, AppState>,
    relative_path: String,
) -> OfflyResult<FileReadResult> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    fs_ops::read_binary_file(&ws.root_path, &relative_path)
}

#[tauri::command]
pub fn write_binary_file_atomic(
    state: State<'_, AppState>,
    relative_path: String,
    base64_data: String,
    expected_hash: Option<String>,
) -> OfflyResult<WriteResult> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    let res = fs_ops::write_binary_file_atomic(
        &ws.root_path,
        &relative_path,
        &base64_data,
        expected_hash.as_deref(),
    )?;
    let _ = recovery::clear_checkpoint(&ws.conn, &res.relative_path);
    Ok(res)
}

#[tauri::command]
pub fn rename_entry(
    state: State<'_, AppState>,
    relative_path: String,
    new_name: String,
) -> OfflyResult<FileEntry> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    fs_ops::rename_entry(&ws.root_path, &relative_path, &new_name)
}

#[tauri::command]
pub fn delete_entry(state: State<'_, AppState>, relative_path: String) -> OfflyResult<()> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    fs_ops::delete_entry(&ws.root_path, &relative_path)?;
    let _ = ws.conn.execute(
        "DELETE FROM recent_files WHERE relative_path = ?1",
        params![relative_path],
    );
    let _ = recovery::clear_checkpoint(&ws.conn, &relative_path);
    Ok(())
}

#[tauri::command]
pub fn copy_entry(
    state: State<'_, AppState>,
    source_path: String,
    target_dir: String,
) -> OfflyResult<FileEntry> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    fs_ops::copy_entry(&ws.root_path, &source_path, &target_dir)
}

#[tauri::command]
pub fn move_entry(
    state: State<'_, AppState>,
    source_path: String,
    target_dir: String,
) -> OfflyResult<FileEntry> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    fs_ops::move_entry(&ws.root_path, &source_path, &target_dir)
}

#[tauri::command]
pub fn duplicate_entry(state: State<'_, AppState>, source_path: String) -> OfflyResult<FileEntry> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    fs_ops::duplicate_entry(&ws.root_path, &source_path)
}

#[tauri::command]
pub fn get_file_stat(state: State<'_, AppState>, relative_path: String) -> OfflyResult<FileEntry> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    fs_ops::get_file_stat(&ws.root_path, &relative_path)
}

#[tauri::command]
pub fn record_recent_file(
    state: State<'_, AppState>,
    relative_path: String,
    name: String,
    file_kind: String,
) -> OfflyResult<()> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    ws.conn.execute(
        "INSERT INTO recent_files (relative_path, name, file_kind, opened_at)
         VALUES (?1, ?2, ?3, ?4)
         ON CONFLICT(relative_path) DO UPDATE SET
            name = excluded.name,
            file_kind = excluded.file_kind,
            opened_at = excluded.opened_at",
        params![relative_path, name, file_kind, Utc::now().to_rfc3339()],
    )?;
    Ok(())
}

#[tauri::command]
pub fn list_recent_files(state: State<'_, AppState>) -> OfflyResult<Vec<RecentFile>> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    let mut stmt = ws.conn.prepare(
        "SELECT relative_path, name, file_kind, opened_at
         FROM recent_files ORDER BY opened_at DESC LIMIT 25",
    )?;
    let rows = stmt
        .query_map([], |row| {
            Ok(RecentFile {
                relative_path: row.get(0)?,
                name: row.get(1)?,
                file_kind: row.get(2)?,
                opened_at: row.get(3)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

#[tauri::command]
pub fn search_workspace_files(
    state: State<'_, AppState>,
    query: String,
) -> OfflyResult<Vec<FileEntry>> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    let needle = query.trim().to_lowercase();
    let tree = fs_ops::get_workspace_tree(&ws.root_path, 3000)?;
    if needle.is_empty() {
        return Ok(tree);
    }
    Ok(tree
        .into_iter()
        .filter(|e| {
            e.name.to_lowercase().contains(&needle)
                || e.relative_path.to_lowercase().contains(&needle)
        })
        .collect())
}

#[tauri::command]
pub fn save_recovery_checkpoint(
    state: State<'_, AppState>,
    relative_path: String,
    file_kind: String,
    content_text: String,
    base_hash: Option<String>,
) -> OfflyResult<()> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    recovery::save_checkpoint(
        &ws.conn,
        &relative_path,
        &file_kind,
        &content_text,
        base_hash.as_deref(),
    )
}

#[tauri::command]
pub fn list_recovery_checkpoints(
    state: State<'_, AppState>,
) -> OfflyResult<Vec<RecoveryCheckpoint>> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    recovery::list_checkpoints(&ws.conn)
}

#[tauri::command]
pub fn clear_recovery_checkpoint(
    state: State<'_, AppState>,
    relative_path: String,
) -> OfflyResult<()> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    recovery::clear_checkpoint(&ws.conn, &relative_path)
}

#[tauri::command]
pub fn create_backup(
    state: State<'_, AppState>,
    destination_dir: Option<String>,
    label: String,
) -> OfflyResult<BackupRecord> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    let dest = destination_dir
        .map(PathBuf::from)
        .unwrap_or_else(|| ws.root_path.join("Backups"));
    let record = backup::create_backup(&ws.root_path, &ws.conn, &dest, &label)?;
    logger::log_event(
        &ws.meta_dir,
        "INFO",
        "backup",
        "Backup archive created and hashed",
    );
    Ok(record)
}

#[tauri::command]
pub fn list_backups(state: State<'_, AppState>) -> OfflyResult<Vec<BackupRecord>> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    backup::list_backups(&ws.conn)
}

#[tauri::command]
pub fn verify_backup(
    archive_path: String,
    expected_sha256: Option<String>,
) -> OfflyResult<BackupVerification> {
    backup::verify_backup(
        std::path::Path::new(&archive_path),
        expected_sha256.as_deref(),
    )
}

#[tauri::command]
pub fn restore_backup(
    archive_path: String,
    destination_dir: String,
    overwrite: bool,
) -> OfflyResult<usize> {
    backup::restore_backup(
        std::path::Path::new(&archive_path),
        std::path::Path::new(&destination_dir),
        overwrite,
    )
}

#[tauri::command]
pub fn check_database_integrity(state: State<'_, AppState>) -> OfflyResult<IntegrityReport> {
    let guard = state
        .active_workspace
        .lock()
        .map_err(|_| OfflyError::Io("State lock poisoned".into()))?;
    let ws = guard.as_ref().ok_or(OfflyError::NoWorkspace)?;
    db::check_integrity(&ws.conn)
}

#[tauri::command]
pub fn get_diagnostic_logs(
    app: AppHandle,
    state: State<'_, AppState>,
) -> OfflyResult<Vec<DiagnosticLogEntry>> {
    if let Ok(guard) = state.active_workspace.lock() {
        if let Some(ws) = guard.as_ref() {
            let mut logs = logger::read_recent_logs(&ws.meta_dir, 100);
            if !logs.is_empty() {
                return Ok(logs);
            }
            logs.extend(logger::read_recent_logs(&app_data_dir(&app)?, 100));
            return Ok(logs);
        }
    }
    Ok(logger::read_recent_logs(&app_data_dir(&app)?, 100))
}
