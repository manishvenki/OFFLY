# Contributing to OFFLY

Thank you for your interest in contributing to **OFFLY** (*Less noise. More work.*).

## Principles

1. **Offline-first & privacy-first** — never introduce mandatory cloud calls, telemetry, or analytics.
2. **Monochrome minimalism** — adhere strictly to the black-and-white design tokens in `src/index.css`.
3. **Zero data loss** — use atomic writes, validation, and explicit confirmation before destructive actions.
4. **Honest documentation** — document actual behavior and limitations accurately.

## Development Setup

### Prerequisites
- Node.js 20.19+ (Node 22 LTS recommended)
- npm 10+
- Rust stable (`x86_64-pc-windows-msvc` on Windows)
- Visual Studio C++ Build Tools (Desktop development with C++ + Windows SDK)
- Microsoft Edge WebView2 Runtime (pre-installed on Windows 11)

### Common Commands

```bash
npm install
npm run typecheck
npm run lint
npm run test
npm run build
npm run tauri:dev
```

For Rust backend checks:

```bash
cd src-tauri
cargo fmt -- --check
cargo test
```

## Pull Request Checklist

- [ ] TypeScript strict check passes (`npm run typecheck`)
- [ ] ESLint passes (`npm run lint`)
- [ ] Unit tests pass (`npm run test`)
- [ ] No private keys, local `.workspace/` folders, or SQLite `.db` files committed
- [ ] Updated relevant docs if behavior changed
