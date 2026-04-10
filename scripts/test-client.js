#!/usr/bin/env node
/**
 * AgentEye – WebSocket Test Client
 *
 * Sends a sequence of state updates to AgentEye's built-in WebSocket server
 * to demonstrate all five indicator states.
 *
 * Usage:
 *   node scripts/test-client.js [--port 29999] [--host 127.0.0.1] [--loop]
 *
 * Make sure AgentEye is already running before executing this script.
 */

'use strict';

const { WebSocket } = require('ws');

// Parse CLI args
const args = process.argv.slice(2);
const getArg = (flag, def) => {
  const idx = args.indexOf(flag);
  return idx !== -1 ? args[idx + 1] : def;
};
const PORT = parseInt(getArg('--port', '29999'), 10);
const HOST = getArg('--host', '127.0.0.1');
const LOOP = args.includes('--loop');

const WS_URL = `ws://${HOST}:${PORT}`;

/** Demo sequence: each entry is [payload, durationMs] */
const DEMO_SEQUENCE = [
  [{ state: 'idle',       message: '待机中',                                   }, 2000],
  [{ state: 'generating', message: '正在生成代码…',         progress: 0        }, 500 ],
  [{ state: 'generating', message: '正在生成代码…',         progress: 20       }, 600 ],
  [{ state: 'generating', message: '正在生成代码…',         progress: 45       }, 600 ],
  [{ state: 'generating', message: '正在生成代码…',         progress: 70       }, 600 ],
  [{ state: 'generating', message: '正在生成代码…',         progress: 90       }, 400 ],
  [{ state: 'generating', message: '代码生成完成',           progress: 100      }, 800 ],
  [{ state: 'building',   message: '正在构建项目…',         progress: 0        }, 500 ],
  [{ state: 'building',   message: '编译 TypeScript…',      progress: 30       }, 800 ],
  [{ state: 'building',   message: '链接依赖…',             progress: 65       }, 800 ],
  [{ state: 'building',   message: '构建成功 ✓',            progress: 100      }, 1200],
  [{ state: 'error',      message: '⚠ 构建失败',
     detail: 'TypeError: Cannot read properties of undefined' }, 3000],
  [{ state: 'waiting',    message: '⏳ 等待确认',
     detail: '请在终端输入 y/n 继续'                         }, 3000],
  [{ state: 'idle',       message: '待机中'                                    }, 2000],
];

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function runDemo(ws) {
  console.log('[test-client] Starting demo sequence…\n');
  for (const [payload, duration] of DEMO_SEQUENCE) {
    const json = JSON.stringify(payload);
    ws.send(json);
    console.log(`[test-client] → ${json}`);
    await sleep(duration);
  }
  console.log('\n[test-client] Demo sequence complete.');
}

function connect() {
  console.log(`[test-client] Connecting to ${WS_URL} …`);
  const ws = new WebSocket(WS_URL);

  ws.on('open', async () => {
    console.log('[test-client] Connected.\n');
    try {
      await runDemo(ws);
      if (LOOP) {
        console.log('[test-client] --loop flag set, restarting in 1 s …\n');
        await sleep(1000);
        await runDemo(ws);
      }
    } finally {
      ws.close();
    }
  });

  ws.on('close', () => {
    console.log('[test-client] Connection closed.');
    process.exit(0);
  });

  ws.on('error', (err) => {
    console.error(`[test-client] Error: ${err.message}`);
    console.error('Make sure AgentEye is running (npm start) and the port matches.');
    process.exit(1);
  });
}

connect();
