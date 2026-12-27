# User Guide

## File Explorer

- Browse folders with breadcrumbs and switch between **list** and **grid** views.
- Use the toolbar to create files/folders, paste, refresh, or filter/sort entries.
- Right-click any item for **Open, Rename (F2), Copy, Cut, Duplicate, Delete**.
- Drag and drop files onto folders or breadcrumbs to move them.
- Shortcuts: `Ctrl+C`, `Ctrl+X`, `Ctrl+V`, `F2`, `Delete`.

## Word Studio

- A4 paper layout with optional header/footer display and zoom controls.
- Full formatting toolbar: headings, bold/italic/underline/strikethrough, font family/size, text color, highlight, alignment, bullet/numbered lists, tables, images, hyperlinks, page breaks, undo/redo.
- **Find & Replace** toolbar for quick edits.
- Export to **DOCX**, **HTML**, or **Print/PDF**. Import existing **DOCX** files.

*Compatibility note:* DOCX import uses `mammoth` and DOCX export uses `docx`. Complex Microsoft Word macros, Track Changes, or custom SmartArt are not preserved.

## Sheets Studio

- Powered by **Univer** (Apache-2.0) with full formula engine (`SUM`, `AVERAGE`, `MIN`, `MAX`, `COUNT`, `COUNTA`, `IF`, `AND`, `OR`, `CONCAT`, `LEN`, `ROUND`, `TODAY`, `NOW`, and more).
- Native multi-sheet workbooks saved locally as `.offlysheet` (JSON), with direct **XLSX** and **CSV** import/export via SheetJS (`xlsx`).
- Formulas are never evaluated using arbitrary JavaScript `eval()`.

## PDF Studio

- Renders pages offline using `pdfjs-dist` with bundled worker.
- Navigation, zoom, fit-to-width, fit-to-page, full-text search across pages, copyable text layer, and print.
- Non-destructive tools via `pdf-lib`: **Rotate**, **Extract Page**, **Split**, **Merge**, and **Annotate**. Manipulation operations always create a new copy so your original PDF is never silently overwritten.
- Encrypted/password-protected or corrupted PDFs display a clear explanation.

## Settings

- **Appearance:** Dark, Light, System (strict monochrome).
- **Auto Save:** Toggle and debounce interval (0.8s – 10s).
- **Workspace:** Resume last workspace and manage recent list.
- **Storage & Backup:** Create, verify SHA-256, and restore backups; run SQLite integrity check; inspect diagnostic logs.
- **Keyboard Shortcuts:** Built-in cheat sheet.
- **About:** Version, license, links, and update check.
