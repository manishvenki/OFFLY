use chrono::Utc;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};

use crate::error::OfflyResult;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecoveryCheckpoint {
    pub relative_path: String,
    pub file_kind: String,
    pub content_text: String,
    pub base_hash: Option<String>,
    pub saved_at: String,
}

pub fn save_checkpoint(
    conn: &Connection,
    relative_path: &str,
    file_kind: &str,
    content_text: &str,
    base_hash: Option<&str>,
) -> OfflyResult<()> {
    conn.execute(
        "INSERT INTO recovery_checkpoints (relative_path, file_kind, content_text, base_hash, saved_at)
         VALUES (?1, ?2, ?3, ?4, ?5)
         ON CONFLICT(relative_path) DO UPDATE SET
            file_kind = excluded.file_kind,
            content_text = excluded.content_text,
            base_hash = excluded.base_hash,
            saved_at = excluded.saved_at",
        params![relative_path, file_kind, content_text, base_hash, Utc::now().to_rfc3339()],
    )?;
    Ok(())
}

pub fn list_checkpoints(conn: &Connection) -> OfflyResult<Vec<RecoveryCheckpoint>> {
    let mut stmt = conn.prepare(
        "SELECT relative_path, file_kind, content_text, base_hash, saved_at
         FROM recovery_checkpoints ORDER BY saved_at DESC",
    )?;
    let rows = stmt
        .query_map([], |row| {
            Ok(RecoveryCheckpoint {
                relative_path: row.get(0)?,
                file_kind: row.get(1)?,
                content_text: row.get(2)?,
                base_hash: row.get(3)?,
                saved_at: row.get(4)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn clear_checkpoint(conn: &Connection, relative_path: &str) -> OfflyResult<()> {
    conn.execute(
        "DELETE FROM recovery_checkpoints WHERE relative_path = ?1",
        params![relative_path],
    )?;
    Ok(())
}
