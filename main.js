/**
 * AgentEye - Main Process
 *
 * Creates a transparent, always-on-top, frameless Electron window that acts as
 * a Dynamic Island-style floating indicator. A built-in WebSocket server listens
 * for state updates from CLI tools or AI agents running in the background.
 *
 * WebSocket message format (JSON):
 *   { "state": "idle" | "generating" | "building" | "error" | "waiting", "message": "...", "progress": 0-100 }
 *
 * Default WebSocket port: 29999 (configurable via WS_PORT env var)
 */

const { app, BrowserWindow, ipcMain, screen, shell } = require('electron');
const path = require('path');
const { WebSocketServer } = require('ws');

const WS_PORT = parseInt(process.env.WS_PORT || '29999', 10);
const IS_DEV = process.argv.includes('--dev');

let mainWindow = null;
let wss = null;

// ---------------------------------------------------------------------------
// Window creation
// ---------------------------------------------------------------------------

function createWindow() {
  const { width: screenWidth } = screen.getPrimaryDisplay().workAreaSize;

  // Width cycles between 120 (idle pill) and 420 (expanded). Start small.
  const WIN_W = 220;
  const WIN_H = 60;

  mainWindow = new BrowserWindow({
    width: WIN_W,
    height: WIN_H,
    // Position at top-center of the primary display, like a Dynamic Island
    x: Math.round((screenWidth - WIN_W) / 2),
    y: 6,
    transparent: true,
    frame: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    resizable: false,
    movable: true,
    hasShadow: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Enable always-on-top across all screens (screen-saver level on Windows)
  mainWindow.setAlwaysOnTop(true, 'screen-saver');

  // Enable mouse click-through so clicks pass to windows below.
  // The renderer toggles this off when the user hovers over interactive elements.
  mainWindow.setIgnoreMouseEvents(true, { forward: true });

  mainWindow.loadFile(path.join(__dirname, 'renderer', 'index.html'));

  if (IS_DEV) {
    mainWindow.webContents.openDevTools({ mode: 'detach' });
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

// ---------------------------------------------------------------------------
// IPC: renderer asks to toggle mouse forwarding
// ---------------------------------------------------------------------------

ipcMain.on('set-ignore-mouse-events', (_event, ignore, options) => {
  if (mainWindow) {
    mainWindow.setIgnoreMouseEvents(ignore, options || {});
  }
});

// IPC: renderer asks to resize the window (for morph animations)
ipcMain.on('resize-window', (_event, width, height) => {
  if (!mainWindow) return;
  const { width: screenWidth } = screen.getPrimaryDisplay().workAreaSize;
  const x = Math.round((screenWidth - width) / 2);
  mainWindow.setBounds({ x, y: 6, width, height }, true /* animate */);
});

// IPC: open external link
ipcMain.on('open-external', (_event, url) => {
  shell.openExternal(url);
});

// ---------------------------------------------------------------------------
// WebSocket server
// ---------------------------------------------------------------------------

function startWebSocketServer() {
  wss = new WebSocketServer({ port: WS_PORT, host: '127.0.0.1' });

  wss.on('listening', () => {
    console.log(`[AgentEye] WebSocket server listening on ws://127.0.0.1:${WS_PORT}`);
  });

  wss.on('connection', (ws, req) => {
    const clientAddr = req.socket.remoteAddress;
    console.log(`[AgentEye] Client connected: ${clientAddr}`);

    ws.on('message', (raw) => {
      let payload;
      try {
        payload = JSON.parse(raw.toString());
      } catch {
        console.warn('[AgentEye] Received invalid JSON, ignoring.');
        return;
      }
      console.log(`[AgentEye] State update:`, payload);
      // Forward the parsed message to the renderer process
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('agent-state', payload);
      }
    });

    ws.on('close', () => {
      console.log(`[AgentEye] Client disconnected: ${clientAddr}`);
      // Reset to idle when connection drops
      if (mainWindow && !mainWindow.isDestroyed()) {
        mainWindow.webContents.send('agent-state', { state: 'idle', message: '' });
      }
    });

    ws.on('error', (err) => {
      console.error('[AgentEye] WebSocket error:', err.message);
    });
  });

  wss.on('error', (err) => {
    console.error('[AgentEye] WebSocket server error:', err.message);
  });
}

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------

app.whenReady().then(() => {
  createWindow();
  startWebSocketServer();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (wss) {
    wss.close(() => {
      console.log('[AgentEye] WebSocket server closed.');
    });
  }
  app.quit();
});
