use base64::{engine::general_purpose::STANDARD, Engine as _};
use chrono::{DateTime, Utc};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::fs::{self, File};
use std::io::Write;
use std::path::Path;
use walkdir::WalkDir;

use crate::error::{OfflyError, OfflyResult};
use crate::security::{resolve_safe_path, to_relative_path, validate_entry_name};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileEntry {
    pub name: String,
    pub relative_path: String,
    pub is_directory: bool,
    pub extension: Option<String>,
    pub file_kind: String,
    pub size_bytes: u64,
    pub modified_at: String,
    pub content_hash: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileReadResult {
    pub relative_path: String,
    pub content: String,
    pub size_bytes: u64,
    pub modified_at: String,
    pub content_hash: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WriteResult {
    pub relative_path: String,
    pub size_bytes: u64,
    pub modified_at: String,
    pub content_hash: String,
}

pub fn classify_file_kind(extension: Option<&str>, is_dir: bool) -> String {
    if is_dir {
        return "folder".to_string();
    }
    match extension.map(|e| e.to_ascii_lowercase()).as_deref() {
        Some("docx") | Some("doc") | Some("html") | Some("htm") | Some("md") | Some("txt")
        | Some("rtf") => "word".to_string(),
        Some("xlsx") | Some("xls") | Some("csv") | Some("offlysheet") => "sheet".to_string(),
        Some("pdf") => "pdf".to_string(),
        Some("png") | Some("jpg") | Some("jpeg") | Some("gif") | Some("webp") | Some("svg") => {
            "image".to_string()
        }
        _ => "other".to_string(),
    }
}

pub fn compute_sha256(bytes: &[u8]) -> String {
    let mut hasher = Sha256::new();
    hasher.update(bytes);
    format!("{:x}", hasher.finalize())
}

fn system_time_to_rfc3339(time: Result<std::time::SystemTime, std::io::Error>) -> String {
    match time {
        Ok(t) => {
            let dt: DateTime<Utc> = t.into();
            dt.to_rfc3339()
        }
        Err(_) => Utc::now().to_rfc3339(),
    }
}

fn build_entry(workspace_root: &Path, path: &Path) -> OfflyResult<FileEntry> {
    let meta = fs::metadata(path)?;
    let is_directory = meta.is_dir();
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_default();
    let extension = if is_directory {
        None
    } else {
        path.extension().map(|e| e.to_string_lossy().to_string())
    };
    let file_kind = classify_file_kind(extension.as_deref(), is_directory);
    Ok(FileEntry {
        name,
        relative_path: to_relative_path(workspace_root, path)?,
        is_directory,
        extension,
        file_kind,
        size_bytes: meta.len(),
        modified_at: system_time_to_rfc3339(meta.modified()),
        content_hash: None,
    })
}

pub fn list_directory(workspace_root: &Path, rel_dir: &str) -> OfflyResult<Vec<FileEntry>> {
    let target = resolve_safe_path(workspace_root, rel_dir)?;
    if !target.exists() || !target.is_dir() {
        return Err(OfflyError::NotFound(rel_dir.to_string()));
    }
    let mut entries = Vec::new();
    for item in fs::read_dir(&target)? {
        let item = item?;
        let path = item.path();
        let name = item.file_name().to_string_lossy().to_string();
        if name == ".workspace" || name.ends_with(".offly.tmp") {
            continue;
        }
        if let Ok(entry) = build_entry(workspace_root, &path) {
            entries.push(entry);
        }
    }
    entries.sort_by(|a, b| match (a.is_directory, b.is_directory) {
        (true, false) => std::cmp::Ordering::Less,
        (false, true) => std::cmp::Ordering::Greater,
        _ => a.name.to_lowercase().cmp(&b.name.to_lowercase()),
    });
    Ok(entries)
}

pub fn get_workspace_tree(
    workspace_root: &Path,
    max_entries: usize,
) -> OfflyResult<Vec<FileEntry>> {
    let mut entries = Vec::new();
    for entry in WalkDir::new(workspace_root)
        .min_depth(1)
        .max_depth(8)
        .into_iter()
        .filter_entry(|e| {
            let name = e.file_name().to_string_lossy();
            name != ".workspace" && !name.ends_with(".offly.tmp") && name != "node_modules"
        })
        .flatten()
    {
        if entries.len() >= max_entries {
            break;
        }
        if let Ok(item) = build_entry(workspace_root, entry.path()) {
            entries.push(item);
        }
    }
    entries.sort_by(|a, b| {
        a.relative_path
            .to_lowercase()
            .cmp(&b.relative_path.to_lowercase())
    });
    Ok(entries)
}

pub fn create_folder(
    workspace_root: &Path,
    parent_rel: &str,
    name: &str,
) -> OfflyResult<FileEntry> {
    validate_entry_name(name)?;
    let parent = resolve_safe_path(workspace_root, parent_rel)?;
    let target = parent.join(name.trim());
    if target.exists() {
        return Err(OfflyError::AlreadyExists(name.to_string()));
    }
    fs::create_dir(&target)?;
    build_entry(workspace_root, &target)
}

pub fn write_bytes_atomic(
    workspace_root: &Path,
    relative_path: &str,
    bytes: &[u8],
    expected_hash: Option<&str>,
) -> OfflyResult<WriteResult> {
    let target = resolve_safe_path(workspace_root, relative_path)?;
    if let Some(parent) = target.parent() {
        fs::create_dir_all(parent)?;
    }

    if let Some(expected) = expected_hash {
        if target.exists() {
            let current_bytes = fs::read(&target)?;
            let current_hash = compute_sha256(&current_bytes);
            if current_hash != expected {
                return Err(OfflyError::ExternalConflict);
            }
        }
    }

    let parent = target
        .parent()
        .ok_or_else(|| OfflyError::Io("Invalid parent path".to_string()))?;
    let file_name = target
        .file_name()
        .ok_or_else(|| OfflyError::InvalidName(relative_path.to_string()))?
        .to_string_lossy();
    let tmp_path = parent.join(format!(".{file_name}.offly.tmp"));

    let mut file = File::create(&tmp_path)?;
    file.write_all(bytes)?;
    file.sync_all()?;
    drop(file);

    // Replace target safely (Windows fs::rename handles replace on NTFS with remove fallback)
    if target.exists() {
        let _ = fs::remove_file(&target);
    }
    fs::rename(&tmp_path, &target)?;

    let meta = fs::metadata(&target)?;
    Ok(WriteResult {
        relative_path: to_relative_path(workspace_root, &target)?,
        size_bytes: meta.len(),
        modified_at: system_time_to_rfc3339(meta.modified()),
        content_hash: compute_sha256(bytes),
    })
}

pub fn read_text_file(workspace_root: &Path, relative_path: &str) -> OfflyResult<FileReadResult> {
    let target = resolve_safe_path(workspace_root, relative_path)?;
    if !target.exists() {
        return Err(OfflyError::NotFound(relative_path.to_string()));
    }
    let bytes = fs::read(&target)?;
    let content = String::from_utf8(bytes.clone())
        .map_err(|_| OfflyError::Validation("File is not valid UTF-8 text.".to_string()))?;
    let meta = fs::metadata(&target)?;
    Ok(FileReadResult {
        relative_path: to_relative_path(workspace_root, &target)?,
        content,
        size_bytes: meta.len(),
        modified_at: system_time_to_rfc3339(meta.modified()),
        content_hash: compute_sha256(&bytes),
    })
}

pub fn read_binary_file(workspace_root: &Path, relative_path: &str) -> OfflyResult<FileReadResult> {
    let target = resolve_safe_path(workspace_root, relative_path)?;
    if !target.exists() {
        return Err(OfflyError::NotFound(relative_path.to_string()));
    }
    let bytes = fs::read(&target)?;
    let meta = fs::metadata(&target)?;
    Ok(FileReadResult {
        relative_path: to_relative_path(workspace_root, &target)?,
        content: STANDARD.encode(&bytes),
        size_bytes: meta.len(),
        modified_at: system_time_to_rfc3339(meta.modified()),
        content_hash: compute_sha256(&bytes),
    })
}

pub fn write_binary_file_atomic(
    workspace_root: &Path,
    relative_path: &str,
    base64_data: &str,
    expected_hash: Option<&str>,
) -> OfflyResult<WriteResult> {
    let bytes = STANDARD
        .decode(base64_data)
        .map_err(|e| OfflyError::Validation(format!("Invalid base64 payload: {e}")))?;
    write_bytes_atomic(workspace_root, relative_path, &bytes, expected_hash)
}

pub fn rename_entry(
    workspace_root: &Path,
    relative_path: &str,
    new_name: &str,
) -> OfflyResult<FileEntry> {
    validate_entry_name(new_name)?;
    let source = resolve_safe_path(workspace_root, relative_path)?;
    if !source.exists() {
        return Err(OfflyError::NotFound(relative_path.to_string()));
    }
    let parent = source
        .parent()
        .ok_or_else(|| OfflyError::Validation("Cannot rename workspace root".to_string()))?;
    let target = parent.join(new_name.trim());
    if target.exists() {
        return Err(OfflyError::AlreadyExists(new_name.to_string()));
    }
    fs::rename(&source, &target)?;
    build_entry(workspace_root, &target)
}

pub fn delete_entry(workspace_root: &Path, relative_path: &str) -> OfflyResult<()> {
    let target = resolve_safe_path(workspace_root, relative_path)?;
    if !target.exists() {
        return Err(OfflyError::NotFound(relative_path.to_string()));
    }
    if target.is_dir() {
        fs::remove_dir_all(&target)?;
    } else {
        fs::remove_file(&target)?;
    }
    Ok(())
}

fn copy_dir_recursive(src: &Path, dst: &Path) -> OfflyResult<()> {
    fs::create_dir_all(dst)?;
    for entry in fs::read_dir(src)? {
        let entry = entry?;
        let ty = entry.file_type()?;
        let dst_path = dst.join(entry.file_name());
        if ty.is_dir() {
            copy_dir_recursive(&entry.path(), &dst_path)?;
        } else {
            fs::copy(entry.path(), dst_path)?;
        }
    }
    Ok(())
}

pub fn copy_entry(
    workspace_root: &Path,
    source_rel: &str,
    target_dir_rel: &str,
) -> OfflyResult<FileEntry> {
    let source = resolve_safe_path(workspace_root, source_rel)?;
    let target_dir = resolve_safe_path(workspace_root, target_dir_rel)?;
    if !source.exists() || !target_dir.is_dir() {
        return Err(OfflyError::NotFound(source_rel.to_string()));
    }
    let file_name = source
        .file_name()
        .ok_or_else(|| OfflyError::InvalidName(source_rel.to_string()))?;
    let mut dst = target_dir.join(file_name);
    if dst.exists() {
        dst = unique_copy_path(&target_dir, &file_name.to_string_lossy());
    }
    if source.is_dir() {
        copy_dir_recursive(&source, &dst)?;
    } else {
        fs::copy(&source, &dst)?;
    }
    build_entry(workspace_root, &dst)
}

pub fn move_entry(
    workspace_root: &Path,
    source_rel: &str,
    target_dir_rel: &str,
) -> OfflyResult<FileEntry> {
    let source = resolve_safe_path(workspace_root, source_rel)?;
    let target_dir = resolve_safe_path(workspace_root, target_dir_rel)?;
    if !source.exists() || !target_dir.is_dir() {
        return Err(OfflyError::NotFound(source_rel.to_string()));
    }
    if source.is_dir() && target_dir.starts_with(&source) {
        return Err(OfflyError::Validation(
            "Cannot move a folder into itself.".to_string(),
        ));
    }
    let file_name = source
        .file_name()
        .ok_or_else(|| OfflyError::InvalidName(source_rel.to_string()))?;
    let dst = target_dir.join(file_name);
    if dst.exists() {
        return Err(OfflyError::AlreadyExists(
            file_name.to_string_lossy().to_string(),
        ));
    }
    fs::rename(&source, &dst)?;
    build_entry(workspace_root, &dst)
}

pub fn duplicate_entry(workspace_root: &Path, source_rel: &str) -> OfflyResult<FileEntry> {
    let source = resolve_safe_path(workspace_root, source_rel)?;
    let parent = source
        .parent()
        .ok_or_else(|| OfflyError::Validation("Cannot duplicate workspace root".to_string()))?;
    let file_name = source
        .file_name()
        .ok_or_else(|| OfflyError::InvalidName(source_rel.to_string()))?
        .to_string_lossy();
    let dst = unique_copy_path(parent, &file_name);
    if source.is_dir() {
        copy_dir_recursive(&source, &dst)?;
    } else {
        fs::copy(&source, &dst)?;
    }
    build_entry(workspace_root, &dst)
}

fn unique_copy_path(parent: &Path, file_name: &str) -> std::path::PathBuf {
    let path = Path::new(file_name);
    let stem = path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or(file_name);
    let ext = path.extension().and_then(|e| e.to_str());
    for i in 1..1000 {
        let suffix = if i == 1 {
            " - Copy".to_string()
        } else {
            format!(" - Copy ({i})")
        };
        let candidate_name = match ext {
            Some(e) => format!("{stem}{suffix}.{e}"),
            None => format!("{stem}{suffix}"),
        };
        let candidate = parent.join(candidate_name);
        if !candidate.exists() {
            return candidate;
        }
    }
    parent.join(format!("{stem}-copy"))
}

pub fn get_file_stat(workspace_root: &Path, relative_path: &str) -> OfflyResult<FileEntry> {
    let target = resolve_safe_path(workspace_root, relative_path)?;
    if !target.exists() {
        return Err(OfflyError::NotFound(relative_path.to_string()));
    }
    let mut entry = build_entry(workspace_root, &target)?;
    if !entry.is_directory && entry.size_bytes <= 25 * 1024 * 1024 {
        if let Ok(bytes) = fs::read(&target) {
            entry.content_hash = Some(compute_sha256(&bytes));
        }
    }
    Ok(entry)
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn atomic_write_and_conflict_detection() {
        let dir = tempdir().unwrap();
        let first = write_bytes_atomic(dir.path(), "note.txt", b"hello", None).unwrap();
        let second =
            write_bytes_atomic(dir.path(), "note.txt", b"world", Some(&first.content_hash));
        assert!(second.is_ok());

        let stale_conflict =
            write_bytes_atomic(dir.path(), "note.txt", b"stale", Some(&first.content_hash));
        assert!(matches!(stale_conflict, Err(OfflyError::ExternalConflict)));
    }
}
