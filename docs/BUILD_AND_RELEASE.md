# Build & Release Guide

## Local Development Build

```bash
npm install
npm run typecheck
npm run lint
npm run test
npm run build
```

To run the native Tauri 2 desktop app locally (requires Rust MSVC + Visual Studio C++ Build Tools + Windows SDK):

```bash
npm run tauri:dev
```

To build Windows installers locally:

```bash
npm run tauri:build
```

Outputs appear under:
- `src-tauri/target/release/bundle/nsis/OFFLY_1.0.0_x64-setup.exe`
- `src-tauri/target/release/bundle/msi/OFFLY_1.0.0_x64_en-US.msi`

## Signing Updater Artifacts

Generate a Tauri updater keypair (keep the private key secret — NEVER commit it):

```bash
npx tauri signer generate -w ~/.tauri/offly.key
```

1. Copy the generated **public key** into `src-tauri/tauri.conf.json` → `plugins.updater.pubkey`.
2. Add the **private key** content to GitHub repository secret `TAURI_SIGNING_PRIVATE_KEY` (and optional `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`).

## Publishing a Release via GitHub Actions

1. Bump `version` in `package.json`, `src-tauri/Cargo.toml`, `src-tauri/tauri.conf.json`, and `src/types/offly.ts`.
2. Update `CHANGELOG.md`.
3. Commit and push to `main`.
4. Create and push a version tag:

```bash
git tag v1.0.0
git push origin v1.0.0
```

GitHub Actions (`.github/workflows/release.yml`) automatically runs tests, builds the Windows NSIS & MSI installers, generates signed updater artifacts, and publishes the GitHub Release.
