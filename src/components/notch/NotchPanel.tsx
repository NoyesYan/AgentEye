import { useEffect, useRef } from "react";
import { invoke } from "@tauri-apps/api/core";
import { motion, AnimatePresence } from "framer-motion";
import { useStore } from "../../store/useStore";
import { CompactPill } from "./CompactPill";
import { SessionRow } from "./SessionRow";
import { ApprovalCard } from "../approval/ApprovalCard";

const COMPACT_W = 320;
const COMPACT_H = 48;
const EXPANDED_W = 420;
const MAX_EXPANDED_H = 520;

export function NotchPanel() {
  const { sessions, expanded, toggleExpanded } = useStore();
  const panelRef = useRef<HTMLDivElement>(null);

  const liveSessions = sessions.filter((s) => s.status !== "completed");
  const approvalSession = sessions.find(
    (s) => s.status === "waitingForApproval" || s.status === "waitingForAnswer"
  );

  // Sync window size + cursor passthrough with Rust backend
  useEffect(() => {
    const isInteractive = expanded || !!approvalSession;
    const w = expanded ? EXPANDED_W : COMPACT_W;
    // Measure actual content height when expanded
    const contentH = panelRef.current?.scrollHeight ?? COMPACT_H;
    const h = expanded ? Math.min(contentH + 16, MAX_EXPANDED_H) : COMPACT_H;

    invoke("resize_window", { width: w, height: h }).catch(() => {});
    invoke("set_ignore_cursor", { ignore: !isInteractive }).catch(() => {});
  }, [expanded, approvalSession, sessions.length]);

  return (
    <motion.div
      ref={panelRef}
      className="notch-panel"
      data-tauri-drag-region
      layout
      initial={false}
      animate={{
        width: expanded ? EXPANDED_W : COMPACT_W,
      }}
      transition={{ type: "spring", stiffness: 400, damping: 30 }}
      style={{
        margin: "0 auto",
        borderRadius: expanded ? 20 : 24,
        background: "rgba(24, 24, 27, 0.92)",
        backdropFilter: "blur(20px)",
        border: "1px solid rgba(255, 255, 255, 0.08)",
        overflow: "hidden",
        cursor: "default",
      }}
    >
      {/* Compact pill — always visible */}
      <CompactPill
        sessionCount={liveSessions.length}
        hasApproval={!!approvalSession}
        expanded={expanded}
        onToggle={toggleExpanded}
      />

      {/* Expanded content */}
      <AnimatePresence>
        {expanded && (
          <motion.div
            key="expanded-content"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ type: "spring", stiffness: 300, damping: 25 }}
            style={{ overflow: "hidden" }}
          >
            {/* Approval card (if any) */}
            {approvalSession && (
              <div className="px-3 pb-2">
                <ApprovalCard session={approvalSession} />
              </div>
            )}

            {/* Session list */}
            {liveSessions.length > 0 ? (
              <div className="px-3 pb-3 flex flex-col gap-1.5 max-h-80 overflow-y-auto">
                {liveSessions.map((session) => (
                  <SessionRow key={session.id} session={session} />
                ))}
              </div>
            ) : (
              <div className="px-4 pb-4 text-center text-zinc-500 text-xs">
                No active sessions
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
