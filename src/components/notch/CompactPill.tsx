import { motion } from "framer-motion";
import {
  Activity,
  ChevronDown,
  ChevronUp,
  AlertCircle,
} from "lucide-react";

interface CompactPillProps {
  sessionCount: number;
  hasApproval: boolean;
  expanded: boolean;
  onToggle: () => void;
}

export function CompactPill({
  sessionCount,
  hasApproval,
  expanded,
  onToggle,
}: CompactPillProps) {
  const statusColor = hasApproval
    ? "#f97316"
    : sessionCount > 0
      ? "#3b82f6"
      : "#22c55e";

  return (
    <div
      className="flex items-center justify-between px-3 h-12 cursor-pointer select-none"
      onClick={onToggle}
    >
      {/* Left: status indicator + label */}
      <div className="flex items-center gap-2.5">
        {/* Animated dot */}
        <div className="relative flex items-center justify-center w-5 h-5">
          <motion.div
            animate={{
              backgroundColor: statusColor,
              scale: hasApproval ? [1, 1.2, 1] : 1,
            }}
            transition={
              hasApproval
                ? { scale: { repeat: Infinity, duration: 1.5 } }
                : { duration: 0.3 }
            }
            className="w-2.5 h-2.5 rounded-full"
          />
          {hasApproval && (
            <motion.div
              animate={{ opacity: [0.6, 0, 0.6], scale: [1, 2, 1] }}
              transition={{ repeat: Infinity, duration: 1.5 }}
              className="absolute w-2.5 h-2.5 rounded-full"
              style={{ backgroundColor: statusColor }}
            />
          )}
        </div>

        {/* Title */}
        <span className="text-zinc-200 text-sm font-medium truncate max-w-48">
          {hasApproval ? (
            <span className="flex items-center gap-1.5">
              <AlertCircle size={13} className="text-orange-400" />
              Approval needed
            </span>
          ) : sessionCount > 0 ? (
            `${sessionCount} active session${sessionCount > 1 ? "s" : ""}`
          ) : (
            <span className="flex items-center gap-1.5 text-zinc-500">
              <Activity size={13} />
              AgentEye
            </span>
          )}
        </span>
      </div>

      {/* Right: session count badge + expand toggle */}
      <div className="flex items-center gap-2">
        {sessionCount > 1 && (
          <span className="bg-zinc-700/60 text-zinc-300 text-xs px-1.5 py-0.5 rounded-full min-w-5 text-center">
            {sessionCount}
          </span>
        )}
        <motion.div
          animate={{ rotate: expanded ? 180 : 0 }}
          transition={{ duration: 0.2 }}
          className="text-zinc-500 hover:text-zinc-300"
        >
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </motion.div>
      </div>
    </div>
  );
}
