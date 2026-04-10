import { motion, AnimatePresence } from "framer-motion";
import type { AgentPayload, AgentState } from "../types";

const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', system-ui, sans-serif";

// Visual dimensions per state (CSS only — no window resize)
const STATE_CONFIGS: Record<AgentState, { width: number; height: number }> = {
  idling:    { width: 126, height: 37 },
  thinking:  { width: 260, height: 44 },
  executing: { width: 300, height: 48 },
  action:    { width: 360, height: 170 },
  success:   { width: 260, height: 44 },
  error:     { width: 300, height: 48 },
};

// Ambient glow per state (Dynamic Island ambient light)
const STATE_GLOW: Record<AgentState, string> = {
  idling:    "0 0 0 0 transparent",
  thinking:  "0 0 20px 4px rgba(147,130,255,0.25)",
  executing: "0 0 18px 4px rgba(96,165,250,0.2)",
  action:    "0 0 24px 6px rgba(255,255,255,0.08)",
  success:   "0 0 20px 4px rgba(34,197,94,0.3)",
  error:     "0 0 20px 4px rgba(239,68,68,0.3)",
};

// Apple Dynamic Island spring
const springTransition = {
  type: "spring" as const,
  stiffness: 110,
  damping: 12,
};

// Content crossfade (slightly delayed so shape morphs first)
const contentTransition = {
  duration: 0.22,
  delay: 0.06,
};

interface DynamicIslandProps {
  payload: AgentPayload;
  onAction?: (choice: string) => void;
}

export default function DynamicIsland({ payload, onAction }: DynamicIslandProps) {
  const { state } = payload;
  const config = STATE_CONFIGS[state];
  const isExpanded = state === "action";
  const borderRadius = isExpanded ? 28 : config.height / 2;

  return (
    <motion.div
      animate={{
        width: config.width,
        height: config.height,
        borderRadius,
        boxShadow: STATE_GLOW[state],
        ...(state === "error" ? { x: [0, -5, 5, -4, 4, -2, 2, 0] } : { x: 0 }),
      }}
      transition={
        state === "error"
          ? {
              ...springTransition,
              x: { duration: 0.5, ease: "easeInOut" as const },
              boxShadow: { duration: 0.4 },
            }
          : {
              ...springTransition,
              boxShadow: { duration: 0.4 },
            }
      }
      style={{
        background: "#000",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        cursor: "default",
        userSelect: "none",
        transformOrigin: "50% 0%",
        willChange: "width, height, border-radius",
      }}
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={state}
          initial={{ opacity: 0, filter: "blur(6px)" }}
          animate={{ opacity: 1, filter: "blur(0px)" }}
          exit={{ opacity: 0, filter: "blur(6px)" }}
          transition={contentTransition}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 10,
            padding: "0 16px",
            width: "100%",
            height: "100%",
          }}
        >
          {state === "idling" && <IdleContent />}
          {state === "thinking" && <ThinkingContent message={payload.message} />}
          {state === "executing" && (
            <ExecutingContent message={payload.message} progress={payload.progress} />
          )}
          {state === "success" && <SuccessContent message={payload.message} />}
          {state === "error" && <ErrorContent message={payload.message} />}
          {state === "action" && (
            <ActionContent
              message={payload.message}
              options={payload.actionOptions}
              onAction={onAction}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
}

/* ─── Idle: solid black pill with subtle inner pulse ─── */

function IdleContent() {
  return (
    <motion.div
      animate={{ opacity: [0.25, 0.55, 0.25] }}
      transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
      style={{
        width: 40,
        height: 4,
        borderRadius: 2,
        background: "rgba(255,255,255,0.35)",
      }}
    />
  );
}

/* ─── Thinking: spinner + message ─── */

function ThinkingContent({ message }: { message: string }) {
  return (
    <>
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: 1.2, repeat: Infinity, ease: "linear" }}
        style={{
          width: 16,
          height: 16,
          borderRadius: "50%",
          border: "2px solid rgba(147,130,255,0.2)",
          borderTopColor: "#9382FF",
          flexShrink: 0,
        }}
      />
      <span
        style={{
          color: "rgba(255,255,255,0.9)",
          fontSize: 13,
          fontFamily: FONT,
          fontWeight: 500,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
          letterSpacing: "-0.01em",
        }}
      >
        {message}
      </span>
    </>
  );
}

/* ─── Executing: message + progress bar ─── */

function ExecutingContent({ message, progress }: { message: string; progress?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", gap: 6, padding: "8px 0" }}>
      <span
        style={{
          color: "rgba(255,255,255,0.9)",
          fontSize: 12,
          fontFamily: FONT,
          fontWeight: 500,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
          letterSpacing: "-0.01em",
        }}
      >
        {message}
      </span>
      <div style={{ width: "100%", height: 3, borderRadius: 2, background: "rgba(255,255,255,0.08)" }}>
        <motion.div
          animate={{ width: progress != null ? `${progress}%` : "60%" }}
          transition={
            progress != null
              ? { duration: 0.4, ease: "easeOut" as const }
              : {
                  duration: 1.8,
                  repeat: Infinity,
                  repeatType: "reverse" as const,
                  ease: "easeInOut" as const,
                }
          }
          style={{
            height: "100%",
            borderRadius: 2,
            background: "linear-gradient(90deg, #60a5fa, #a78bfa)",
          }}
        />
      </div>
    </div>
  );
}

/* ─── Success: checkmark badge + message ─── */

function SuccessContent({ message }: { message: string }) {
  return (
    <>
      <motion.div
        initial={{ scale: 0, rotate: -90 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: "spring", stiffness: 300, damping: 15, delay: 0.1 }}
        style={{
          width: 20,
          height: 20,
          borderRadius: "50%",
          background: "#22c55e",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <span style={{ color: "#fff", fontSize: 12, fontWeight: 700, lineHeight: 1 }}>✓</span>
      </motion.div>
      <span
        style={{
          color: "rgba(255,255,255,0.95)",
          fontSize: 13,
          fontFamily: FONT,
          fontWeight: 600,
          letterSpacing: "-0.01em",
        }}
      >
        {message}
      </span>
    </>
  );
}

/* ─── Error: badge + message ─── */

function ErrorContent({ message }: { message: string }) {
  return (
    <>
      <motion.div
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 400, damping: 12 }}
        style={{
          width: 20,
          height: 20,
          borderRadius: "50%",
          background: "#ef4444",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          flexShrink: 0,
        }}
      >
        <span style={{ color: "#fff", fontSize: 12, fontWeight: 700, lineHeight: 1 }}>✕</span>
      </motion.div>
      <span
        style={{
          color: "rgba(255,255,255,0.9)",
          fontSize: 13,
          fontFamily: FONT,
          fontWeight: 500,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
          letterSpacing: "-0.01em",
        }}
      >
        {message}
      </span>
    </>
  );
}

/* ─── Action: message + staggered option buttons ─── */

function ActionContent({
  message,
  options,
  onAction,
}: {
  message: string;
  options?: string[];
  onAction?: (choice: string) => void;
}) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14, padding: "18px 4px", width: "100%" }}>
      <span
        style={{
          color: "rgba(255,255,255,0.92)",
          fontSize: 14,
          fontFamily: FONT,
          fontWeight: 500,
          lineHeight: 1.4,
          letterSpacing: "-0.01em",
        }}
      >
        {message}
      </span>
      {options && options.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {options.map((opt, i) => (
            <motion.button
              key={opt}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 + i * 0.06, duration: 0.25 }}
              whileHover={{ scale: 1.04, backgroundColor: "rgba(255,255,255,0.18)" }}
              whileTap={{ scale: 0.96 }}
              onClick={() => onAction?.(opt)}
              style={{
                padding: "8px 18px",
                borderRadius: 12,
                border: "1px solid rgba(255,255,255,0.15)",
                background: "rgba(255,255,255,0.08)",
                color: "#fff",
                fontSize: 13,
                fontFamily: FONT,
                fontWeight: 500,
                cursor: "pointer",
                letterSpacing: "-0.01em",
                outline: "none",
              }}
            >
              {opt}
            </motion.button>
          ))}
        </div>
      )}
    </div>
  );
}
