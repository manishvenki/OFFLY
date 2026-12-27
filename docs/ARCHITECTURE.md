# OFFLY Architecture

## High-Level Layers

1. **Desktop Shell (Tauri 2):**
   - Renders the React frontend inside Microsoft Edge WebView2 on Windows.
   - Applies least-privilege capabilities (`src-tauri/capabilities/default.json`) and strict CSP (`src-tauri/tauri.conf.json`).
   - Integrates official plugins: `dialog`, `fs`, `process`, and `updater`.

2. **Rust Backend (`src-tauri/src/`):**
   - `error.rs`: Centralized `OfflyError` payload with `code`, `message`, and `recoveryHint`.
   - `security.rs`: Windows reserved-name validation, canonical path resolution, and strict workspace containment guards.
   - `db.rs`: Bundled SQLite (`rusqlite`) with WAL mode, foreign keys, `schema_migrations`, transactions, and `PRAGMA integrity_check`.
   - `workspace.rs`: Safe opening of existing folders, structured creation of new workspaces, and app-level state persistence (`app_state.json`).
   - `fs_ops.rs`: Atomic write pipeline (`.offly.tmp` + `sync_all` + rename) with SHA-256 conflict detection.
   - `recovery.rs`: SQLite-backed recovery checkpoints per document.
   - `backup.rs`: ZIP archive creation with SHA-256 checksum verification and safe extraction.
   - `logger.rs`: Local JSONL diagnostic logs (never stores document contents).
   - `commands.rs`: Typed `#[tauri::command]` surface exposed to the frontend.

3. **Frontend Application (`src/`):**
   - **Unified Backend Adapter (`src/lib/backend.ts`):** Calls native Rust commands when running in Tauri 2, and uses an isolated local virtual workspace (`src/lib/browserBackend.ts`) when running in standalone browser / Playwright E2E environments.
   - **State Store (`src/store/useOfflyStore.tsx`):** Manages workspace lifecycle, multi-document tabs, autosave triggers, theme resolution, recovery checkpoints, notifications, and update status.
   - **Studios:**
     - **Word Studio (`WordStudio.tsx`):** Tiptap v3 + `docx` (OOXML export) + `mammoth` (DOCX import).
     - **Sheets Studio (`SheetsStudio.tsx`):** Univer v1.7 (`@univerjs/preset-sheets-core`, Apache-2.0) + `xlsx` (XLSX/CSV import & export).
     - **PDF Studio (`PdfStudio.tsx`):** `pdfjs-dist` v4 (offline bundled worker) + `pdf-lib` (non-destructive rotate, merge, split, extract, annotate).

## Data Isolation

Every workspace maintains its own `.workspace/workspace.db` and `.workspace/metadata.json`. Application-wide preferences and recent workspace paths live separately inside the OS app-data directory.
