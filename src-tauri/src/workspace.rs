use chrono::Utc;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use uuid::Uuid;

use crate::db;
use crate::error::{OfflyError, OfflyResult};
use crate::logger;
use crate::security;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentWorkspace {
    pub id: String,
    pub name: String,
    pub path: String,
    pub last_opened_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme: String,
    pub auto_save_enabled: bool,
    pub auto_save_interval_ms: u64,
    pub resume_last_workspace: bool,
    pub last_workspace_path: Option<String>,
    pub scheduled_backup_enabled: bool,
    pub backup_directory: Option<String>,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: "dark".to_string(),
            auto_save_enabled: true,
            auto_save_interval_ms: 1500,
            resume_last_workspace: true,
            last_workspace_path: None,
            scheduled_backup_enabled: false,
            backup_directory: None,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct PersistedAppState {
    pub settings: AppSettings,
    pub recent_workspaces: Vec<RecentWorkspace>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkspaceInfo {
    pub id: String,
    pub name: String,
    pub root_path: String,
    pub created_at: String,
    pub updated_at: String,
    pub has_scaffold: bool,
}

pub struct ActiveWorkspace {
    pub info: WorkspaceInfo,
    pub root_path: PathBuf,
    pub meta_dir: PathBuf,
    pub conn: Connection,
}

fn app_state_file(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("app_state.json")
}

pub fn load_app_state(app_data_dir: &Path) -> PersistedAppState {
    let path = app_state_file(app_data_dir);
    fs::read_to_string(path)
        .ok()
        .and_then(|raw| serde_json::from_str::<PersistedAppState>(&raw).ok())
        .unwrap_or_default()
}

pub fn save_app_state(app_data_dir: &Path, state: &PersistedAppState) -> OfflyResult<()> {
    fs::create_dir_all(app_data_dir)?;
    let path = app_state_file(app_data_dir);
    let tmp = app_data_dir.join("app_state.json.tmp");
    let data =
        serde_json::to_string_pretty(state).map_err(|e| OfflyError::Validation(e.to_string()))?;
    fs::write(&tmp, data)?;
    fs::rename(&tmp, &path)?;
    Ok(())
}

pub fn upsert_recent(state: &mut PersistedAppState, info: &WorkspaceInfo) {
    state.recent_workspaces.retain(|w| w.path != info.root_path);
    state.recent_workspaces.insert(
        0,
        RecentWorkspace {
            id: info.id.clone(),
            name: info.name.clone(),
            path: info.root_path.clone(),
            last_opened_at: Utc::now().to_rfc3339(),
        },
    );
    state.recent_workspaces.truncate(12);
    state.settings.last_workspace_path = Some(info.root_path.clone());
}

pub fn has_standard_scaffold(root: &Path) -> bool {
    root.join("Documents").exists()
}

pub fn scaffold_folders(root: &Path) -> OfflyResult<()> {
    for rel in [
        "Documents/Word",
        "Documents/Sheets",
        "Documents/PDF",
        "Templates/Letters",
        "Templates/Reports",
        "Templates/Invoices",
        "Attachments",
        "Backups",
    ] {
        fs::create_dir_all(root.join(rel))?;
    }
    Ok(())
}

pub fn open_existing_workspace(root_path: &Path) -> OfflyResult<ActiveWorkspace> {
    if !root_path.exists() || !root_path.is_dir() {
        return Err(OfflyError::FolderUnavailable(
            root_path.display().to_string(),
        ));
    }
    let canonical = root_path.canonicalize()?;
    let meta_dir = canonical.join(".workspace");
    fs::create_dir_all(meta_dir.join("logs"))?;
    fs::create_dir_all(meta_dir.join("recovery"))?;

    let db_path = meta_dir.join("workspace.db");
    let conn = db::open_workspace_db(&db_path)?;

    let metadata_path = meta_dir.join("metadata.json");
    let now = Utc::now().to_rfc3339();
    let fallback_name = canonical
        .file_name()
        .and_then(|n| n.to_str())
        .unwrap_or("Workspace")
        .to_string();

    let mut info = fs::read_to_string(&metadata_path)
        .ok()
        .and_then(|raw| serde_json::from_str::<WorkspaceInfo>(&raw).ok())
        .unwrap_or_else(|| WorkspaceInfo {
            id: Uuid::new_v4().to_string(),
            name: fallback_name,
            root_path: canonical.display().to_string(),
            created_at: now.clone(),
            updated_at: now.clone(),
            has_scaffold: has_standard_scaffold(&canonical),
        });

    info.root_path = canonical.display().to_string();
    info.updated_at = now.clone();
    info.has_scaffold = has_standard_scaffold(&canonical);

    fs::write(
        &metadata_path,
        serde_json::to_string_pretty(&info).map_err(|e| OfflyError::Io(e.to_string()))?,
    )?;

    let settings_path = meta_dir.join("settings.json");
    if !settings_path.exists() {
        fs::write(&settings_path, "{}")?;
    }

    conn.execute(
        "INSERT INTO workspace_info (id, name, root_path, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(id) DO UPDATE SET name = excluded.name, root_path = excluded.root_path, updated_at = excluded.updated_at",
        params![info.id, info.name, info.root_path, info.created_at, info.updated_at],
    )?;

    logger::log_event(&meta_dir, "INFO", "workspace", "Workspace opened safely");

    Ok(ActiveWorkspace {
        info,
        root_path: canonical,
        meta_dir,
        conn,
    })
}

pub fn create_new_workspace(parent_dir: &Path, name: &str) -> OfflyResult<ActiveWorkspace> {
    security::validate_entry_name(name)?;
    if !parent_dir.exists() || !parent_dir.is_dir() {
        return Err(OfflyError::FolderUnavailable(
            parent_dir.display().to_string(),
        ));
    }
    let root = parent_dir.join(name.trim());
    if root.exists() {
        return Err(OfflyError::AlreadyExists(root.display().to_string()));
    }
    fs::create_dir_all(&root)?;
    scaffold_folders(&root)?;
    let mut ws = open_existing_workspace(&root)?;
    ws.info.name = name.trim().to_string();
    ws.info.has_scaffold = true;
    fs::write(
        ws.meta_dir.join("metadata.json"),
        serde_json::to_string_pretty(&ws.info).map_err(|e| OfflyError::Io(e.to_string()))?,
    )?;
    Ok(ws)
}
