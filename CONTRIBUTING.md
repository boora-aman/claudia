# Contributing to Claudia

Thanks for your interest in improving Claudia! This document describes how to set up your dev environment, the conventions we follow, and how to send a good pull request.

## Code of Conduct

By participating in this project you agree to abide by the [Code of Conduct](CODE_OF_CONDUCT.md).

## Ways to contribute

- **Report bugs** via the [issue tracker](https://github.com/boora-aman/claudia/issues). Please include your distro, Claudia version, `claude --version`, and steps to reproduce.
- **Suggest features** via the issue tracker. Describe the use case first, then the proposed solution.
- **Send patches** via pull requests (see below).
- **Improve documentation** — typos and clarifications are always welcome.

## Development setup

```bash
git clone https://github.com/boora-aman/claudia.git
cd claudia
npm install            # installs deps and bundles vendor JS
npm start              # launch from source
```

You need the `claude` CLI on your `PATH` for the app to do anything useful.

### Project layout

```
claudia/
├── main.js              # Electron main process (spawns claude, IPC)
├── preload.js           # contextBridge API exposed to renderer
├── renderer/
│   ├── index.html
│   ├── styles.css
│   ├── app.js           # chat UI logic
│   └── vendor/          # bundled marked + highlight.js (built)
├── build/
│   └── vendor-entry.js  # esbuild entry for the vendor bundle
├── assets/
│   └── icon.png
└── package.json         # electron-builder config + scripts
```

### Building installers

```bash
npm run dist             # .deb + AppImage into dist/
npm run dist:deb
npm run dist:appimage
```

## Coding conventions

- **JS style:** 2-space indent, single quotes, semicolons, trailing commas on multi-line literals.
- **No frameworks in the renderer.** We deliberately use vanilla JS + a tiny vendor bundle to keep the surface area small.
- **Renderer security:** never disable `contextIsolation`. Add new IPC calls through `preload.js`, never `nodeIntegration`.
- **Comments:** explain *why*, not *what*. Don't narrate the code.
- **No telemetry.** No analytics calls, no remote pings, ever.

## Commit & PR conventions

- Use **Conventional Commits** (`feat:`, `fix:`, `docs:`, `refactor:`, `chore:`, `build:`, `ci:`).
- One logical change per PR. Keep diffs small and reviewable.
- Update `CHANGELOG.md` under `[Unreleased]` for any user-visible change.
- If the PR changes UI, please attach a before/after screenshot.

## Reporting security issues

Do **not** open public issues for security vulnerabilities. Instead, email **aman.boora@alfastack.in** with details. See [SECURITY.md](SECURITY.md).

## Releases

Maintainers cut releases by:

1. Bumping the version in `package.json`.
2. Updating `CHANGELOG.md`.
3. Tagging `vX.Y.Z` and pushing — the release workflow builds and attaches the `.deb` + `AppImage`.

Thanks again for helping make Claudia better.
