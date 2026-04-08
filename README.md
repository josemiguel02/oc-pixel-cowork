<div align="center">

<img src="./client/public/favicon.svg" width="96" alt="OpenCode Pixel Cowork icon" />

# OpenCode Pixel Cowork

Realtime pixel-office monitor for OpenCode agents.

![Node.js 22.22.0](https://img.shields.io/badge/Node.js-22.22.0-3c873a?style=flat-square)
![React 19](https://img.shields.io/badge/React-19-149eca?style=flat-square)
![Fastify 4](https://img.shields.io/badge/Fastify-4-000000?style=flat-square)
![PixiJS 8](https://img.shields.io/badge/PixiJS-8-ff2d55?style=flat-square)
![Tauri 2](https://img.shields.io/badge/Tauri-2-24C8DB?style=flat-square)

[Quick Start](#quick-start) • [Configuration](#configuration) • [Architecture](#architecture) • [Scripts](#scripts)

</div>

OpenCode Pixel Cowork watches OpenCode activity from SQLite, builds a canonical live state on the backend, and renders agents in a 2D pixel world in real time.

## Features

- Live 2D office monitor powered by `@pixi/react` + `pixi.js`.
- Realtime agent updates over WebSockets (`spawn`, `tool`, `idle`, `shutdown`, `permission`, `anomaly`, `task`).
- Side panels for `Activity`, `Sessions`, `Leaderboard`, `Tasks`, and `Settings`.
- Configurable sprite styles (`robot`, `humanoid`, `claude-style`) with per-agent color variation.
- Zone-based world visualization (`search`, `terminal`, `web`, `files`, `thinking`, `messaging`, `spawn`, `idle`, `tasks`).
- Audio cues for key events with runtime volume and enable/disable controls.

## Architecture

```text
OpenCode SQLite DB (+ WAL)
  -> OpenCodeWatcher
  -> AgentStateManager (source of truth)
  -> Broadcaster
  -> WebSocket /ws
  -> Zustand client store
  -> React + Pixi render loop
```

### Runtime components

- `server/`: Fastify API + WebSocket server, DB/WAL watcher, canonical state manager, broadcast layer.
- `client/`: React + Zustand + Pixi renderer, realtime panels, world simulation and interaction controls.

> [!NOTE]
> The backend is the source of truth. The frontend only mirrors WebSocket state.

## Prerequisites

- Node.js `22.22.0` (pinned via `.node-version` / `.nvmrc`)
- OpenCode installed and running on the same machine
- npm (repo uses workspaces)
- Rust toolchain (`rustup`) for Tauri builds
- Platform prerequisites for Tauri:
- macOS: Xcode Command Line Tools
- Windows: Microsoft C++ Build Tools + WebView2
- Linux: `libwebkit2gtk-4.1-dev`, `libxdo-dev`, `libssl-dev`, `libayatana-appindicator3-dev`, `librsvg2-dev`

## Quick Start

```bash
fnm use 22.22.0
cp .env.example .env
npm install
npm run dev
```

Then open:

- Client: `http://127.0.0.1:5173`
- Server health: `http://127.0.0.1:3333/healthz`
- WebSocket: `ws://127.0.0.1:3333/ws`

> [!TIP]
> Keep OpenCode active while running the app so the backend can read fresh WAL updates.

Desktop dev with Tauri:

```bash
npm run tauri:dev
```

## Configuration

### Server (`.env`)

| Variable | Default | Description |
| --- | --- | --- |
| `BACKEND_PORT` | `3333` | Preferred backend port (takes precedence over `PORT`) |
| `BACKEND_HOST` | `127.0.0.1` | Preferred backend host (takes precedence over `HOST`) |
| `PORT` | `3333` | HTTP/WebSocket server port |
| `HOST` | `127.0.0.1` | HTTP/WebSocket bind host |
| `OPENCODE_DB_PATH` | auto-detected | OpenCode SQLite DB path override |
| `OPENCODE_ACTIVE_THRESHOLD_MS` | `600000` | Session recency window for initial replay |
| `OPENCODE_WAL_POLL_INTERVAL_MS` | `500` | WAL polling interval |

DB auto-detection checks:

- `OPENCODE_DB_PATH` (if set)
- `~/.local/share/opencode/opencode.db`
- `%LOCALAPPDATA%/opencode/opencode.db` (Windows)
- `~/.opencode/opencode.db`

### Client

| Variable | Default | Description |
| --- | --- | --- |
| `VITE_WS_URL` | inferred from location | Explicit WebSocket endpoint override |

When running Vite locally (`:5173`/`:4173`) or inside Tauri, the client defaults to `ws://127.0.0.1:3333/ws`.

## Scripts

### Root

| Command | Description |
| --- | --- |
| `npm run dev` | Run server + client in parallel |
| `npm run dev:server` | Run backend watcher/server only |
| `npm run dev:client` | Run Vite frontend only |
| `npm run build` | Build server and client |
| `npm run build:server` | Build backend (`tsc`) |
| `npm run build:client` | Build frontend (`tsc` + Vite) |
| `npm run tauri:prepare` | Build app + prepare backend runtime and Node sidecar |
| `npm run tauri:dev` | Run Tauri desktop app in dev mode |
| `npm run tauri:build` | Build Tauri installers/bundles for current platform |

### Workspace

- `client`: `npm --workspace client run dev|build|preview`
- `server`: `npm --workspace server run dev|build|start`

## Desktop Packaging (Tauri v2)

Runtime strategy:

- `server` remains Node/Fastify for now.
- During `tauri:prepare`, the backend build output and `server/node_modules` are copied into `src-tauri/backend`.
- A platform-specific Node runtime is copied into `src-tauri/binaries/backend-node-<target-triple>`.
- In release mode, Tauri starts that sidecar, waits for `GET /healthz`, emits `backend-ready`, and then the UI connects.

Bundle targets configured in `src-tauri/tauri.conf.json`:

- macOS: `app`, `dmg`
- Windows: `msi`, `nsis`
- Linux: `deb`, `rpm`, `appimage`

Local desktop build:

```bash
npm run tauri:build
```

GitHub Actions release matrix:

- Workflow: `.github/workflows/tauri-release.yml`
- Native runners: `macos-latest`, `windows-latest`, `ubuntu-22.04`
- Trigger: tag push `v*` or manual dispatch
- Artifacts: uploaded from `src-tauri/target/release/bundle`

## API and WebSocket

### HTTP

- `GET /healthz` -> `{ ok, app, timestamp }`

### WebSocket (`/ws`)

Server message types include:

- `full_state`
- `agent:spawn`, `agent:update`, `agent:idle`, `agent:shutdown`
- `permission:request`, `permission:resolved`
- `anomaly:alert`
- `task:completed`, `taskgraph:snapshot`
- `agent:history`, `pong`

Client message types:

- `ping`
- `request:history`

## Project Structure

```text
.
├── client/                 # React + Pixi UI
│   ├── src/app             # app shell/layout
│   ├── src/components      # monitor + side panels
│   ├── src/state           # zustand store + ws client
│   └── src/world           # world layout/renderer
├── server/                 # Fastify + watcher backend
│   ├── src/state           # canonical agent/task state manager
│   ├── src/watcher         # OpenCode SQLite/WAL watcher + parser
│   └── src/ws              # websocket handler + broadcaster
├── src-tauri/              # Tauri desktop host + bundling
├── scripts/                # Tauri runtime preparation scripts
├── .env.example
└── package.json            # workspace scripts
```

## Troubleshooting

> [!IMPORTANT]
> If the server falls back to another port because `3333` is busy, the client may fail to connect unless you set `VITE_WS_URL` to the new WebSocket URL.

> [!TIP]
> If no agents appear, verify that OpenCode is running and that `OPENCODE_DB_PATH` points to a valid `opencode.db`.
