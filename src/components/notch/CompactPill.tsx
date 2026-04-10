import { motion, AnimatePresence } from "framer-motion";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  Loader2,
} from "lucide-react";
import type { Session } from "../../types";
import { SOURCE_LABELS, STATUS_COLORS } from "../../types";

interface CompactPillProps {
  sessionCount: number;
  hasApproval: boolean;
  expanded: boolean;
  topSession: Session | null;
  onToggle: () => void;
}

export function CompactPill({
  sessionCount,
  hasApproval,
  expanded,
  topSession,
  onToggle,
}: CompactPillProps) {
  const statusColor = hasApproval
    ? STATUS_COLORS.waitingForApproval
    : sessionCount > 0
      ? STATUS_COLORS.inProgress
      : STATUS_COLORS.idle;

  // Build the summary text for the compact pill
  const summaryText = (() => {
    if (hasApproval) return null; // handled separately
    if (!topSession) return null;
    if (sessionCount === 1) {
      const source = SOURCE_LABELS[topSession.source] ?? topSession.source;
      if (topSession.status === "inProgress" && topSession.toolName) {
        return `${source} · ${topSession.toolName}`;
      }
      if (topSession.lastAssistantMessage) {
        return `${source} · ${topSession.lastAssistantMessage.slice(0, 40)}`;
      }
      return source;
    }
    return `${sessionCount} sessions`;
  })();

  return (
    <div
      className="flex items-center justify-between px-3.5 h-12 cursor-pointer select-none"
      onClick={onToggle}
    >
      {/* Left: status indicator + label */}
      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        {/* Animated status dot */}
        <div className="relative flex items-center justify-center w-5 h-5 flex-shrink-0">
          {sessionCount > 0 && !hasApproval ? (
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
            >
              <Loader2 size={14} style={{ color: statusColor }} />
            </motion.div>
          ) : (
            <>
              <motion.div
                animate={{
                  backgroundColor: statusColor,
                  scale: hasApproval ? [1, 1.3, 1] : 1,
                }}
                transition={
                  hasApproval
                    ? { scale: { repeat: Infinity, duration: 1.2 } }
                    : { duration: 0.3 }
                }
                className="w-2.5 h-2.5 rounded-full"
              />
              {hasApproval && (
                <motion.div
                  animate={{ opacity: [0.5, 0, 0.5], scale: [1, 2.2, 1] }}
                  transition={{ repeat: Infinity, duration: 1.2 }}
                  className="absolute w-2.5 h-2.5 rounded-full"
                  style={{ backgroundColor: statusColor }}
                />
              )}
            </>
          )}
        </div>

        {/* Title + subtitle */}
        <div className="min-w-0 flex-1">
          <AnimatePresence mode="wait">
            <motion.div
              key={hasApproval ? "approval" : summaryText ?? "idle"}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
            >
              {hasApproval ? (
                <span className="flex items-center gap-1.5 text-sm font-medium text-orange-300">
                  <AlertCircle size={13} />
                  Approval needed
                </span>
              ) : sessionCount > 0 ? (
                <span className="text-zinc-200 text-sm font-medium truncate block">
                  {summaryText}
                </span>
              ) : (
                <span className="flex items-center gap-1.5 text-zinc-500 text-sm">
                  <Activity size={13} />
                  AgentEye
                </span>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>

      {/* Right: badge + expand toggle */}
      <div className="flex items-center gap-2 flex-shrink-0 ml-2">
        {sessionCount > 1 && (
          <span className="bg-zinc-700/60 text-zinc-300 text-xs px-1.5 py-0.5 rounded-full min-w-5 text-center font-medium">
            {sessionCount}
          </span>
        )}
        {sessionCount > 0 && (
          <motion.div
            animate={{ rotate: expanded ? 180 : 0 }}
            transition={{ duration: 0.2 }}
            className="text-zinc-500 hover:text-zinc-300 transition-colors"
          >
            {expanded ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
          </motion.div>
        )}
      </div>
    </div>
  );
}
