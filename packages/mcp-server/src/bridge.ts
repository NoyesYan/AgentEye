import WebSocket from "ws";
import { randomUUID } from "crypto";
import { launchAgentEye } from "./launcher.js";

const WS_URL = "ws://127.0.0.1:14141";
const ACTION_TIMEOUT_MS = 60_000;
const CONNECT_RETRY_DELAY_MS = 2000;
const MAX_RETRIES = 3;

export class AgentEyeBridge {
  private ws: WebSocket | null = null;
  private actionResolve: ((choice: string) => void) | null = null;
  private sessionId: string = randomUUID();

  async connect(): Promise<void> {
    // Try connecting to an already-running instance
    try {
      await this.tryConnect();
      return;
    } catch {
      // Not running — launch AgentEye and retry
    }

    await launchAgentEye();

    for (let i = 0; i < MAX_RETRIES; i++) {
      await sleep(CONNECT_RETRY_DELAY_MS);
      try {
        await this.tryConnect();
        return;
      } catch {
        // Retry
      }
    }

    throw new Error(
      "Failed to connect to AgentEye after launching. Is the executable available?",
    );
  }

  private tryConnect(): Promise<void> {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(WS_URL);
      const timeout = setTimeout(() => {
        ws.terminate();
        reject(new Error("Connection timeout"));
      }, 5000);

      ws.on("open", () => {
        clearTimeout(timeout);
        this.ws = ws;
        resolve();
      });

      ws.on("error", (err) => {
        clearTimeout(timeout);
        reject(err);
      });

      ws.on("message", (data) => {
        try {
          const msg = JSON.parse(data.toString());
          if (msg.type === "action_response" && this.actionResolve) {
            this.actionResolve(msg.choice);
            this.actionResolve = null;
          }
        } catch {
          // Ignore non-JSON messages
        }
      });

      ws.on("close", () => {
        this.ws = null;
      });
    });
  }

  async sendStatus(
    state: string,
    message: string,
    progress?: number,
  ): Promise<void> {
    await this.ensureConnected();
    // Send as hook event format for multi-session support
    const hookEvent = stateToHookEvent(state, message, progress);
    this.ws!.send(
      JSON.stringify({
        session_id: this.sessionId,
        _source: "copilot",
        ...hookEvent,
      }),
    );
  }

  async sendAction(message: string, options: string[]): Promise<string> {
    await this.ensureConnected();
    // Fall back to legacy format for action (server handles both)
    this.ws!.send(
      JSON.stringify({
        state: "action",
        message,
        actionOptions: options,
        session_id: this.sessionId,
      }),
    );

    return new Promise((resolve) => {
      this.actionResolve = resolve;

      setTimeout(() => {
        if (this.actionResolve) {
          this.actionResolve("timeout");
          this.actionResolve = null;
        }
      }, ACTION_TIMEOUT_MS);
    });
  }

  async disconnect(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(
          JSON.stringify({
            session_id: this.sessionId,
            hook_event_name: "Stop",
            _source: "copilot",
          }),
        );
      } catch {
        // Best effort
      }
      this.ws.close();
    }
    this.ws = null;
  }

  private async ensureConnected(): Promise<void> {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) return;

    // Auto-reconnect if connection was lost (e.g., AgentEye restarted)
    try {
      await this.connect();
    } catch {
      throw new Error("Not connected to AgentEye");
    }
  }
}

function stateToHookEvent(
  state: string,
  message: string,
  progress?: number,
): Record<string, unknown> {
  switch (state) {
    case "thinking":
      return {
        hook_event_name: "SessionStart",
        last_assistant_message: message,
      };
    case "executing":
      return {
        hook_event_name: "PreToolUse",
        tool_name: "execute",
        last_assistant_message: message,
        ...(progress != null ? { progress } : {}),
      };
    case "success":
      return {
        hook_event_name: "PostToolUse",
        last_assistant_message: message,
      };
    case "error":
      return {
        hook_event_name: "PostToolUse",
        last_assistant_message: `Error: ${message}`,
      };
    case "idling":
      return { hook_event_name: "Stop" };
    default:
      return {
        hook_event_name: "SessionStart",
        last_assistant_message: message,
      };
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}
