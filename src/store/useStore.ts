import { create } from "zustand";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { Session, AppConfig } from "../types";

interface AppStore {
  // State
  sessions: Session[];
  expanded: boolean;
  selectedSessionId: string | null;
  config: AppConfig | null;
  initialized: boolean;
  firstRun: boolean;

  // Actions
  toggleExpanded: () => void;
  setExpanded: (expanded: boolean) => void;
  selectSession: (id: string | null) => void;
  refreshSessions: () => Promise<void>;
  approvePermission: (sessionId: string, decision: string) => Promise<void>;
  answerQuestion: (sessionId: string, answer: unknown) => Promise<void>;
  loadConfig: () => Promise<void>;
  updateConfig: (config: AppConfig) => Promise<void>;
  completeOnboarding: () => void;
  init: () => Promise<() => void>;
}

export const useStore = create<AppStore>((set, get) => ({
  sessions: [],
  expanded: false,
  selectedSessionId: null,
  config: null,
  initialized: false,
  firstRun: false,

  toggleExpanded: () => set((s) => ({ expanded: !s.expanded })),
  setExpanded: (expanded) => set({ expanded }),
  selectSession: (id) => set({ selectedSessionId: id }),
  completeOnboarding: () => {
    set({ firstRun: false });
    localStorage.setItem("agenteye-onboarded", "1");
  },

  refreshSessions: async () => {
    try {
      const sessions = await invoke<Session[]>("get_sessions");
      set({ sessions });
    } catch {
      // Silently ignore — polling will retry
    }
  },

  approvePermission: async (sessionId, decision) => {
    try {
      await invoke("approve_permission", { sessionId, decision });
      await get().refreshSessions();
    } catch (e) {
      if (import.meta.env.DEV) console.error("Failed to approve:", e);
    }
  },

  answerQuestion: async (sessionId, answer) => {
    try {
      await invoke("answer_question", { sessionId, answer });
      await get().refreshSessions();
    } catch (e) {
      if (import.meta.env.DEV) console.error("Failed to answer:", e);
    }
  },

  loadConfig: async () => {
    try {
      const config = await invoke<AppConfig>("get_config");
      set({ config });
    } catch (e) {
      if (import.meta.env.DEV) console.error("Failed to load config:", e);
    }
  },

  updateConfig: async (config) => {
    try {
      await invoke("update_config", { newConfig: config });
      set({ config });
    } catch (e) {
      if (import.meta.env.DEV) console.error("Failed to update config:", e);
    }
  },

  init: async () => {
    if (get().initialized) return () => {};

    // Load initial data
    await get().loadConfig();
    await get().refreshSessions();

    // Check if this is first run
    const onboarded = localStorage.getItem("agenteye-onboarded");
    if (!onboarded) {
      set({ firstRun: true, expanded: true });
    }

    // Listen for real-time session updates from Rust backend
    const unlisten1 = await listen<Session[]>("sessions-updated", (event) => {
      set({ sessions: event.payload });

      // Auto-expand when there's an approval request
      const hasApproval = event.payload.some(
        (s) => s.status === "waitingForApproval" || s.status === "waitingForAnswer"
      );
      if (hasApproval && !get().expanded) {
        set({ expanded: true });
      }
    });

    // Listen for permission requests (trigger sound via backend)
    const unlisten2 = await listen<string>("permission-requested", () => {
      invoke("play_sound", { name: "permission_request" }).catch(() => {});
    });

    // Listen for global shortcut events from Rust
    const unlisten3 = await listen("shortcut-approve-all", () => {
      invoke("approve_all").catch(() => {});
    });
    const unlisten4 = await listen("shortcut-deny-all", () => {
      invoke("deny_all").catch(() => {});
    });

    // Polling fallback — refresh every 2 seconds
    const pollInterval = setInterval(() => {
      get().refreshSessions();
    }, 2000);

    set({ initialized: true });

    return () => {
      unlisten1();
      unlisten2();
      unlisten3();
      unlisten4();
      clearInterval(pollInterval);
    };
  },
}));
