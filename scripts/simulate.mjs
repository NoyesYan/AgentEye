/**
 * AgentEye Simulation Script
 *
 * Tests the new multi-session backend via WebSocket.
 * Sends both legacy MCP payloads and new hook events.
 * Usage: node scripts/simulate.mjs
 */

import WebSocket from "ws";

const WS_URL = "ws://127.0.0.1:14141";

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  console.log(`Connecting to ${WS_URL}...`);

  const ws = new WebSocket(WS_URL);

  ws.on("message", (data) => {
    try {
      const msg = JSON.parse(data.toString());
      console.log(`← Response:`, msg);
    } catch {
      console.log(`← Raw:`, data.toString());
    }
  });

  await new Promise((resolve, reject) => {
    ws.on("open", resolve);
    ws.on("error", reject);
  });

  console.log("Connected!\n");

  // ─── Test 1: Legacy MCP payloads (backward compat) ───
  console.log("=== Legacy MCP Payloads ===\n");

  const legacySequence = [
    { state: "thinking", message: "Analyzing code...", delay: 2000 },
    { state: "executing", message: "Running build...", progress: 50, delay: 2000 },
    { state: "success", message: "Build succeeded!", delay: 3000 },
  ];

  for (const step of legacySequence) {
    const { delay, ...payload } = step;
    console.log(`→ [MCP] ${payload.state}: ${payload.message}`);
    ws.send(JSON.stringify(payload));
    await sleep(delay);
  }

  // ─── Test 2: Hook events (new multi-session) ───
  console.log("\n=== Hook Events ===\n");

  const session1 = "sim-session-001";
  const session2 = "sim-session-002";

  // Start two sessions
  console.log("→ Starting Claude session...");
  ws.send(JSON.stringify({
    session_id: session1,
    hook_event_name: "SessionStart",
    cwd: "D:/projects/my-app",
    _source: "claude",
    _ppid: 12345,
  }));
  await sleep(1000);

  console.log("→ Starting Codex session...");
  ws.send(JSON.stringify({
    session_id: session2,
    hook_event_name: "SessionStart",
    cwd: "D:/projects/backend",
    _source: "codex",
    _ppid: 67890,
  }));
  await sleep(1500);

  // Session 1: tool use
  console.log("→ Claude: PreToolUse (bash)");
  ws.send(JSON.stringify({
    session_id: session1,
    hook_event_name: "PreToolUse",
    tool_name: "bash",
    tool_input: { command: "npm test" },
    _source: "claude",
  }));
  await sleep(2000);

  console.log("→ Claude: PostToolUse");
  ws.send(JSON.stringify({
    session_id: session1,
    hook_event_name: "PostToolUse",
    tool_name: "bash",
    last_assistant_message: "Tests passed! 42/42 specs green.",
    _source: "claude",
  }));
  await sleep(1500);

  // Session 2: tool use
  console.log("→ Codex: PreToolUse (write_file)");
  ws.send(JSON.stringify({
    session_id: session2,
    hook_event_name: "PreToolUse",
    tool_name: "write_file",
    tool_input: { path: "src/api/routes.ts", content: "..." },
    _source: "codex",
  }));
  await sleep(2000);

  // Session 1: idle
  console.log("→ Claude: Stop (idle)");
  ws.send(JSON.stringify({
    session_id: session1,
    hook_event_name: "Stop",
    _source: "claude",
  }));
  await sleep(2000);

  // End sessions
  console.log("→ Ending sessions...");
  ws.send(JSON.stringify({
    session_id: session1,
    hook_event_name: "SessionEnd",
    _source: "claude",
  }));
  ws.send(JSON.stringify({
    session_id: session2,
    hook_event_name: "SessionEnd",
    _source: "codex",
  }));
  await sleep(1000);

  console.log("\nSimulation complete.");
  ws.close();
}

main().catch((err) => {
  console.error("Failed to connect:", err.message);
  process.exit(1);
});
