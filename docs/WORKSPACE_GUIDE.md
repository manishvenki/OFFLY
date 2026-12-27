# Workspace Guide

OFFLY works like a local desktop IDE: your files stay inside regular folders on your disk.

## Creating a New Workspace

1. On the Welcome Screen, click **Create New Workspace**.
2. Choose a workspace name and parent directory.
3. Optionally keep **Include starter templates** checked to add sample Word, Sheets, and PDF files.
4. OFFLY creates:
   - `Documents/Word`, `Documents/Sheets`, `Documents/PDF`
   - `Templates/Letters`, `Templates/Reports`, `Templates/Invoices`
   - `Attachments/`
   - `Backups/`
   - `.workspace/` (`workspace.db`, `metadata.json`, `settings.json`, `logs/`, `recovery/`)

## Opening an Existing Folder

1. Click **Open Existing Folder**.
2. Choose any local directory.
3. OFFLY initializes only `.workspace/` metadata inside that folder and **never reorganizes or deletes your existing files**.
4. If you later want standard folders, click **Create Documents / Templates** inside the Explorer banner.

## Recent Workspaces & Isolation

- Remove entries from **Recent Workspaces** anytime without deleting the actual folder on disk.
- Switch workspaces via **File → Close Workspace**. Records in `.workspace/workspace.db` never mix between workspaces.
