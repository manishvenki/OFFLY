# Data Storage & Privacy

## Where Your Data Lives

- **Your Documents:** Saved directly as normal files inside the workspace folder you select.
- **Workspace Metadata:** Stored inside `<workspace>/.workspace/workspace.db` (SQLite) and `<workspace>/.workspace/metadata.json`.
- **Recovery Drafts:** Unsaved editor states are checkpointed in `.workspace/workspace.db` under `recovery_checkpoints` and cleared after a confirmed save.
- **Diagnostic Logs:** Stored in `.workspace/logs/offly.log.jsonl`. Logs contain operational events only — never document content.
- **App Settings:** Stored in your OS app-data directory (`%APPDATA%\com.offly.desktop\app_state.json`).

## Network Activity

- **Core functionality:** Zero internet required. OFFLY never transmits documents, filenames, or workspace contents anywhere.
- **Optional Update Checks:** When you click **Check for Updates**, OFFLY connects read-only to GitHub Releases (`https://github.com/manishvenki/OFFLY/releases/latest`) to compare version numbers and verify signatures. If offline, update checks fail gracefully and OFFLY keeps working.

## Backups & Integrity

- Backups archive workspace files (excluding `Backups/` itself) into a timestamped ZIP file with a recorded SHA-256 checksum.
- Failed backups write to a temporary file and clean up on error so valid existing backups are never overwritten.
- SQLite integrity can be verified anytime under **Settings → Storage & Backup → Check SQLite Integrity**.
