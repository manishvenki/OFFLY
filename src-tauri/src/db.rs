use chrono::Utc;
use rusqlite::{params, Connection};
use serde::Serialize;
use std::path::Path;

use crate::error::{OfflyError, OfflyResult};

pub const CURRENT_SCHEMA_VERSION: i64 = 1;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IntegrityReport {
    pub healthy: bool,
    pub schema_version: i64,
    pub message: String,
    pub checked_at: String,
}

pub fn open_workspace_db(db_path: &Path) -> OfflyResult<Connection> {
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let conn = Connection::open(db_path)?;
    conn.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;
        PRAGMA synchronous = NORMAL;
        ",
    )?;
    run_migrations(&conn)?;
    Ok(conn)
}

pub fn run_migrations(conn: &Connection) -> OfflyResult<()> {
    conn.execute(
        "CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            applied_at TEXT NOT NULL
        )",
        [],
    )?;

    let current_version: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);

    if current_version < 1 {
        let tx = conn.unchecked_transaction()?;
        tx.execute_batch(
            "
            CREATE TABLE IF NOT EXISTS workspace_info (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                root_path TEXT NOT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS files_index (
                relative_path TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                extension TEXT,
                size_bytes INTEGER NOT NULL,
                modified_at TEXT NOT NULL,
                content_hash TEXT,
                file_kind TEXT NOT NULL,
                indexed_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS recent_files (
                relative_path TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                file_kind TEXT NOT NULL,
                opened_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS preferences (
                key TEXT PRIMARY KEY,
                value_json TEXT NOT NULL,
                updated_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS recovery_checkpoints (
                relative_path TEXT PRIMARY KEY,
                file_kind TEXT NOT NULL,
                content_text TEXT NOT NULL,
                base_hash TEXT,
                saved_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS backup_records (
                id TEXT PRIMARY KEY,
                archive_path TEXT NOT NULL,
                created_at TEXT NOT NULL,
                size_bytes INTEGER NOT NULL,
                file_count INTEGER NOT NULL,
                sha256 TEXT NOT NULL,
                label TEXT NOT NULL
            );
            ",
        )?;
        tx.execute(
            "INSERT INTO schema_migrations (version, applied_at) VALUES (?1, ?2)",
            params![1, Utc::now().to_rfc3339()],
        )?;
        tx.commit()?;
    }

    Ok(())
}

pub fn check_integrity(conn: &Connection) -> OfflyResult<IntegrityReport> {
    let result: String = conn.query_row("PRAGMA integrity_check", [], |row| row.get(0))?;
    let schema_version: i64 = conn
        .query_row(
            "SELECT COALESCE(MAX(version), 0) FROM schema_migrations",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);
    let healthy = result.eq_ignore_ascii_case("ok");
    if !healthy {
        return Err(OfflyError::Database(format!(
            "Integrity check failed: {result}"
        )));
    }
    Ok(IntegrityReport {
        healthy,
        schema_version,
        message: "SQLite database integrity verified.".to_string(),
        checked_at: Utc::now().to_rfc3339(),
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn initializes_and_passes_integrity_check() {
        let dir = tempdir().unwrap();
        let db_path = dir.path().join("workspace.db");
        let conn = open_workspace_db(&db_path).unwrap();
        let report = check_integrity(&conn).unwrap();
        assert!(report.healthy);
        assert_eq!(report.schema_version, CURRENT_SCHEMA_VERSION);
    }

    #[test]
    fn migrations_are_idempotent() {
        let dir = tempdir().unwrap();
        let db_path = dir.path().join("workspace.db");
        let conn = open_workspace_db(&db_path).unwrap();
        run_migrations(&conn).unwrap();
        let count: i64 = conn
            .query_row("SELECT COUNT(*) FROM schema_migrations", [], |r| r.get(0))
            .unwrap();
        assert_eq!(count, 1);
    }
}
