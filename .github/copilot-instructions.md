# Copilot Instructions for AgentEye

## Project Overview

AgentEye is a Windows "Dynamic Island"-style always-on-top floating indicator for Vibecoding workflows. It receives real-time status updates from background CLI tools or AI Agents (via WebSocket on `localhost:14141`) and displays them as a smooth-morphing, mouse-pass-through widget.

Key states: **idling → thinking → executing → success / error / action (needs human input)**.

## Tech Stack

- **Tauri v2 (Rust)** — Window management (frameless, transparent, always-on-top, click-through), WebSocket server backend
- **React + TypeScript** — Frontend UI
- **Framer Motion** — Spring-based animations for Dynamic Island morphing
- **pnpm** — Package manager

## Architecture

```
CLI/Agent → WebSocket (JSON) → Rust Backend → Tauri Event → React → State Machine → Framer Motion UI
```

- `src-tauri/src/lib.rs` — Tauri setup, WebSocket server (tokio-tungstenite on port 14141), Tauri commands for window resize and cursor passthrough
- `src/App.tsx` — Main React component: listens for `agent-state` Tauri events, manages state, syncs window size
- `src/components/DynamicIsland.tsx` — Animated UI container with per-state sub-components
- `src/types.ts` — Shared TypeScript types (`AgentState`, `AgentPayload`)

## Build & Run Commands

```bash
pnpm install                  # Install dependencies
pnpm tauri dev                # Dev mode with hot-reload
pnpm tauri build              # Release build (outputs .exe, .msi, .nsis)
node scripts/simulate.mjs     # Run simulation to test all states
```

## Conventions

- README and user-facing docs are in **Chinese (中文)**
- Code comments and commit messages in **English**
- Use `tauri::async_runtime::spawn` (not `tokio::spawn`) for async tasks in Tauri setup
- Window size must be synced via `invoke("resize_window", ...)` whenever the UI state changes
- Mouse passthrough is toggled via `invoke("set_ignore_cursor", ...)` — enabled for passive states, disabled for interactive states (action, error)

## WebSocket API Protocol

```json
{
  "state": "thinking",            // idling | thinking | executing | action | success | error
  "message": "Analyzing context", // Display text
  "progress": null,               // 0-100 integer (executing state only)
  "actionOptions": [],            // Button labels (action state only)
  "log": ""                       // Detailed log (error state only)
}
```
