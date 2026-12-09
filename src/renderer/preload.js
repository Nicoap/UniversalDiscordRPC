// Preload script — безопасный мост main ↔ renderer
// ВАЖНО: CommonJS (Электрон preload не поддерживает ESM-import в этом режиме)
// Каналы 1-в-1 с main.ts (const CH / const EV)
const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  const listener = (_event, value) => callback(value);
  ipcRenderer.on(channel, listener);
  return () => ipcRenderer.removeListener(channel, listener);
}

const api = {
  // ── Настройки ────────────────────────────────────────────────
  settings: {
    get: () => ipcRenderer.invoke('settings:get'),
    save: (next) => ipcRenderer.invoke('settings:save', next),
    onUpdate: (cb) => subscribe('settings-update', cb),
  },

  // ── Логи ─────────────────────────────────────────────────────
  log: {
    get: (maxLines) => ipcRenderer.invoke('log:get', maxLines),
    open: () => ipcRenderer.invoke('log:open'),
    onUpdate: (cb) => subscribe('log-update', cb),
  },

  // ── Яндекс OAuth ─────────────────────────────────────────────
  yandex: {
    login: () => ipcRenderer.invoke('ya:login'),
    tokenStatus: () => ipcRenderer.invoke('ya:token-status'),
    clearToken: () => ipcRenderer.invoke('ya:clear-token'),
  },

  // ── Статус ───────────────────────────────────────────────────
  status: {
    get: () => ipcRenderer.invoke('status:get'),
    track: () => ipcRenderer.invoke('status:track'),
    onUpdate: (cb) => subscribe('rpc-status', cb),
  },

  // ── Яндекс Музыка ───────────────────────────────────────────────────
  auto: {
    start: (settings) => ipcRenderer.invoke('auto:start', settings),
    stop: () => ipcRenderer.invoke('auto:stop'),
    clear: () => ipcRenderer.invoke('auto:clear'),
    sessions: () => ipcRenderer.invoke('sessions:list'),
    onTrackUpdate: (cb) => subscribe('track-update', cb),
  },

// ── Мануальный режим ─────────────────────────────────────────
  manual: {
    set: (snapshot) => ipcRenderer.invoke('manual:set', snapshot),
    clear: () => ipcRenderer.invoke('manual:clear'),
    stop: () => ipcRenderer.invoke('manual:stop'),
    appInfo: (appId) => ipcRenderer.invoke('manual:app-info', appId),
    searchApps: (query) => ipcRenderer.invoke('manual:search-apps', query),
  },

  // ── Приложение ───────────────────────────────────────────────
  app: {
    close: () => ipcRenderer.invoke('app:close'),
    openDataDir: () => ipcRenderer.invoke('data:open-dir'),
    onWindowState: (cb) => subscribe('window-state', cb),
  },
};

contextBridge.exposeInMainWorld('universalRpc', api);