import { useEffect, useState, useCallback } from "react";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import DynamicIsland from "./components/DynamicIsland";
import type { AgentPayload, AgentState } from "./types";

// Map states to whether mouse should pass through
const PASSTHROUGH_STATES: Record<AgentState, boolean> = {
  idling: true,
  thinking: true,
  executing: true,
  action: false,
  success: true,
  error: false,
};

// Size lookup — must match DynamicIsland's STATE_SIZES + padding
const STATE_WINDOW_SIZES: Record<AgentState, { width: number; height: number }> = {
  idling:    { width: 140,  height: 20 },
  thinking:  { width: 280,  height: 52 },
  executing: { width: 340,  height: 56 },
  action:    { width: 380,  height: 180 },
  success:   { width: 280,  height: 52 },
  error:     { width: 320,  height: 56 },
};

const DEFAULT_PAYLOAD: AgentPayload = {
  state: "idling",
  message: "",
};

function App() {
  const [payload, setPayload] = useState<AgentPayload>(DEFAULT_PAYLOAD);

  const syncWindow = useCallback(async (state: AgentState) => {
    const size = STATE_WINDOW_SIZES[state];
    const ignore = PASSTHROUGH_STATES[state];
    try {
      await invoke("resize_window", { width: size.width, height: size.height });
      await invoke("set_ignore_cursor", { ignore });
    } catch (e) {
      console.error("Window sync error:", e);
    }
  }, []);

  useEffect(() => {
    let autoResetTimer: ReturnType<typeof setTimeout> | null = null;

    const unlisten = listen<AgentPayload>("agent-state", (event) => {
      const incoming = event.payload;
      setPayload(incoming);
      syncWindow(incoming.state);

      // Auto-reset success to idling after 3 seconds
      if (autoResetTimer) clearTimeout(autoResetTimer);
      if (incoming.state === "success") {
        autoResetTimer = setTimeout(() => {
          setPayload(DEFAULT_PAYLOAD);
          syncWindow("idling");
        }, 3000);
      }
    });

    return () => {
      unlisten.then((fn) => fn());
      if (autoResetTimer) clearTimeout(autoResetTimer);
    };
  }, [syncWindow]);

  return <DynamicIsland payload={payload} />;
}

export default App;
