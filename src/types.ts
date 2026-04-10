// ─── Session Types (match Rust backend) ───

export type SessionStatus =
  | "active"
  | "idle"
  | "inProgress"
  | "waitingForApproval"
  | "waitingForAnswer"
  | "completed";

export interface Session {
  id: string;
  source: string;
  status: SessionStatus;
  cwd?: string;
  lastUserText?: string;
  lastAssistantMessage?: string;
  toolName?: string;
  toolInput?: unknown;
  title?: string;
  terminalPid?: number;
  terminalApp?: string;
  startedAt: string;
  lastActivity: string;
}

// ─── Config Types ───

export interface AppConfig {
  display: DisplayConfig;
  shortcuts: ShortcutConfig;
  sound: SoundConfig;
  general: GeneralConfig;
}

export interface DisplayConfig {
  position: string;
  opacity: number;
  layout: string;
  showToolNames: boolean;
  showSessionTime: boolean;
  windowX?: number | null;
  windowY?: number | null;
}

export interface ShortcutConfig {
  togglePanel: string;
  approveAll: string;
  denyAll: string;
}

export interface SoundConfig {
  enabled: boolean;
  volume: number;
}

export interface GeneralConfig {
  launchAtLogin: boolean;
  autoInstallHooks: boolean;
  staleSessionCleanupMinutes: number;
}

// ─── Legacy MCP compat ───

export type AgentState = "idling" | "thinking" | "executing" | "action" | "success" | "error";

export interface AgentPayload {
  state: AgentState;
  message: string;
  progress?: number;
  actionOptions?: string[];
  log?: string;
}

// ─── UI Helpers ───

export const SOURCE_LABELS: Record<string, string> = {
  claude: "Claude",
  codex: "Codex",
  gemini: "Gemini",
  copilot: "Copilot",
  cursor: "Cursor",
  mcp: "MCP",
  unknown: "Agent",
};

export const STATUS_COLORS: Record<SessionStatus, string> = {
  active: "#3b82f6",
  idle: "#22c55e",
  inProgress: "#3b82f6",
  waitingForApproval: "#f97316",
  waitingForAnswer: "#c084fc",
  completed: "#6b7280",
};

export function statusRequiresAttention(status: SessionStatus): boolean {
  return status === "waitingForApproval" || status === "waitingForAnswer";
}

export function formatDuration(startedAt: string): string {
  const elapsed = Date.now() - new Date(startedAt).getTime();
  const seconds = Math.floor(elapsed / 1000);
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m`;
}
