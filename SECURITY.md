# Security Policy

## Local-First Privacy Guarantees

OFFLY is designed to keep user documents on the local computer:

- Workspace files are stored directly on disk as standard files.
- SQLite metadata (`.workspace/workspace.db`) is isolated per workspace.
- Every Rust filesystem operation validates resolved canonical paths against the workspace root to prevent path traversal (`..`, absolute paths, symlink escapes).
- Diagnostic logs under `.workspace/logs/` never record document contents.
- No mandatory telemetry or automatic document uploads exist.
- Tauri updater checks verify cryptographic release signatures before installation when configured with a public key.

## Security Limitations (Honest Disclosure)

- **Database encryption is not enabled by default.** `.workspace/workspace.db` is a standard SQLite file protected by your operating system's user account permissions and disk encryption (e.g., BitLocker).
- **Windows SmartScreen:** Unsigned community builds may trigger a Windows SmartScreen warning until an EV/OV code-signing certificate is configured in the release pipeline.
- **PDF encryption:** Password-protected PDFs are detected and rejected cleanly rather than bypassed.

## Reporting a Vulnerability

Please report security vulnerabilities responsibly by opening a private security advisory on GitHub at:
https://github.com/manishvenki/OFFLY/security/advisories/new

Do not include sensitive personal documents or private keys in issue reports.
