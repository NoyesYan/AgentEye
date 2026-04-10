import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

let agentEyeProcess: ReturnType<typeof spawn> | null = null;

/**
 * Launch the AgentEye Tauri application if not already running.
 * Searches several known locations for the executable.
 */
export async function launchAgentEye(): Promise<void> {
  const exePath = findAgentEyeExe();
  if (!exePath) {
    throw new Error(
      "AgentEye executable not found. Please build the project first:\n" +
        "  cd <project-root> && pnpm tauri build",
    );
  }

  agentEyeProcess = spawn(exePath, [], {
    detached: true,
    stdio: "ignore",
    windowsHide: false,
  });
  agentEyeProcess.unref();
}

export function stopAgentEye(): void {
  if (agentEyeProcess) {
    agentEyeProcess.kill();
    agentEyeProcess = null;
  }
}

function findAgentEyeExe(): string | null {
  const projectRoot = findProjectRoot();

  const candidates = [
    // Release build (preferred)
    join(projectRoot, "src-tauri", "target", "release", "agent-eye.exe"),
    // Debug build
    join(projectRoot, "src-tauri", "target", "debug", "agent-eye.exe"),
    // Windows install location
    join(
      process.env.LOCALAPPDATA || "",
      "com.agenteye.app",
      "agent-eye.exe",
    ),
    // Alternate install path
    join(process.env.PROGRAMFILES || "", "AgentEye", "agent-eye.exe"),
  ];

  for (const candidate of candidates) {
    if (candidate && existsSync(candidate)) return candidate;
  }
  return null;
}

function findProjectRoot(): string {
  const __dirname = dirname(fileURLToPath(import.meta.url));
  // When running from dist/: packages/mcp-server/dist/ → project root
  // When running from src/ via tsx: packages/mcp-server/src/ → project root
  return join(__dirname, "..", "..", "..");
}
