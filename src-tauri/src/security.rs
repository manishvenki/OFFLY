use std::path::{Component, Path, PathBuf};

use crate::error::{OfflyError, OfflyResult};

const RESERVED_WINDOWS_NAMES: &[&str] = &[
    "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7", "COM8",
    "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
];

/// Validates a single file or folder name against invalid characters and reserved names.
pub fn validate_entry_name(name: &str) -> OfflyResult<()> {
    let trimmed = name.trim();
    if trimmed.is_empty() || trimmed == "." || trimmed == ".." {
        return Err(OfflyError::InvalidName(name.to_string()));
    }
    if trimmed.ends_with('.') || trimmed.ends_with(' ') {
        return Err(OfflyError::InvalidName(name.to_string()));
    }
    if trimmed
        .chars()
        .any(|c| matches!(c, '\\' | '/' | ':' | '*' | '?' | '"' | '<' | '>' | '|') || c.is_control())
    {
        return Err(OfflyError::InvalidName(name.to_string()));
    }
    let stem = trimmed
        .split('.')
        .next()
        .unwrap_or(trimmed)
        .to_ascii_uppercase();
    if RESERVED_WINDOWS_NAMES.contains(&stem.as_str()) {
        return Err(OfflyError::InvalidName(name.to_string()));
    }
    Ok(())
}

/// Resolves a workspace-relative path and guarantees it stays inside `workspace_root`.
/// Works for both existing and non-existing targets (e.g., creating a new file).
pub fn resolve_safe_path(workspace_root: &Path, relative_path: &str) -> OfflyResult<PathBuf> {
    let canonical_root = workspace_root
        .canonicalize()
        .map_err(|_| OfflyError::FolderUnavailable(workspace_root.display().to_string()))?;

    let normalized = relative_path.replace('\\', "/");
    let rel = Path::new(&normalized);

    if rel.is_absolute() {
        return Err(OfflyError::PathTraversal(relative_path.to_string()));
    }

    let mut clean_rel = PathBuf::new();
    for component in rel.components() {
        match component {
            Component::Normal(part) => clean_rel.push(part),
            Component::CurDir => {}
            Component::ParentDir | Component::RootDir | Component::Prefix(_) => {
                return Err(OfflyError::PathTraversal(relative_path.to_string()));
            }
        }
    }

    let candidate = canonical_root.join(&clean_rel);

    // If target already exists, canonicalize directly to defeat symlinks/junctions.
    if candidate.exists() {
        let canonical_target = candidate.canonicalize()?;
        if !canonical_target.starts_with(&canonical_root) {
            return Err(OfflyError::PathTraversal(relative_path.to_string()));
        }
        return Ok(canonical_target);
    }

    // Walk up to nearest existing ancestor and verify containment.
    let mut ancestor = candidate.as_path();
    while !ancestor.exists() {
        ancestor = ancestor
            .parent()
            .ok_or_else(|| OfflyError::PathTraversal(relative_path.to_string()))?;
    }
    let canonical_ancestor = ancestor.canonicalize()?;
    if !canonical_ancestor.starts_with(&canonical_root) {
        return Err(OfflyError::PathTraversal(relative_path.to_string()));
    }

    Ok(candidate)
}

/// Converts a path inside `workspace_root` to a normalized forward-slash relative path.
pub fn to_relative_path(workspace_root: &Path, full_path: &Path) -> OfflyResult<String> {
    let canonical_root = workspace_root.canonicalize()?;
    let target = if full_path.exists() {
        full_path.canonicalize()?
    } else {
        full_path.to_path_buf()
    };
    let rel = target
        .strip_prefix(&canonical_root)
        .map_err(|_| OfflyError::PathTraversal(full_path.display().to_string()))?;
    Ok(rel.to_string_lossy().replace('\\', "/"))
}

#[cfg(test)]
mod tests {
    use super::*;
    use tempfile::tempdir;

    #[test]
    fn blocks_parent_traversal() {
        let dir = tempdir().unwrap();
        let res = resolve_safe_path(dir.path(), "../outside.txt");
        assert!(matches!(res, Err(OfflyError::PathTraversal(_))));
    }

    #[test]
    fn blocks_absolute_paths() {
        let dir = tempdir().unwrap();
        let res = resolve_safe_path(dir.path(), "/etc/passwd");
        assert!(matches!(res, Err(OfflyError::PathTraversal(_))));
    }

    #[test]
    fn allows_nested_relative_paths() {
        let dir = tempdir().unwrap();
        let res = resolve_safe_path(dir.path(), "Documents/Word/notes.offly.html");
        assert!(res.is_ok());
    }

    #[test]
    fn rejects_reserved_names() {
        assert!(validate_entry_name("CON.txt").is_err());
        assert!(validate_entry_name("aux").is_err());
        assert!(validate_entry_name("bad:name.txt").is_err());
        assert!(validate_entry_name("Quarterly Report.docx").is_ok());
    }
}
