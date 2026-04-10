# Copilot Instructions for AgentEye

## Project Overview

AgentEye is a Windows "Dynamic Island"-style always-on-top floating indicator for Vibecoding workflows. Modeled after [vibe-island](https://github.com/VoidChecksum/vibe-island), it monitors multiple AI agent sessions via Named Pipe (`\\.\pipe\agenteye`) and WebSocket (`localhost:14141`), displaying them as a smooth-morphing, mouse-pass-through widget.

Session states: **active → idle → inProgress → waitingForApproval → waitingForAnswer → completed**.

## Tech Stack

- **Tauri v2 (Rust)** — Window management (frameless, transparent, always-on-top, click-through), Named Pipe + WebSocket servers
- **React + TypeScript** — Frontend UI with Zustand state management
- **Tailwind CSS v4 + Framer Motion** — Styling and spring-based animations
- **pnpm** — Package manager (monorepo with `packages/mcp-server`)

## Architecture

```
AI Tool → hook.py → Named Pipe (Win) → SessionStore (Arc<Mutex>) → Tauri Event → Zustand → React UI
MCP Client → WebSocket (legacy compat) ─┘
```

### Rust Backend (`src-tauri/src/`)
- `lib.rs` — App entry point, Tauri commands, system tray, global shortcuts, server spawning
- `sessions/mod.rs` — Multi-session state machine (`Session`, `SessionStore`, `PendingPermission`)
- `socket/mod.rs` — Named Pipe server (`\\.\pipe\agenteye`) + WebSocket server (port 14141)
- `config/mod.rs` — Persistent config (`%APPDATA%/AgentEye/config.json`)
- `sound/mod.rs` — Audio playback (rodio)
- `hooks/mod.rs` — Hook installer (Python scripts for Claude/Codex/Gemini/Cursor/Copilot CLI)
- `platform/mod.rs` — Windows-specific: terminal focus, process detection

### Copilot CLI Hooks (`.github/hooks/`)
- Copilot CLI fires hooks automatically (no user approval needed, unlike MCP tools)
- `agenteye.json` — Per-project hook config referencing `~/.agenteye/copilot_hook.py`
- The hook script maps Copilot CLI events (stdin JSON) → AgentEye HookEvents → Named Pipe
- Events: sessionStart, sessionEnd, userPromptSubmitted, preToolUse, postToolUse, errorOccurred
- Install via: Settings → Install Hooks, or `invoke("install_copilot_hooks", { projectDir: "..." })`

### React Frontend (`src/`)
- `components/notch/NotchPanel.tsx` — Main floating panel (compact pill + expanded view)
- `components/notch/CompactPill.tsx` — Always-visible status pill with session info
- `components/notch/SessionRow.tsx` — Individual session display
- `components/approval/ApprovalCard.tsx` — Permission approval UI (Allow/Deny/Always)
- `components/settings/SettingsPanel.tsx` — 4-tab settings panel
- `components/onboarding/OnboardingScreen.tsx` — First-run setup wizard
- `store/useStore.ts` — Zustand store (sessions, config, UI state)
- `types.ts` — TypeScript types (`Session`, `AppConfig`, `STATUS_COLORS`)

### MCP Server (`packages/mcp-server/`)
- `server.ts` — MCP tools (agenteye_status, agenteye_action, agenteye_dismiss)
- `bridge.ts` — WebSocket bridge converting legacy MCP states → hook events
- `install.ts` — Auto-register MCP server in Claude/Copilot configs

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
- Mouse passthrough is toggled via `invoke("set_ignore_cursor", ...)` — disabled for interactive states (approval, settings)
- Permission approval uses `tokio::sync::oneshot::channel` to hold the pipe connection (5min timeout)

## IPC Protocol

### Hook Events (Named Pipe / WebSocket)
```json
{
  "session_id": "uuid",
  "hook_event_name": "SessionStart|PreToolUse|PostToolUse|PermissionRequest|Stop",
  "cwd": "/path/to/project",
  "tool_name": "bash",
  "tool_input": { "command": "npm test" },
  "_source": "claude"
}
```

### Legacy MCP Payloads (backward-compatible via WebSocket)
```json
{
  "state": "thinking",
  "message": "Analyzing context",
  "progress": null,
  "actionOptions": [],
  "log": ""
}
```
