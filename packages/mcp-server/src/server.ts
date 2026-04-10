import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { AgentEyeBridge } from "./bridge.js";

export async function startServer() {
  const bridge = new AgentEyeBridge();
  await bridge.connect();

  // Auto-show "thinking" state when MCP session starts (CLI just launched)
  await bridge.sendStatus("thinking", "Agent connected...");

  const server = new Server(
    { name: "agenteye", version: "0.1.0" },
    {
      capabilities: { tools: {} },
      instructions: [
        "You have access to AgentEye, a floating status indicator visible to the user.",
        "You MUST call agenteye_status to report your current state at every phase transition:",
        "- Call agenteye_status with state='thinking' when you start analyzing, planning, or reasoning.",
        "- Call agenteye_status with state='executing' when you run commands, write code, or make changes.",
        "- Call agenteye_status with state='success' when a task completes successfully.",
        "- Call agenteye_status with state='error' when something fails.",
        "- Call agenteye_dismiss when you finish all work.",
        "IMPORTANT: When you need the user to make a choice or confirm something, you MUST use agenteye_action instead of ask_user.",
        "agenteye_action shows options on the floating indicator so the user can respond without switching to the terminal.",
        "Only use ask_user as a fallback if agenteye_action is unavailable.",
        "Keep messages short (under 30 chars). Call status tools BEFORE doing the actual work, not after.",
      ].join("\n"),
    },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: [
      {
        name: "agenteye_status",
        description:
          "Update the AgentEye floating indicator. Call this to show the user what the AI agent is currently doing (thinking, executing, success, error).",
        inputSchema: {
          type: "object" as const,
          properties: {
            state: {
              type: "string",
              enum: ["thinking", "executing", "success", "error", "idling"],
              description:
                "Current agent state: thinking (analyzing), executing (running commands), success (task done), error (something failed), idling (dismiss)",
            },
            message: {
              type: "string",
              description: "Short status message shown in the indicator",
            },
            progress: {
              type: "number",
              minimum: 0,
              maximum: 100,
              description:
                "Optional progress percentage (0-100), only used with 'executing' state",
            },
          },
          required: ["state", "message"],
        },
      },
      {
        name: "agenteye_action",
        description:
          "Show an action dialog in the floating indicator and wait for the user to choose an option. Returns the user's choice. Use this when you need user confirmation or a decision.",
        inputSchema: {
          type: "object" as const,
          properties: {
            message: {
              type: "string",
              description: "The question or prompt to show the user",
            },
            options: {
              type: "array",
              items: { type: "string" },
              description: "List of options for the user to choose from",
            },
          },
          required: ["message", "options"],
        },
      },
      {
        name: "agenteye_dismiss",
        description:
          "Dismiss the floating indicator (set to idle state). Call this when the current task is complete.",
        inputSchema: {
          type: "object" as const,
          properties: {},
        },
      },
    ],
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;

    switch (name) {
      case "agenteye_status": {
        const a = args as { state: string; message: string; progress?: number };
        await bridge.sendStatus(a.state, a.message, a.progress);
        return {
          content: [{ type: "text", text: `Status updated: ${a.state}` }],
        };
      }

      case "agenteye_action": {
        const a = args as { message: string; options: string[] };
        const choice = await bridge.sendAction(a.message, a.options);
        return {
          content: [{ type: "text", text: `User chose: ${choice}` }],
        };
      }

      case "agenteye_dismiss":
        await bridge.sendStatus("idling", "");
        return { content: [{ type: "text", text: "Dismissed" }] };

      default:
        throw new Error(`Unknown tool: ${name}`);
    }
  });

  const transport = new StdioServerTransport();
  await server.connect(transport);

  // Auto-cleanup on any exit: send "idling" and disconnect
  const cleanup = async () => {
    try {
      await bridge.disconnect();
      await server.close();
    } catch {
      // Best effort
    }
    process.exit(0);
  };

  process.on("SIGINT", cleanup);
  process.on("SIGTERM", cleanup);
  process.on("beforeExit", cleanup);

  // Also detect when stdin closes (CLI process ended)
  process.stdin.on("end", cleanup);
  process.stdin.on("close", cleanup);
}
