# Troubleshooting

### "Folder unavailable" or workspace missing
- Confirm the drive/folder has not been moved, renamed, or disconnected.
- Remove stale entries from **Recent Workspaces** on the Welcome Screen (this does not delete files).

### Save conflict detected (`EXTERNAL_CONFLICT`)
- The file was modified outside OFFLY since you opened it.
- Export or save a copy of your current changes before overwriting, then reopen the file.

### Encrypted or damaged PDF cannot open
- Password-protected PDFs are not decrypted automatically. Unlock the PDF externally with a trusted tool before opening it in OFFLY PDF Studio.

### Windows SmartScreen warning during install
- Unsigned builds display SmartScreen warnings. Download strictly from the official GitHub Releases page and select **More info → Run anyway**.

### Update check reports "Offline" or unreachable
- Core OFFLY editing, storage, and backup features do not need internet. Try checking updates again when connected.

### Database integrity warning
- Open **Settings → Storage & Backup → Check SQLite Integrity**. If corrupted, restore from a verified backup archive.
