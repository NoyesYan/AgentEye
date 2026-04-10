import { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { motion, AnimatePresence } from "framer-motion";
import { useStore } from "../../store/useStore";
import { CompactPill } from "./CompactPill";
import { SessionRow } from "./SessionRow";
import { ApprovalCard } from "../approval/ApprovalCard";
import { SettingsPanel } from "../settings/SettingsPanel";
import { OnboardingScreen } from "../onboarding/OnboardingScreen";

const COMPACT_W = 340;
const COMPACT_H = 56;
const EXPANDED_W = 420;
const MAX_EXPANDED_H = 520;

export function NotchPanel() {
  const { sessions, expanded, setExpanded, toggleExpanded, firstRun, completeOnboarding } = useStore();
  const panelRef = useRef<HTMLDivElement>(null);
  const autoCollapseRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const [showSettings, setShowSettings] = useState(false);

  const liveSessions = sessions.filter((s) => s.status !== "completed");
  const approvalSession = sessions.find(
    (s) => s.status === "waitingForApproval" || s.status === "waitingForAnswer"
  );
  const topSession = liveSessions[0] ?? null;

  // Listen for tray "Settings" menu event
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen("open-settings", () => {
      setExpanded(true);
      setShowSettings(true);
    }).then((fn) => { unlisten = fn; });
    return () => { unlisten?.(); };
  }, [setExpanded]);

  // Auto-collapse when no live sessions for 5 seconds
  useEffect(() => {
    if (autoCollapseRef.current) clearTimeout(autoCollapseRef.current);

    if (expanded && liveSessions.length === 0 && !approvalSession) {
      autoCollapseRef.current = setTimeout(() => {
        setExpanded(false);
      }, 5000);
    }

    return () => {
      if (autoCollapseRef.current) clearTimeout(autoCollapseRef.current);
    };
  }, [expanded, liveSessions.length, approvalSession, setExpanded]);

  // Handle Escape key to collapse
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape" && expanded) {
        setExpanded(false);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [expanded, setExpanded]);

  // Save window position after drag (debounced)
  const positionSaveRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    let unlisten: (() => void) | undefined;
    listen("tauri://move", () => {
      if (positionSaveRef.current) clearTimeout(positionSaveRef.current);
      positionSaveRef.current = setTimeout(() => {
        invoke("save_window_position").catch(() => {});
      }, 500);
    }).then((fn) => { unlisten = fn; });
    return () => { unlisten?.(); };
  }, []);

  // Sync window size with Rust backend
  useEffect(() => {
    const w = expanded ? EXPANDED_W : COMPACT_W;
    const contentH = panelRef.current?.scrollHeight ?? COMPACT_H;
    const h = expanded ? Math.min(contentH + 16, MAX_EXPANDED_H) : COMPACT_H;

    invoke("resize_window", { width: w, height: h }).catch(() => {});
    invoke("set_ignore_cursor", { ignore: false }).catch(() => {});
  }, [expanded, approvalSession, liveSessions.length]);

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
        margin: "4px auto 0",
        borderRadius: expanded ? 20 : 24,
        background: "rgba(24, 24, 27, 0.95)",
        backdropFilter: "blur(20px)",
        border: "1px solid rgba(255, 255, 255, 0.1)",
        boxShadow: "0 4px 24px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(0, 0, 0, 0.3)",
        overflow: "hidden",
        cursor: "default",
      }}
    >
      {/* Compact pill — always visible */}
      <CompactPill
        sessionCount={liveSessions.length}
        hasApproval={!!approvalSession}
        expanded={expanded}
        topSession={topSession}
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
            {/* Onboarding (first run only) */}
            {firstRun ? (
              <OnboardingScreen onComplete={completeOnboarding} />
            ) : (
              <>
                {/* Approval card (if any) */}
                {approvalSession && (
                  <div className="px-3 pb-2">
                    <ApprovalCard session={approvalSession} />
                  </div>
                )}

                {/* Session list */}
                {liveSessions.length > 0 ? (
                  <div className="px-3 pb-2 flex flex-col gap-1.5 max-h-80 overflow-y-auto">
                    {liveSessions.map((session) => (
                      <SessionRow key={session.id} session={session} />
                    ))}
                  </div>
                ) : !showSettings ? (
                  <div className="px-4 pb-3 text-center text-zinc-500 text-xs">
                    No active sessions — listening for agents...
                  </div>
                ) : null}

                {/* Settings panel */}
                <AnimatePresence>
                  {showSettings && (
                    <SettingsPanel onClose={() => setShowSettings(false)} />
                  )}
                </AnimatePresence>

                {/* Footer with settings toggle */}
                {!showSettings && (
                  <div className="flex items-center justify-center px-3 pb-2">
                    <button
                      onClick={() => setShowSettings(true)}
                      className="text-zinc-600 hover:text-zinc-400 text-xs transition-colors flex items-center gap-1"
                    >
                      <span>⚙</span> Settings
                    </button>
                  </div>
                )}
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
