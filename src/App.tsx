import { useEffect, useState, useCallback } from "react";
import { listen } from "@tauri-apps/api/event";
import { invoke } from "@tauri-apps/api/core";
import DynamicIsland from "./components/DynamicIsland";
import type { AgentPayload, AgentState } from "./types";

// States where mouse should pass through the window
const PASSTHROUGH_STATES: Record<AgentState, boolean> = {
  idling: true,
  thinking: true,
  executing: true,
  action: false,
  success: true,
  error: false,
};

const DEFAULT_PAYLOAD: AgentPayload = {
  state: "idling",
  message: "",
};

function App() {
  const [payload, setPayload] = useState<AgentPayload>(DEFAULT_PAYLOAD);

  const syncPassthrough = useCallback(async (state: AgentState) => {
    try {
      await invoke("set_ignore_cursor", { ignore: PASSTHROUGH_STATES[state] });
    } catch (e) {
      console.error("Passthrough sync error:", e);
    }
  }, []);

  const handleAction = useCallback(async (choice: string) => {
    try {
      await invoke("send_ws_response", {
        message: JSON.stringify({ type: "action_response", choice }),
      });
    } catch (e) {
      console.error("Action response error:", e);
    }
  }, []);

  useEffect(() => {
    let autoResetTimer: ReturnType<typeof setTimeout> | null = null;

    const unlisten = listen<AgentPayload>("agent-state", (event) => {
      const incoming = event.payload;
      setPayload(incoming);
      syncPassthrough(incoming.state);

      if (autoResetTimer) clearTimeout(autoResetTimer);
      if (incoming.state === "success") {
        autoResetTimer = setTimeout(() => {
          setPayload(DEFAULT_PAYLOAD);
          syncPassthrough("idling");
        }, 3000);
      }
    });

    return () => {
      unlisten.then((fn) => fn());
      if (autoResetTimer) clearTimeout(autoResetTimer);
    };
  }, [syncPassthrough]);

  return <DynamicIsland payload={payload} onAction={handleAction} />;
}

export default App;
