/**
 * AgentEye – Renderer Process
 *
 * Manages the Dynamic Island UI state machine.
 * Receives payloads via window.agentEyeAPI.onAgentState(payload).
 *
 * Payload schema:
 *   {
 *     state:    "idle" | "generating" | "building" | "error" | "waiting",
 *     message:  string   // primary label text
 *     detail:   string   // secondary detail text (optional)
 *     progress: number   // 0-100, used for generating/building (optional)
 *   }
 */

'use strict';

// ---------- DOM references ----------
const island = document.getElementById('island');
const dot = document.getElementById('dot');
const label = document.getElementById('label');
const progressBar = document.getElementById('progress-bar');
const progressTrack = document.getElementById('progress-track');
const detailEl = document.getElementById('detail');

// ---------- State configuration ----------
// Each entry defines the island dimensions and default text for each state.
const STATE_CONFIG = {
  idle: {
    w: 140, h: 36,
    defaultMessage: '待机',
    defaultDetail: '',
  },
  generating: {
    w: 320, h: 44,
    defaultMessage: '代码生成中…',
    defaultDetail: '',
  },
  building: {
    w: 300, h: 44,
    defaultMessage: '构建执行中…',
    defaultDetail: '',
  },
  error: {
    w: 360, h: 60,
    defaultMessage: '⚠ 发生错误',
    defaultDetail: '请检查终端输出',
  },
  waiting: {
    w: 340, h: 56,
    defaultMessage: '⏳ 等待人工确认',
    defaultDetail: '请在终端中输入指令',
  },
};

// All valid CSS state class names
const STATE_CLASSES = Object.keys(STATE_CONFIG).map((s) => `state-${s}`);

let currentState = null;
let hideIdleTimer = null;

// ---------- Core update function ----------

/**
 * Apply a new state to the island widget.
 * @param {{ state?: string, message?: string, detail?: string, progress?: number }} payload
 */
function applyState(payload) {
  const raw = payload.state || 'idle';
  const stateName = STATE_CONFIG[raw] ? raw : 'idle';
  const cfg = STATE_CONFIG[stateName];

  // Resolve display text
  const msg = (payload.message !== undefined && payload.message !== '')
    ? payload.message
    : cfg.defaultMessage;
  const detail = (payload.detail !== undefined && payload.detail !== '')
    ? payload.detail
    : cfg.defaultDetail;
  const progress = typeof payload.progress === 'number' ? payload.progress : null;

  // Cancel any pending hide timer
  if (hideIdleTimer) {
    clearTimeout(hideIdleTimer);
    hideIdleTimer = null;
  }

  // Swap CSS state class
  island.classList.remove(...STATE_CLASSES);
  island.classList.add(`state-${stateName}`);

  // Update text
  label.textContent = msg;
  detailEl.textContent = detail;

  // Update progress bar
  if (progress !== null && (stateName === 'generating' || stateName === 'building')) {
    progressBar.style.width = `${Math.min(100, Math.max(0, progress))}%`;
  } else {
    // Indeterminate shimmer – full width, animation in CSS handles movement
    progressBar.style.width = '100%';
  }

  // Resize window to match state dimensions
  if (window.agentEyeAPI) {
    window.agentEyeAPI.resizeWindow(cfg.w, cfg.h);
  } else {
    // Fallback for browser-based development
    island.style.setProperty('--island-w', `${cfg.w}px`);
    island.style.setProperty('--island-h', `${cfg.h}px`);
  }

  currentState = stateName;
}

// ---------- Mouse interaction: hover to enable clicks ----------
// When the user moves the mouse over the island, disable click-through
// so they can interact (e.g., in a future context menu). When the mouse
// leaves, re-enable click-through.

island.addEventListener('mouseenter', () => {
  if (window.agentEyeAPI) {
    window.agentEyeAPI.setIgnoreMouseEvents(false);
  }
});

island.addEventListener('mouseleave', () => {
  if (window.agentEyeAPI) {
    window.agentEyeAPI.setIgnoreMouseEvents(true, { forward: true });
  }
});

// ---------- Listen for WebSocket state updates ----------
if (window.agentEyeAPI) {
  window.agentEyeAPI.onAgentState((payload) => {
    applyState(payload);
  });
}

// ---------- Initial state ----------
applyState({ state: 'idle' });

// ---------- Development helpers (browser preview only) ----------
// Expose applyState globally so you can test in DevTools console:
//   applyState({ state: 'generating', message: '生成中…', progress: 60 })
window._applyState = applyState;
