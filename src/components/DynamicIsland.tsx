import { motion, AnimatePresence } from "framer-motion";
import type { AgentPayload, AgentState } from "../types";

// Dimensions for each state
const STATE_SIZES: Record<AgentState, { width: number; height: number; borderRadius: number }> = {
  idling:    { width: 120, height: 8,   borderRadius: 4 },
  thinking:  { width: 260, height: 40,  borderRadius: 20 },
  executing: { width: 320, height: 44,  borderRadius: 22 },
  action:    { width: 360, height: 160, borderRadius: 20 },
  success:   { width: 260, height: 40,  borderRadius: 20 },
  error:     { width: 300, height: 44,  borderRadius: 22 },
};

const STATE_COLORS: Record<AgentState, string> = {
  idling:    "rgba(255,255,255,0.15)",
  thinking:  "rgba(30,30,30,0.88)",
  executing: "rgba(30,30,30,0.88)",
  action:    "rgba(30,30,30,0.94)",
  success:   "rgba(22,163,74,0.92)",
  error:     "rgba(220,38,38,0.92)",
};

const springTransition = {
  type: "spring" as const,
  stiffness: 340,
  damping: 28,
  mass: 0.8,
};

const breatheAnimation = {
  boxShadow: [
    "0 0 8px 2px rgba(147,130,255,0.3)",
    "0 0 20px 6px rgba(147,130,255,0.55)",
    "0 0 8px 2px rgba(147,130,255,0.3)",
  ],
  transition: { duration: 2.2, repeat: Infinity, ease: "easeInOut" as const },
};

interface DynamicIslandProps {
  payload: AgentPayload;
}

export default function DynamicIsland({ payload }: DynamicIslandProps) {
  const { state } = payload;
  const size = STATE_SIZES[state];
  const bg = STATE_COLORS[state];

  return (
    <motion.div
      layout
      animate={
        state === "error"
          ? {
              width: size.width,
              height: size.height,
              borderRadius: size.borderRadius,
              backgroundColor: bg,
              x: [0, -4, 4, -3, 3, -1, 1, 0],
            }
          : {
              width: size.width,
              height: size.height,
              borderRadius: size.borderRadius,
              backgroundColor: bg,
            }
      }
      transition={
        state === "error"
          ? { ...springTransition, x: { duration: 0.5, ease: "easeInOut" as const } }
          : springTransition
      }
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        overflow: "hidden",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        border: "1px solid rgba(255,255,255,0.08)",
        cursor: "default",
        userSelect: "none",
        marginTop: 4,
      }}
    >
      {/* Breathing glow overlay for thinking */}
      {state === "thinking" && (
        <motion.div
          animate={breatheAnimation}
          style={{
            position: "absolute",
            inset: 0,
            borderRadius: size.borderRadius,
            pointerEvents: "none",
          }}
        />
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={state}
          initial={{ opacity: 0, scale: 0.85 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.85 }}
          transition={{ duration: 0.2 }}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 8,
            padding: "0 16px",
            width: "100%",
            height: "100%",
            position: "relative",
          }}
        >
          {state === "idling" && <IdleContent />}
          {state === "thinking" && <ThinkingContent message={payload.message} />}
          {state === "executing" && <ExecutingContent message={payload.message} progress={payload.progress} />}
          {state === "success" && <SuccessContent message={payload.message} />}
          {state === "error" && <ErrorContent message={payload.message} />}
          {state === "action" && <ActionContent message={payload.message} options={payload.actionOptions} />}
        </motion.div>
      </AnimatePresence>
    </motion.div>
  );
}

/* ─── State content sub-components ─── */

function IdleContent() {
  return (
    <motion.div
      animate={{ opacity: [0.3, 0.7, 0.3] }}
      transition={{ duration: 2.5, repeat: Infinity, ease: "easeInOut" }}
      style={{
        width: 80,
        height: 3,
        borderRadius: 2,
        background: "rgba(255,255,255,0.5)",
      }}
    />
  );
}

function ThinkingContent({ message }: { message: string }) {
  return (
    <>
      <motion.div
        animate={{ rotate: 360 }}
        transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
        style={{
          width: 16,
          height: 16,
          borderRadius: "50%",
          border: "2px solid rgba(147,130,255,0.3)",
          borderTopColor: "#9382FF",
          flexShrink: 0,
        }}
      />
      <span style={{ color: "#e0e0e0", fontSize: 13, fontFamily: "system-ui, sans-serif", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {message}
      </span>
    </>
  );
}

function ExecutingContent({ message, progress }: { message: string; progress?: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", width: "100%", gap: 4, padding: "6px 0" }}>
      <span style={{ color: "#e0e0e0", fontSize: 12, fontFamily: "system-ui, sans-serif", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {message}
      </span>
      <div style={{ width: "100%", height: 4, borderRadius: 2, background: "rgba(255,255,255,0.12)" }}>
        <motion.div
          animate={{ width: progress != null ? `${progress}%` : "60%" }}
          transition={progress != null ? { duration: 0.4 } : { duration: 1.5, repeat: Infinity, repeatType: "reverse", ease: "easeInOut" }}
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

function SuccessContent({ message }: { message: string }) {
  return (
    <>
      <motion.span
        initial={{ scale: 0 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 500, damping: 15 }}
        style={{ fontSize: 18 }}
      >
        ✓
      </motion.span>
      <span style={{ color: "#fff", fontSize: 13, fontFamily: "system-ui, sans-serif", fontWeight: 500 }}>
        {message}
      </span>
    </>
  );
}

function ErrorContent({ message }: { message: string }) {
  return (
    <>
      <span style={{ fontSize: 16 }}>✕</span>
      <span style={{ color: "#fecaca", fontSize: 13, fontFamily: "system-ui, sans-serif", whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
        {message}
      </span>
    </>
  );
}

function ActionContent({ message, options }: { message: string; options?: string[] }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, padding: "16px 4px", width: "100%" }}>
      <span style={{ color: "#e0e0e0", fontSize: 13, fontFamily: "system-ui, sans-serif", lineHeight: 1.4 }}>
        {message}
      </span>
      {options && options.length > 0 && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {options.map((opt) => (
            <motion.button
              key={opt}
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              style={{
                padding: "6px 16px",
                borderRadius: 8,
                border: "1px solid rgba(255,255,255,0.2)",
                background: "rgba(255,255,255,0.1)",
                color: "#fff",
                fontSize: 13,
                fontFamily: "system-ui, sans-serif",
                cursor: "pointer",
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
