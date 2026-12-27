# Changelog

All notable changes to OFFLY are documented in this file.

## [1.0.0] - 2026-12-27

### Added
- **Workspace System:** First-launch Welcome Screen, Create New Workspace, Open Existing Folder (without reorganizing files), Recent Workspaces history, Resume Previous Workspace, and multi-workspace isolation.
- **Design System:** Strict black-and-white monochrome UI with Dark, Light, and System themes, Lucide icons, restrained animations, reduced-motion support, and splash screen.
- **File Explorer:** List and grid views, breadcrumbs, create/rename/copy/cut/paste/move/duplicate/delete with confirmation, drag-and-drop moves, context menus, search, sorting, metadata preview, and keyboard shortcuts.
- **Word Studio (Tiptap):** A4 page layout, formatting toolbar, headings, alignment, lists, tables, images, hyperlinks, find & replace, word count, headers/footers, zoom, print, HTML export, and real DOCX import (`mammoth`) & export (`docx`).
- **Sheets Studio (Univer):** Apache-2.0 Univer spreadsheet engine with multi-sheet support, formulas, formula bar, and real XLSX/CSV import & export (`xlsx`).
- **PDF Studio (PDF.js + pdf-lib):** Offline page rendering, navigation, zoom, fit width/page, text search, copyable page text, rotate, extract page, split, merge, annotate (saved to new copy without overwriting source), download, and print.
- **Tauri 2 Rust Backend:** Modular Rust architecture with bundled `rusqlite` SQLite database, WAL mode, versioned migrations, integrity checks, atomic temp-file writes, SHA-256 external conflict detection, path traversal protection, recovery checkpoints, ZIP backup/restore with SHA-256 verification, and local diagnostic logs.
- **Settings, Error Handling & Updater:** Minimal 6-section Settings modal, centralized error modal with recovery suggestions, toast notifications, and official Tauri updater integration targeting GitHub Releases.
- **CI/CD & Distribution:** GitHub Actions workflows for CI, Windows installer builds (NSIS & MSI), and tagged GitHub Releases.
- **Brand Assets & Docs:** Generated monochrome geometric OFFLY icons (PNG/ICO/SVG), README banner, social preview, and full documentation under `docs/`.
