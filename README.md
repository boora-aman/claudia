# Claudia

> A native-feeling Linux desktop client for [Claude Code](https://www.anthropic.com/claude-code).

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Platform: Linux](https://img.shields.io/badge/platform-linux-blue.svg)](#install)
[![Electron](https://img.shields.io/badge/electron-33-47848F.svg)](https://www.electronjs.org/)
[![Status: alpha](https://img.shields.io/badge/status-alpha-orange.svg)](#status)

Claudia is an open-source desktop wrapper around the official `claude` CLI, giving Linux users a chat-style GUI similar to the macOS and Windows Claude apps. It launches `claude` under the hood, streams responses, renders Markdown, manages sessions, and ships as a `.deb` or `AppImage`.

> Claudia is an **independent, community project**. It is not built, endorsed, or distributed by Anthropic.

---

## Table of Contents

- [Screenshots](#screenshots)
- [Features](#features)
- [Status](#status)
- [Install](#install)
- [Requirements](#requirements)
- [Usage](#usage)
- [Configuration](#configuration)
- [Build from source](#build-from-source)
- [Architecture](#architecture)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)
- [Acknowledgements](#acknowledgements)

---

## Screenshots

> _Add screenshots to `docs/screenshots/` and reference them here._

```
┌──────────────────────────────────────────────────────────┐
│  C  Claudia          +     │  New chat                    │
│  ─────────────────────────  │  claude 2.x                  │
│  • Refactor auth flow       │                              │
│  • Debug build pipeline     │  You                         │
│  • New chat                 │    Summarize this directory  │
│                             │                              │
│  Working dir   change       │  Claude                      │
│  ~/projects/api             │    The directory contains... │
│  claude 2.1.156             │                              │
│                             │  [ Message Claude… ]  [Send] │
└──────────────────────────────────────────────────────────┘
```

---

## Features

- 🖥️ **Native desktop window** — proper app icon, taskbar entry, menu bar, `.desktop` integration.
- 💬 **Chat-style UI** — streaming Markdown rendering with code syntax highlighting (highlight.js).
- 🧵 **Session management** — multi-session sidebar with persistent history per chat.
- 🔁 **Resume** — uses `claude --resume <id>` so each chat keeps its full context across messages.
- 🛠️ **Tool-use rendering** — shows tool invocations and results inline as collapsible blocks.
- 📂 **Per-chat working directory** — pick the folder Claude operates against.
- 📦 **Single binary** — distributed as a `.deb` and an `AppImage`. No global Node install required for end users beyond the `claude` CLI.
- 🌗 **Dark by default** — tuned for a comfortable reading experience.

---

## Status

**Alpha (v0.1.0).** Claudia is usable day-to-day but is still maturing. The interactive `claude` TUI (slash commands, in-place edits, etc.) is **not** exposed in this chat-style UI — Claudia talks to `claude -p` in stream-json mode. If you need the full interactive TUI, use the CLI directly in a terminal.

---

## Install

### Option A — Download a release

Grab the latest `.deb` or `AppImage` from the [Releases page](https://github.com/boora-aman/claudia/releases).

**Debian / Ubuntu (.deb):**

```bash
sudo apt install ./Claudia-0.1.0-amd64.deb
```

**Any Linux (AppImage):**

```bash
chmod +x Claudia-0.1.0-x86_64.AppImage
./Claudia-0.1.0-x86_64.AppImage
```

### Option B — Build it yourself

See [Build from source](#build-from-source).

---

## Requirements

- **Linux x86_64** (tested on Ubuntu 26.04). Other distros should work; please report.
- **Claude Code CLI** installed and on your `PATH`. Install per [Anthropic's docs](https://docs.claude.com/en/docs/claude-code/setup).

  ```bash
  npm install -g @anthropic-ai/claude-code
  claude --version   # should print 2.x
  ```

- Run `claude` once in a terminal to log in / set up auth before opening Claudia.

---

## Usage

1. Launch **Claudia** from your application menu (or run `claudia` from the terminal after installing the `.deb`).
2. Pick a working directory via the **change** link in the sidebar — this is the folder Claude will inspect when it runs filesystem tools.
3. Type a message and press **Enter**. Responses stream live with Markdown + code highlighting.
4. Click **+** (or **Ctrl+N**) to start a new chat. Sessions are saved automatically and persisted between runs.

### Keyboard shortcuts

| Shortcut          | Action               |
|-------------------|----------------------|
| `Enter`           | Send message         |
| `Shift+Enter`     | New line             |
| `Ctrl+N`          | New chat             |
| `Ctrl+R`          | Reload window        |
| `Ctrl+Shift+I`    | Toggle DevTools      |
| `F11`             | Toggle fullscreen    |

---

## Configuration

Session data lives in:

```
~/.config/claudia/sessions.json
```

You can override the path to the `claude` binary with an environment variable:

```bash
CLAUDE_BIN=/custom/path/to/claude claudia
```

---

## Build from source

### Prerequisites

- Node.js ≥ 20
- npm ≥ 10
- The `claude` CLI on your `PATH`

### Steps

```bash
git clone https://github.com/boora-aman/claudia.git
cd claudia
npm install               # also bundles vendor JS via postinstall
npm start                 # run the app from source
npm run dist              # build both .deb and AppImage into dist/
npm run dist:deb          # just the .deb
npm run dist:appimage     # just the AppImage
```

Artifacts are written to `dist/`.

---

## Architecture

```
┌───────────────────────────────────────────────┐
│              Electron main process            │
│  - spawns `claude -p --output-format          │
│    stream-json --resume <id>` per message     │
│  - parses NDJSON events and forwards them     │
│    over IPC to the renderer                   │
└────────────────────┬──────────────────────────┘
                     │  IPC (contextBridge)
                     ▼
┌───────────────────────────────────────────────┐
│              Renderer (chat UI)               │
│  - vanilla JS + marked + highlight.js         │
│  - streams assistant text, renders tool calls │
│  - persists sessions via main process         │
└───────────────────────────────────────────────┘
```

- **Sandboxed renderer** with `contextIsolation: true`. Only a small `cc.*` API is exposed via `preload.js`.
- **No telemetry.** Claudia does not phone home. All traffic goes through the `claude` CLI you already trust.
- **Vendor bundle** (`renderer/vendor/vendor.js`) is built once at install time by esbuild.

---

## Roadmap

- [ ] Optional embedded xterm.js mode for the full interactive `claude` TUI
- [ ] First-class slash command palette
- [ ] Image / file drag-and-drop
- [ ] System tray + global hotkey
- [ ] Themes (light mode, high contrast)
- [ ] Snap and Flatpak packaging
- [ ] arm64 builds
- [ ] Telemetry-free crash reporter (opt-in)

See [open issues](https://github.com/boora-aman/claudia/issues) for the live list.

---

## Contributing

Contributions are very welcome. Please read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a PR.

For bug reports and feature requests, use the [issue templates](https://github.com/boora-aman/claudia/issues/new/choose).

---

## License

[MIT](LICENSE) © 2026 Aman Boora

---

## Acknowledgements

- [Anthropic](https://www.anthropic.com/) for the Claude Code CLI.
- [Electron](https://www.electronjs.org/), [marked](https://github.com/markedjs/marked), [highlight.js](https://highlightjs.org/), and [esbuild](https://esbuild.github.io/).

> The name "Claude" and "Claude Code" are trademarks of Anthropic. Claudia is an independent project and uses the `claude` CLI as an external dependency. It is not affiliated with, endorsed by, or sponsored by Anthropic.
