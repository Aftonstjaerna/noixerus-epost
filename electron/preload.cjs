// Brygga mellan Electron och appens gränssnitt (körs med contextIsolation)
const { contextBridge, ipcRenderer } = require('electron');

const sockHandlers = new Map(); // id -> {data, close}
const srvHandlers = new Map(); // sid -> fn
const pending = new Map(); // id -> buffrade händelser innan lyssnare kopplats

ipcRenderer.on('sock', (e, m) => {
  const h = sockHandlers.get(m.id);
  if (!h) { if (!pending.has(m.id)) pending.set(m.id, []); pending.get(m.id).push(m); return; }
  if (m.type === 'data') h.data(m.data);
  else if (m.type === 'close') { h.close(); sockHandlers.delete(m.id); }
  else if (m.type === 'error') h.error(m.error);
});
ipcRenderer.on('srv', (e, m) => { const f = srvHandlers.get(m.sid); if (f) f(m.id, m.remote); });

const mailtoListeners = [];
ipcRenderer.on('mailto', (e, u) => mailtoListeners.forEach((f) => f(u)));

contextBridge.exposeInMainWorld('noixNative', {
  connect: (opts) => ipcRenderer.invoke('net:connect', opts),
  listen: (opts) => ipcRenderer.invoke('net:listen', opts),
  unlisten: (sid) => ipcRenderer.send('net:unlisten', sid),
  onServer: (sid, fn) => { srvHandlers.set(sid, fn); },
  sockOn: (id, data, close, error) => {
    sockHandlers.set(id, { data, close, error });
    const q = pending.get(id);
    if (q) { pending.delete(id); for (const m of q) { if (m.type === 'data') data(m.data); else if (m.type === 'close') close(); else error(m.error); } }
  },
  write: (id, data) => ipcRenderer.send('net:write', id, data),
  startTls: (id, host) => ipcRenderer.invoke('net:starttls', id, host),
  close: (id) => ipcRenderer.send('net:close', id),
  addresses: () => ipcRenderer.invoke('net:addresses'),
  http: (req) => ipcRenderer.invoke('http', req),
  encrypt: (s) => ipcRenderer.invoke('secure:enc', s),
  decrypt: (s) => ipcRenderer.invoke('secure:dec', s),
  saveFile: (name, data) => ipcRenderer.invoke('file:save', name, data),
  openFile: (name, data) => ipcRenderer.invoke('file:open', name, data),
  openExternal: (url) => ipcRenderer.send('open-external', url),
  print: (html) => ipcRenderer.invoke('print', html),
  win: (cmd, a, b) => ipcRenderer.send('win', cmd, a, b),
  info: () => ipcRenderer.invoke('win:info'),
  onMailto: (fn) => { mailtoListeners.push(fn); },
  updCheck: () => ipcRenderer.invoke('upd:check'),
  updInstall: (info) => ipcRenderer.invoke('upd:install', info),
});
