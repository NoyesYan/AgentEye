import { invoke } from "@tauri-apps/api/core";
import { motion } from "framer-motion";
import {
  Wrench,
  Clock,
  ExternalLink,
} from "lucide-react";
import type { Session } from "../../types";
import {
  SOURCE_LABELS,
  STATUS_COLORS,
  formatDuration,
  statusRequiresAttention,
} from "../../types";

interface SessionRowProps {
  session: Session;
}

const SOURCE_ICONS: Record<string, string> = {
  claude: "🟠",
  codex: "🔵",
  gemini: "🟣",
  copilot: "⚫",
  cursor: "🟢",
  mcp: "🔷",
};

export function SessionRow({ session }: SessionRowProps) {
  const statusColor = STATUS_COLORS[session.status] ?? "#6b7280";
  const sourceLabel = SOURCE_LABELS[session.source] ?? session.source;
  const sourceIcon = SOURCE_ICONS[session.source] ?? "🤖";
  const needsAttention = statusRequiresAttention(session.status);

  const handleFocusTerminal = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (session.terminalPid) {
      invoke("focus_terminal", { pid: session.terminalPid }).catch(() => {});
    }
  };

  const projectName = session.cwd
    ? session.cwd.split(/[/\\]/).pop() ?? session.cwd
    : null;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      className="group flex items-center gap-2.5 px-2.5 py-2 rounded-lg hover:bg-zinc-800/50 transition-colors cursor-default"
    >
      {/* Source icon */}
      <span className="text-base flex-shrink-0">{sourceIcon}</span>

      {/* Session info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-1.5">
          {/* Status dot */}
          <motion.div
            animate={{ backgroundColor: statusColor }}
            className="w-1.5 h-1.5 rounded-full flex-shrink-0"
          />
          <span className="text-zinc-200 text-xs font-medium truncate">
            {session.title ?? sourceLabel}
          </span>
          {projectName && (
            <span className="text-zinc-600 text-xs truncate">
              · {projectName}
            </span>
          )}
        </div>

        {/* Detail line */}
        <div className="flex items-center gap-1.5 mt-0.5">
          {session.status === "inProgress" && session.toolName && (
            <span className="flex items-center gap-1 text-zinc-500 text-xs">
              <Wrench size={10} />
              <span className="truncate max-w-28">{session.toolName}</span>
            </span>
          )}
          {session.lastUserText && !session.toolName && (
            <span className="text-zinc-600 text-xs truncate max-w-48">
              {session.lastUserText}
            </span>
          )}
          {needsAttention && (
            <span
              className="text-xs px-1 py-0 rounded"
              style={{
                backgroundColor: `${statusColor}20`,
                color: statusColor,
              }}
            >
              {session.status === "waitingForApproval" ? "Approve" : "Answer"}
            </span>
          )}
        </div>
      </div>

      {/* Right side: duration + terminal link */}
      <div className="flex items-center gap-1.5 flex-shrink-0">
        <span className="text-zinc-600 text-xs flex items-center gap-0.5">
          <Clock size={10} />
          {formatDuration(session.startedAt)}
        </span>
        {session.terminalPid && (
          <button
            onClick={handleFocusTerminal}
            className="opacity-0 group-hover:opacity-100 transition-opacity text-zinc-500 hover:text-zinc-300 p-0.5"
            title="Focus terminal"
          >
            <ExternalLink size={12} />
          </button>
        )}
      </div>
    </motion.div>
  );
}
