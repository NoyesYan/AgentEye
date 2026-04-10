/**
 * AgentEye Simulation Script
 *
 * Sends a sequence of state changes via WebSocket to test the full pipeline.
 * Usage: node scripts/simulate.mjs
 */

import WebSocket from "ws";

const WS_URL = "ws://127.0.0.1:14141";

const SEQUENCE = [
  { state: "idling",    message: "",                          delay: 2000 },
  { state: "thinking",  message: "Analyzing code...",         delay: 3000 },
  { state: "executing", message: "Running build...",          progress: 0, delay: 500 },
  { state: "executing", message: "Running build...",          progress: 30, delay: 800 },
  { state: "executing", message: "Compiling modules...",      progress: 65, delay: 1000 },
  { state: "executing", message: "Compiling modules...",      progress: 100, delay: 500 },
  { state: "success",   message: "Build succeeded!",          delay: 4000 },
  { state: "thinking",  message: "Refactoring utils.ts...",   delay: 3000 },
  { state: "error",     message: "TypeError: Cannot read properties of undefined", log: "at utils.ts:42\n  at compile()\n  at build()", delay: 5000 },
  { state: "action",    message: "Conflict detected in src/App.tsx. Which version do you want to keep?", actionOptions: ["Keep mine", "Keep theirs", "Manual merge"], delay: 6000 },
  { state: "idling",    message: "",                          delay: 2000 },
];

async function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  console.log(`Connecting to ${WS_URL}...`);

  const ws = new WebSocket(WS_URL);

  await new Promise((resolve, reject) => {
    ws.on("open", resolve);
    ws.on("error", reject);
  });

  console.log("Connected!\n");

  for (const step of SEQUENCE) {
    const { delay, ...payload } = step;
    console.log(`→ ${payload.state}: ${payload.message || "(idle)"}`);
    ws.send(JSON.stringify(payload));
    await sleep(delay);
  }

  console.log("\nSimulation complete.");
  ws.close();
}

main().catch((err) => {
  console.error("Failed to connect:", err.message);
  process.exit(1);
});
