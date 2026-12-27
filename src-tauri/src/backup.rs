use chrono::Utc;
use rusqlite::{params, Connection};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;
use uuid::Uuid;
use walkdir::WalkDir;
use zip::write::SimpleFileOptions;
use zip::{ZipArchive, ZipWriter};

use crate::error::{OfflyError, OfflyResult};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupRecord {
    pub id: String,
    pub archive_path: String,
    pub created_at: String,
    pub size_bytes: u64,
    pub file_count: usize,
    pub sha256: String,
    pub label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct BackupVerification {
    pub valid: bool,
    pub file_count: usize,
    pub sha256: String,
    pub message: String,
}

fn hash_file(path: &Path) -> OfflyResult<String> {
    let mut file = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buf = [0u8; 8192];
    loop {
        let n = file.read(&mut buf)?;
        if n == 0 {
            break;
        }
        hasher.update(&buf[..n]);
    }
    Ok(format!("{:x}", hasher.finalize()))
}

pub fn create_backup(
    workspace_root: &Path,
    conn: &Connection,
    destination_dir: &Path,
    label: &str,
) -> OfflyResult<BackupRecord> {
    fs::create_dir_all(destination_dir)?;
    let id = Uuid::new_v4().to_string();
    let stamp = Utc::now().format("%Y%m%d-%H%M%S");
    let final_name = format!("offly-backup-{stamp}.zip");
    let final_path = destination_dir.join(&final_name);
    let tmp_path = destination_dir.join(format!(".{final_name}.tmp"));

    if final_path.exists() {
        return Err(OfflyError::AlreadyExists(final_path.display().to_string()));
    }

    let result: OfflyResult<usize> = (|| {
        let file = File::create(&tmp_path)?;
        let mut zip = ZipWriter::new(file);
        let options =
            SimpleFileOptions::default().compression_method(zip::CompressionMethod::Deflated);
        let mut count = 0usize;

        for entry in WalkDir::new(workspace_root)
            .min_depth(1)
            .into_iter()
            .filter_entry(|e| {
                let rel = e.path().strip_prefix(workspace_root).unwrap_or(e.path());
                let first = rel
                    .components()
                    .next()
                    .map(|c| c.as_os_str().to_string_lossy());
                !matches!(first.as_deref(), Some("Backups"))
                    && !e.file_name().to_string_lossy().ends_with(".offly.tmp")
            })
            .flatten()
        {
            if entry.file_type().is_file() {
                let rel = entry
                    .path()
                    .strip_prefix(workspace_root)
                    .map_err(|e| OfflyError::Backup(e.to_string()))?
                    .to_string_lossy()
                    .replace('\\', "/");
                zip.start_file(rel, options)
                    .map_err(|e| OfflyError::Backup(e.to_string()))?;
                let mut f = File::open(entry.path())?;
                let mut buffer = Vec::new();
                f.read_to_end(&mut buffer)?;
                zip.write_all(&buffer)?;
                count += 1;
            }
        }
        zip.finish()
            .map_err(|e| OfflyError::Backup(e.to_string()))?;
        Ok(count)
    })();

    let file_count = match result {
        Ok(c) => c,
        Err(err) => {
            let _ = fs::remove_file(&tmp_path);
            return Err(err);
        }
    };

    fs::rename(&tmp_path, &final_path)?;
    let size_bytes = fs::metadata(&final_path)?.len();
    let sha256 = hash_file(&final_path)?;
    let created_at = Utc::now().to_rfc3339();
    let clean_label = if label.trim().is_empty() {
        "Manual backup".to_string()
    } else {
        label.trim().to_string()
    };

    conn.execute(
        "INSERT INTO backup_records (id, archive_path, created_at, size_bytes, file_count, sha256, label)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            id,
            final_path.display().to_string(),
            created_at,
            size_bytes as i64,
            file_count as i64,
            sha256,
            clean_label
        ],
    )?;

    Ok(BackupRecord {
        id,
        archive_path: final_path.display().to_string(),
        created_at,
        size_bytes,
        file_count,
        sha256,
        label: clean_label,
    })
}

pub fn list_backups(conn: &Connection) -> OfflyResult<Vec<BackupRecord>> {
    let mut stmt = conn.prepare(
        "SELECT id, archive_path, created_at, size_bytes, file_count, sha256, label
         FROM backup_records ORDER BY created_at DESC",
    )?;
    let rows = stmt
        .query_map([], |row| {
            Ok(BackupRecord {
                id: row.get(0)?,
                archive_path: row.get(1)?,
                created_at: row.get(2)?,
                size_bytes: row.get::<_, i64>(3)? as u64,
                file_count: row.get::<_, i64>(4)? as usize,
                sha256: row.get(5)?,
                label: row.get(6)?,
            })
        })?
        .collect::<Result<Vec<_>, _>>()?;
    Ok(rows)
}

pub fn verify_backup(
    archive_path: &Path,
    expected_sha256: Option<&str>,
) -> OfflyResult<BackupVerification> {
    if !archive_path.exists() {
        return Err(OfflyError::NotFound(archive_path.display().to_string()));
    }
    let sha256 = hash_file(archive_path)?;
    if let Some(expected) = expected_sha256 {
        if sha256 != expected {
            return Ok(BackupVerification {
                valid: false,
                file_count: 0,
                sha256,
                message: "Checksum mismatch — archive may be corrupted or modified.".to_string(),
            });
        }
    }
    let file = File::open(archive_path)?;
    let archive = ZipArchive::new(file).map_err(|e| OfflyError::Backup(e.to_string()))?;
    Ok(BackupVerification {
        valid: true,
        file_count: archive.len(),
        sha256,
        message: "Backup archive integrity verified.".to_string(),
    })
}

pub fn restore_backup(
    archive_path: &Path,
    destination_dir: &Path,
    overwrite: bool,
) -> OfflyResult<usize> {
    if !archive_path.exists() {
        return Err(OfflyError::NotFound(archive_path.display().to_string()));
    }
    fs::create_dir_all(destination_dir)?;
    let file = File::open(archive_path)?;
    let mut archive = ZipArchive::new(file).map_err(|e| OfflyError::Backup(e.to_string()))?;
    let mut restored = 0usize;

    for i in 0..archive.len() {
        let mut entry = archive
            .by_index(i)
            .map_err(|e| OfflyError::Backup(e.to_string()))?;
        let Some(rel_path) = entry.enclosed_name() else {
            return Err(OfflyError::PathTraversal(
                "Unsafe path inside backup archive".to_string(),
            ));
        };
        let out_path = destination_dir.join(rel_path);
        if entry.is_dir() {
            fs::create_dir_all(&out_path)?;
            continue;
        }
        if out_path.exists() && !overwrite {
            return Err(OfflyError::AlreadyExists(out_path.display().to_string()));
        }
        if let Some(parent) = out_path.parent() {
            fs::create_dir_all(parent)?;
        }
        let mut outfile = File::create(&out_path)?;
        std::io::copy(&mut entry, &mut outfile)?;
        restored += 1;
    }
    Ok(restored)
}
