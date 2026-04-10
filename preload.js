/**
 * Preload script – exposes a safe, minimal API to the renderer via contextBridge.
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('agentEyeAPI', {
  /**
   * Toggle whether the window forwards mouse events to windows beneath it.
   * @param {boolean} ignore - true = click-through, false = interactive
   * @param {{ forward?: boolean }} [options]
   */
  setIgnoreMouseEvents(ignore, options) {
    ipcRenderer.send('set-ignore-mouse-events', ignore, options);
  },

  /**
   * Resize the host BrowserWindow (animated).
   * @param {number} width
   * @param {number} height
   */
  resizeWindow(width, height) {
    ipcRenderer.send('resize-window', width, height);
  },

  /**
   * Listen for agent state updates forwarded from the WebSocket server.
   * @param {(payload: object) => void} callback
   */
  onAgentState(callback) {
    ipcRenderer.on('agent-state', (_event, payload) => callback(payload));
  },
});
