use serde::Serialize;
use thiserror::Error;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ErrorPayload {
    pub code: &'static str,
    pub message: String,
    pub recovery_hint: String,
}

#[derive(Debug, Error)]
pub enum OfflyError {
    #[error("No active workspace is open.")]
    NoWorkspace,

    #[error("Folder unavailable: {0}")]
    FolderUnavailable(String),

    #[error("Permission denied: {0}")]
    PermissionDenied(String),

    #[error("File or folder not found: {0}")]
    NotFound(String),

    #[error("An item already exists at: {0}")]
    AlreadyExists(String),

    #[error("Access outside workspace is not allowed: {0}")]
    PathTraversal(String),

    #[error("Invalid file or folder name: {0}")]
    InvalidName(String),

    #[error("File conflict detected: modified externally.")]
    ExternalConflict,

    #[error("Database error: {0}")]
    Database(String),

    #[error("Backup error: {0}")]
    Backup(String),

    #[error("Validation error: {0}")]
    Validation(String),

    #[error("I/O error: {0}")]
    Io(String),
}

impl OfflyError {
    pub fn to_payload(&self) -> ErrorPayload {
        let (code, hint) = match self {
            OfflyError::NoWorkspace => (
                "NO_WORKSPACE",
                "Open an existing folder or create a new workspace first.",
            ),
            OfflyError::FolderUnavailable(_) => (
                "FOLDER_UNAVAILABLE",
                "Verify the drive is connected and the folder has not been moved or deleted.",
            ),
            OfflyError::PermissionDenied(_) => (
                "PERMISSION_DENIED",
                "Check folder permissions or choose a writable directory.",
            ),
            OfflyError::NotFound(_) => (
                "NOT_FOUND",
                "Refresh the File Explorer. The file may have been renamed or deleted externally.",
            ),
            OfflyError::AlreadyExists(_) => (
                "ALREADY_EXISTS",
                "Choose a different name or confirm replacing the existing file.",
            ),
            OfflyError::PathTraversal(_) => (
                "PATH_TRAVERSAL",
                "OFFLY restricts file access to inside the selected workspace root.",
            ),
            OfflyError::InvalidName(_) => (
                "INVALID_NAME",
                "Avoid characters such as \\ / : * ? \" < > | and reserved Windows names.",
            ),
            OfflyError::ExternalConflict => (
                "EXTERNAL_CONFLICT",
                "This file changed outside OFFLY. Reload from disk or save a copy before overwriting.",
            ),
            OfflyError::Database(_) => (
                "DATABASE_ERROR",
                "Run Database Integrity Check in Settings or restore from a recent backup.",
            ),
            OfflyError::Backup(_) => (
                "BACKUP_ERROR",
                "Ensure enough disk space is available and the backup destination is writable.",
            ),
            OfflyError::Validation(_) => (
                "VALIDATION_ERROR",
                "Review the provided values and try again.",
            ),
            OfflyError::Io(_) => (
                "IO_ERROR",
                "Check disk space, file locks, and folder permissions.",
            ),
        };
        ErrorPayload {
            code,
            message: self.to_string(),
            recovery_hint: hint.to_string(),
        }
    }
}

impl Serialize for OfflyError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: Serializer,
    {
        self.to_payload().serialize(serializer)
    }
}

use serde::Serializer;

impl From<std::io::Error> for OfflyError {
    fn from(err: std::io::Error) -> Self {
        match err.kind() {
            std::io::ErrorKind::NotFound => OfflyError::NotFound(err.to_string()),
            std::io::ErrorKind::PermissionDenied => OfflyError::PermissionDenied(err.to_string()),
            std::io::ErrorKind::AlreadyExists => OfflyError::AlreadyExists(err.to_string()),
            _ => OfflyError::Io(err.to_string()),
        }
    }
}

impl From<rusqlite::Error> for OfflyError {
    fn from(err: rusqlite::Error) -> Self {
        OfflyError::Database(err.to_string())
    }
}

pub type OfflyResult<T> = Result<T, OfflyError>;
