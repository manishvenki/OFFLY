<div align="center">

<img src="assets/readme-banner.png" alt="OFFLY — Less noise. More work." width="100%" />

# OFFLY

**Less noise. More work.**

*OFFLY is an offline-first desktop productivity workspace designed to bring document editing, spreadsheet management, PDF operations and local file organization into one unified application.*

[![CI](https://github.com/manishvenki/OFFLY/actions/workflows/ci.yml/badge.svg)](https://github.com/manishvenki/OFFLY/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-FFFFFF?style=flat-square&labelColor=171717&color=333333)](LICENSE)
[![Platform](https://img.shields.io/badge/Platform-Windows%2010%20%2F%2011%20x64-FFFFFF?style=flat-square&labelColor=171717&color=333333)](#system-requirements)
[![Status](https://img.shields.io/badge/Status-Pre--Release%20(v1.0.0--src)-FFFFFF?style=flat-square&labelColor=171717&color=333333)](#project-status)

<br />

[**Download OFFLY for Windows**](https://github.com/manishvenki/OFFLY/releases/latest) &nbsp;·&nbsp; [Screenshots](#screenshots) &nbsp;·&nbsp; [Architecture](#architecture) &nbsp;·&nbsp; [Project Status](#project-status) &nbsp;·&nbsp; [Documentation](#documentation)

</div>

---

## Download

Official repository: **https://github.com/manishvenki/OFFLY**

Permanent latest-release link:

> **[Download OFFLY for Windows](https://github.com/manishvenki/OFFLY/releases/latest)**

### Expected Windows Distribution Formats

Once the first version tag (`v1.0.0`) is pushed and built by GitHub Actions on `windows-latest`, downloadable installers will appear on the Releases page above:

| Installer | Format | Notes |
| --- | --- | --- |
| `OFFLY_1.0.0_x64-setup.exe` | NSIS Installer | Recommended, per-user Windows installation |
| `OFFLY_1.0.0_x64_en-US.msi` | Windows Installer | Alternative MSI package |

End users will not need Node.js, Rust, Visual Studio, or a database server.

> **Current availability:** No GitHub Release has been published yet. The frontend application, tests, documentation, Rust backend source (`src-tauri/`), and GitHub Actions release workflows are committed in this repository; native installer binaries are pending the first tagged release build.

---

## Application Modules

OFFLY focuses strictly on folders, documents, spreadsheets, and PDFs. **PowerPoint / presentations are explicitly excluded from scope.**

### OFFLY Word
- Document creation, opening, editing, saving, renaming, and duplication
- Rich formatting via **Tiptap v3**: headings, bold, italic, underline, strikethrough, font family and size, text color, highlight, alignment, bullet and numbered lists, tables, images, hyperlinks, page breaks, undo/redo
- A4 paper layout with zoom, optional headers/footers, word count, and find & replace
- **DOCX import** (`mammoth`), **DOCX export** (`docx`), **HTML export**, and print/PDF export
- Debounced autosave, recovery checkpoints, and conflict detection

### OFFLY Sheets
- Powered by **Univer v1.7** (`@univerjs/preset-sheets-core`, Apache-2.0 License)
- Multiple worksheets, formula bar, cell editing and formatting, auto-sized columns, zoom, and native formula evaluation (`SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`, `COUNTA`, `IF`, `AND`, `OR`, `CONCAT`, `LEN`, `ROUND`, `TODAY`, `NOW`, etc.)
- No arbitrary JavaScript `eval()` for formulas
- **XLSX** and **CSV** import/export via SheetJS (`xlsx`)

### OFFLY PDF
- Offline rendering via **PDF.js v4** (`pdfjs-dist` with locally bundled worker)
- Page navigation, zoom, fit-to-width, fit-to-page, cross-page text search, copyable text layer, and printing
- Non-destructive operations via **pdf-lib**: **Rotate**, **Extract Page**, **Split**, **Merge**, and **Annotate** (always saved to a new copy so original PDFs are never silently overwritten)
- Graceful handling of encrypted/password-protected or damaged PDFs

### OFFLY Explorer
- Workspace launcher: **Open Existing Folder** (without reorganizing files), **Create New Workspace**, **Recent Workspaces**, and **Resume Previous Workspace**
- Breadcrumb navigation, list and grid views, search, sorting, metadata preview, and context menus
- Folder/file creation, rename (`F2`), copy (`Ctrl+C`), cut (`Ctrl+X`), paste (`Ctrl+V`), duplicate, drag-and-drop moves, and confirmed deletion (`Delete`)
- Multi-workspace isolation

---

## Screenshots

The screenshots below are genuine captures taken directly from the running OFFLY web/frontend build via Playwright (`tests/e2e/offly.spec.ts`), using the standalone local storage backend while native Windows Tauri packaging is pending CI build.

| Welcome Screen | Create Workspace |
| :---: | :---: |
| ![OFFLY Welcome Screen](screenshots/welcome.png) | ![Create Workspace Modal](screenshots/workspace-selection.png) |

| Workspace Dashboard | File Explorer |
| :---: | :---: |
| ![OFFLY Dashboard](screenshots/dashboard.png) | ![OFFLY File Explorer](screenshots/explorer.png) |

| Word Studio | Sheets Studio |
| :---: | :---: |
| ![OFFLY Word Studio](screenshots/word-studio.png) | ![OFFLY Sheets Studio](screenshots/sheets-studio.png) |

| PDF Studio | Settings, Storage & Backup |
| :---: | :---: |
| ![OFFLY PDF Studio](screenshots/pdf-studio.png) | ![OFFLY Settings and Backups](screenshots/settings.png) |

| Update Dialog | Error & Recovery Dialog |
| :---: | :---: |
| ![OFFLY Update Dialog](screenshots/update-dialog.png) | ![OFFLY Error Dialog](screenshots/error-dialog.png) |

---

## Architecture

### Technology Stack

| Layer | Technology | Status |
| --- | --- | --- |
| Desktop Shell | Tauri 2 (WebView2) | Configured (`src-tauri/`), awaiting Windows MSVC build |
| Frontend | React 19 + TypeScript 5.8 | Implemented & verified |
| Build Tool | Vite 6 | Implemented & verified |
| Backend | Rust (`src-tauri/src/`) | Implemented, awaiting `cargo test` & compile on Windows |
| Database | SQLite (`rusqlite`, bundled) | Implemented in Rust (`db.rs`), awaiting native compile |
| Word Engine | Tiptap v3 + `docx` + `mammoth` | Implemented & verified |
| Spreadsheet Engine | Univer v1.7 + `xlsx` | Implemented & verified |
| PDF Engine | PDF.js v4 + `pdf-lib` | Implemented & verified |
| Styling | Tailwind CSS 4 | Implemented & verified |
| Icons | Lucide React | Implemented & verified |
| Testing | Vitest + React Testing Library + Playwright | Frontend tests verified; Rust tests pending toolchain |
| Distribution | GitHub Actions (`nsis`, `msi`) | Workflows configured (`.github/workflows/`) |

### System Architecture

```mermaid
flowchart LR
    User["User"] --> Desktop["OFFLY Desktop (Tauri 2)"]
    Desktop --> UI["React + TypeScript Interface"]
    UI --> Rust["Rust Backend (src-tauri)"]
    Rust --> SQLite["SQLite (.workspace/workspace.db)"]
    Rust --> FS["Local Filesystem (Documents, Templates, Backups)"]
```

### Workspace Lifecycle

```mermaid
flowchart LR
    Launch["Launch OFFLY"] --> Select["Select or Create Folder"]
    Select --> Init["Initialize Workspace"]
    Init --> Explorer["Open Explorer"]
    Explorer --> Edit["Create / Edit Documents"]
    Edit --> Save["Save Locally (Atomic Write)"]
```

*Note: In standalone browser/E2E mode (when running outside the Tauri native runtime), `src/lib/backend.ts` switches to an isolated local storage adapter (`src/lib/browserBackend.ts`) implementing the same API contract.*

---

## Local Workspace Storage

Documents remain ordinary files on disk inside the folder chosen by the user. Application metadata lives inside `.workspace/` so records never mix between workspaces:

```text
OFFLY_Workspace/
├── .workspace/
│   ├── workspace.db
│   ├── metadata.json
│   ├── settings.json
│   ├── logs/
│   └── recovery/
├── Documents/
│   ├── Word/
│   ├── Sheets/
│   └── PDF/
├── Templates/
│   ├── Letters/
│   ├── Reports/
│   └── Invoices/
├── Attachments/
└── Backups/
```

- Opening an **existing folder** initializes `.workspace/` safely and never reorganizes existing files without permission.
- Creating a **new workspace** scaffolds the standard directories above (with optional starter templates).
- Application-wide settings and recent workspace paths are stored separately in the OS app-data directory.

---

## Offline-First & Privacy

OFFLY is built around local data ownership:

- Core document editing, spreadsheet calculation, PDF operations, search, autosave, and backups work **without internet** after installation.
- No mandatory cloud accounts, no cloud database dependencies, and no automatic document uploads.
- Diagnostic logs under `.workspace/logs/` store operational events only — never document contents.
- Rust filesystem commands canonicalize paths and block traversal outside the active workspace root.

**Important disclosures:**
- Internet access is required to **download the installer** from GitHub Releases and for **optional update checks**.
- `.workspace/workspace.db` is **not encrypted by default**; rely on OS user account permissions and disk encryption (e.g., BitLocker). See [SECURITY.md](SECURITY.md) and [docs/DATA_AND_PRIVACY.md](docs/DATA_AND_PRIVACY.md).

---

## Installation Guide

*Instructions below apply once the first tagged Windows release is published:*

1. Visit **[https://github.com/manishvenki/OFFLY/releases/latest](https://github.com/manishvenki/OFFLY/releases/latest)**.
2. Download `OFFLY_1.0.0_x64-setup.exe` (or `OFFLY_1.0.0_x64_en-US.msi`).
3. Run the installer and follow the setup prompts.
4. Launch **OFFLY** from the Start Menu or Desktop shortcut.
5. Choose **Open Existing Folder** or **Create New Workspace** to begin.

### System Requirements

| Component | Minimum | Recommended |
| --- | --- | --- |
| OS | Windows 10 (64-bit, 21H2+) | Windows 11 (64-bit) |
| Runtime | Microsoft Edge WebView2 | Latest Evergreen WebView2 |
| RAM | 4 GB | 8 GB+ |
| Storage | 250 MB free + workspace documents | 1 GB+ SSD |

---

## Developer Setup

### Prerequisites
- Node.js 20.19+ (Node 22 LTS recommended)
- Rust & Cargo (`x86_64-pc-windows-msvc` on Windows)
- Visual Studio C++ Build Tools (Desktop development with C++)
- Windows SDK
- Git

### Verified Commands (from `package.json`)

```bash
npm install
npm run typecheck     # TypeScript strict check (verified: 0 errors)
npm run lint          # ESLint check (verified: 0 errors, 1 warning)
npm run test          # Vitest unit tests (verified: 12/12 passed)
npm run build         # Vite production bundle (verified)
npm run test:e2e      # Playwright E2E + screenshot capture (verified: 1/1 passed)
```

### Native Tauri 2 Commands (requires Rust MSVC + VS C++ Build Tools)

```bash
npm run tauri:dev     # Launch native desktop app in development mode
npm run tauri:build   # Build Windows NSIS & MSI installers
```

---

## Auto-Updater

OFFLY integrates `tauri-plugin-updater` configured to check `https://github.com/manishvenki/OFFLY/releases/latest/download/latest.json`:

1. **Developer flow:** Push changes to `main` → tag a release (`v1.0.1`) → GitHub Actions builds, signs, and publishes the GitHub Release assets.
2. **User flow:** Open OFFLY → **Tools → Check for Updates** → review version notes → select **Update & Restart**.
3. **Safety:** Updates are user-controlled, verify cryptographic signatures once configured, never interrupt active editing, and fail gracefully offline.

*Status:* Plugin and workflow wiring are committed; generating the signing keypair and populating `plugins.updater.pubkey` in `src-tauri/tauri.conf.json` + GitHub Actions secrets are still pending before signed updates go live.

---

## Project Status

| Component | Status | Notes |
| --- | --- | --- |
| Brand Identity & Design System | Tested | Strict monochrome Dark/Light/System themes |
| Workspace Manager & Welcome Screen | Tested | Browser runtime tested; native dialog code written |
| File Explorer | Tested | CRUD, drag-and-drop, shortcuts, context menus verified |
| Word Studio (Tiptap v3 + DOCX) | Tested | Formatting, A4 view, DOCX/HTML import/export verified |
| Sheets Studio (Univer v1.7 + XLSX/CSV) | Tested | Formula engine, multi-sheet, XLSX/CSV codecs verified |
| PDF Studio (PDF.js v4 + `pdf-lib`) | Tested | Render, search, rotate, merge, split, extract, annotate verified |
| Autosave, Recovery & Backups | Tested | Unit & E2E tested in local adapter; Rust module awaiting compile |
| Tauri 2 Rust Backend (`src-tauri/`) | Implemented | Written; `cargo test` pending Windows MSVC environment / CI |
| Windows Installers (NSIS / MSI) | Planned | Workflow configured; first tagged build pending |
| Signed Auto-Updater | Planned | Key generation & secret setup pending |
| Public GitHub Release | Planned | No release published yet |

---

## Roadmap

| Phase | Milestone | Status |
| --- | --- | --- |
| Phase 1 | Project foundation & brand assets | Done |
| Phase 2 | Workspace manager & storage architecture | Done (native compile pending) |
| Phase 3 | File Explorer | Done (native compile pending) |
| Phase 4 | Word Studio (Tiptap + DOCX) | Done |
| Phase 5 | Sheets Studio (Univer + XLSX/CSV) | Done |
| Phase 6 | PDF Studio (PDF.js + `pdf-lib`) | Done |
| Phase 7 | Autosave, recovery & backups | Done (native compile pending) |
| Phase 8 | UI polish, strict B&W theme & security guards | Done |
| Phase 9 | Unit, E2E & native Rust testing | In progress (Vitest & Playwright passed; Cargo pending) |
| Phase 10 | Windows installer packaging (NSIS / MSI) | Planned (CI workflow ready) |
| Phase 11 | Signed auto-updater setup | Planned (pubkey & secrets pending) |
| Phase 12 | First public GitHub Release (`v1.0.0`) | Planned |

---

## Documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Installation Guide](docs/INSTALLATION.md)
- [Workspace Guide](docs/WORKSPACE_GUIDE.md)
- [User Guide](docs/USER_GUIDE.md)
- [Build & Release Guide](docs/BUILD_AND_RELEASE.md)
- [Data & Privacy](docs/DATA_AND_PRIVACY.md)
- [Troubleshooting](docs/TROUBLESHOOTING.md)
- [Changelog](CHANGELOG.md)
- [Contributing](CONTRIBUTING.md)
- [Security Policy](SECURITY.md)

---

## License & Security

- **License:** Distributed under the [MIT License](LICENSE).
- **Contributing:** See [CONTRIBUTING.md](CONTRIBUTING.md) for guidelines and PR checks.
- **Security Reporting:** Do not include sensitive documents or keys in public issues. Report vulnerabilities privately via [GitHub Security Advisories](https://github.com/manishvenki/OFFLY/security/advisories/new) or review [SECURITY.md](SECURITY.md).

---

<div align="center">

**OFFLY** — *Less noise. More work.*

</div>
