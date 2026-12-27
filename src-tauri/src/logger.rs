use chrono::Utc;
use serde::{Deserialize, Serialize};
use std::fs::{self, OpenOptions};
use std::io::{BufRead, BufReader, Write};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiagnosticLogEntry {
    pub timestamp: String,
    pub level: String,
    pub category: String,
    pub message: String,
}

fn app_log_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("logs").join("offly.log.jsonl")
}

pub fn init_app_logger(app_data_dir: &Path) -> std::io::Result<()> {
    fs::create_dir_all(app_data_dir.join("logs"))?;
    log_event(
        app_data_dir,
        "INFO",
        "startup",
        "OFFLY desktop backend initialized",
    );
    Ok(())
}

/// Logs an operational diagnostic event. Never pass document content to this function.
pub fn log_event(base_dir: &Path, level: &str, category: &str, message: &str) {
    let log_dir = base_dir.join("logs");
    if fs::create_dir_all(&log_dir).is_err() {
        return;
    }
    let path = app_log_path(base_dir);
    let entry = DiagnosticLogEntry {
        timestamp: Utc::now().to_rfc3339(),
        level: level.to_string(),
        category: category.to_string(),
        message: message.chars().take(500).collect(),
    };
    if let Ok(line) = serde_json::to_string(&entry) {
        if let Ok(mut file) = OpenOptions::new().create(true).append(true).open(path) {
            let _ = writeln!(file, "{line}");
        }
    }
}

pub fn read_recent_logs(base_dir: &Path, limit: usize) -> Vec<DiagnosticLogEntry> {
    let path = app_log_path(base_dir);
    let Ok(file) = fs::File::open(path) else {
        return Vec::new();
    };
    let reader = BufReader::new(file);
    let mut entries: Vec<DiagnosticLogEntry> = reader
        .lines()
        .map_while(Result::ok)
        .filter_map(|line| serde_json::from_str::<DiagnosticLogEntry>(&line).ok())
        .collect();
    if entries.len() > limit {
        entries = entries.split_off(entries.len() - limit);
    }
    entries.reverse();
    entries
}
