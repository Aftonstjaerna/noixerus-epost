// Noixerus E-post – Electron-huvudprocess (Windows och macOS)
const { app, BrowserWindow, ipcMain, shell, dialog, safeStorage, Menu, net: enet, session, nativeImage, powerMonitor } = require('electron');
const path = require('path');
const fs = require('fs');
const os = require('os');
const net = require('net');
const tls = require('tls');

app.setName('Noixerus E-post');
// Windows: appens identitet (AppUserModelID). Varje fönster får dessutom ikon, namn och startkommando
// inbyggda (setAppDetails), så att aktivitetsfältet, docka-program och fästa genvägar alltid hittar
// Noixerus-ikonen – även för den portabla versionen som saknar genväg i Start-menyn.
const AUMID = 'se.noixerus.epost';
const EXE = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath;
if (process.platform === 'win32') app.setAppUserModelId(AUMID);
function winDetails(win) {
  if (process.platform !== 'win32' || !app.isPackaged) return;
  try {
    win.setAppDetails({ appId: AUMID, appIconPath: process.execPath, appIconIndex: 0, relaunchCommand: `"${EXE}"`, relaunchDisplayName: 'Noixerus E-post' });
  } catch (e) {}
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) { app.quit(); }

const cfgPath = () => path.join(app.getPath('userData'), 'fonster.json');
function readCfg() { try { return JSON.parse(fs.readFileSync(cfgPath(), 'utf8')); } catch (e) { return {}; } }
// Felsökningslogg: skrivs till felsokning.log i programmets datamapp (AppData\Roaming\Noixerus E-post på Windows)
const logPath = () => path.join(app.getPath('userData'), 'felsokning.log');
function flog(msg) {
  try {
    const f = logPath();
    if (fs.existsSync(f) && fs.statSync(f).size > 2e6) fs.writeFileSync(f, '');
    fs.appendFileSync(f, new Date().toISOString() + ' ' + msg + '\n');
  } catch (e) {}
}
function writeCfg(c) { try { fs.writeFileSync(cfgPath(), JSON.stringify(c)); } catch (e) {} }

const ICON = path.join(__dirname, '..', 'dist', process.platform === 'win32' ? 'icon.ico' : 'icon.png');
let mainWin = null;
let pendingMailto = null;

function createWindow(query, opts = {}) {
  const cfg = readCfg();
  const isMain = !query;
  const bounds = isMain ? cfg.bounds || {} : {};
  const win = new BrowserWindow({
    width: opts.width || bounds.width || 1280,
    height: opts.height || bounds.height || 820,
    x: isMain ? bounds.x : undefined,
    y: isMain ? bounds.y : undefined,
    minWidth: 420,
    minHeight: 300,
    frame: cfg.frame === 'system',
    // På Mac: använd macOS egna stäng-, minimera- och zoomknappar (trafikljus) i egen titelrad
    ...(process.platform === 'darwin' && cfg.frame !== 'system' ? { titleBarStyle: 'hidden', trafficLightPosition: { x: 14, y: 14 } } : {}),
    title: 'Noixerus E-post',
    icon: ICON,
    backgroundColor: '#f5f6f8',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      spellcheck: true,
      // Låt bakgrundsfönster fortsätta köra synken i stället för att Chromium stryper timers
      backgroundThrottling: false,
    },
  });
  winDetails(win);
  if (isMain && cfg.maximized) win.maximize();
  win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { query: query || {} });
  win.once('ready-to-show', () => win.show());
  // Ibland blir fönstret tomt (vitt) efter att datorn sovit eller låst sig. Då laddas sidan om.
  // Renderaren kan också ha kraschat eller hängt sig; det täcks av render-process-gone och kontrollen nedan.
  const wcLog = win.webContents;
  flog(`fönster skapat (${query ? 'extra' : 'huvud'}) version ${app.getVersion()}`);
  wcLog.on('render-process-gone', (e, d) => { flog(`renderer borta: ${d.reason} kod ${d.exitCode}`); if (d.reason !== 'clean-exit' && !win.isDestroyed()) wcLog.reload(); });
  wcLog.on('unresponsive', () => flog('renderer svarar inte'));
  wcLog.on('responsive', () => flog('renderer svarar igen'));
  wcLog.on('did-fail-load', (e, code, desc, url) => flog(`laddning misslyckades ${code} ${desc} ${url}`));
  wcLog.on('console-message', (e, level, message, line, source) => { if (level >= 2) flog(`konsol[${level}] ${String(message).slice(0, 300)} (${path.basename(String(source || ''))}:${line})`); });
  win.on('hide', () => flog('fönster dolt'));
  win.on('minimize', () => flog('fönster minimerat'));
  win.on('restore', () => flog('fönster återställt'));
  const ensureAlive = () => {
    if (win.isDestroyed() || !win.isVisible()) return;
    const wc = win.webContents;
    const check = wc.executeJavaScript("(() => { const r = document.getElementById('root'); return !!r && r.childElementCount > 0; })()");
    const timer = setTimeout(() => { flog('kontroll: sidan svarade inte inom 4 s, laddar om'); if (!win.isDestroyed()) wc.reload(); }, 4000);
    check.then((ok) => { clearTimeout(timer); flog(`kontroll: innehåll ${ok ? 'finns' : 'SAKNAS, laddar om'}`); if (!ok && !win.isDestroyed()) wc.reload(); }).catch((err) => { clearTimeout(timer); flog('kontroll misslyckades: ' + err.message); if (!win.isDestroyed()) wc.reload(); });
  };
  win.on('show', () => setTimeout(ensureAlive, 1000));
  win.on('focus', () => setTimeout(ensureAlive, 1000));
  powerMonitor.on('suspend', () => flog('datorn går i vila'));
  powerMonitor.on('resume', () => { flog('datorn vaknade'); setTimeout(ensureAlive, 3000); });
  powerMonitor.on('lock-screen', () => flog('skärmen låst'));
  powerMonitor.on('unlock-screen', () => { flog('skärmen upplåst'); setTimeout(ensureAlive, 3000); });
  win.on('maximize', () => win.webContents.send('win', { maximized: true }));
  win.on('unmaximize', () => win.webContents.send('win', { maximized: false }));
  if (isMain) {
    mainWin = win;
    const save = () => { if (win.isDestroyed()) return; const c = readCfg(); c.maximized = win.isMaximized(); if (!win.isMaximized() && !win.isMinimized()) c.bounds = win.getBounds(); writeCfg(c); };
    win.on('resize', save); win.on('move', save); win.on('close', save);
    win.on('closed', () => { mainWin = null; });
  }
  // länkar öppnas i webbläsaren
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:|^mailto:/i.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file:')) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
  // högerklicksmeny för textfält
  win.webContents.on('context-menu', (e, p) => {
    if (!p.isEditable && !p.selectionText) return;
    const items = [];
    for (const s of p.dictionarySuggestions || []) items.push({ label: s, click: () => win.webContents.replaceMisspelling(s) });
    if (p.misspelledWord) { items.push({ label: 'Lägg till i ordlistan', click: () => win.webContents.session.addWordToSpellCheckerDictionary(p.misspelledWord) }); items.push({ type: 'separator' }); }
    if (p.isEditable) items.push({ label: 'Klipp ut', role: 'cut' });
    items.push({ label: 'Kopiera', role: 'copy' });
    if (p.isEditable) { items.push({ label: 'Klistra in', role: 'paste' }); items.push({ label: 'Klistra in som ren text', role: 'pasteAndMatchStyle' }); }
    items.push({ type: 'separator' }, { label: 'Markera allt', role: 'selectAll' });
    Menu.buildFromTemplate(items).popup({ window: win });
  });
  return win;
}

// ---------------- Sockets ----------------
let nextId = 1;
const sockets = new Map(); // id -> {sock, wc}
const servers = new Map();

function attach(id, sock, wc) {
  const entry = { sock, wc };
  sockets.set(id, entry);
  const send = (msg) => { if (!wc.isDestroyed()) wc.send('sock', msg); };
  const onData = (b) => send({ id, type: 'data', data: new Uint8Array(b) });
  const onClose = () => { sockets.delete(id); send({ id, type: 'close' }); };
  const onError = (e) => { send({ id, type: 'error', error: e.message }); };
  sock.on('data', onData); sock.on('close', onClose); sock.on('error', onError);
  entry.detach = () => { sock.removeListener('data', onData); sock.removeListener('close', onClose); sock.removeListener('error', onError); };
  return entry;
}

ipcMain.handle('net:connect', (e, { host, port, tls: useTls }) => new Promise((resolve, reject) => {
  const id = nextId++;
  const s = useTls ? tls.connect({ host, port, servername: net.isIP(host) ? undefined : host, ALPNProtocols: [] }) : net.connect({ host, port });
  s.setTimeout(120000);
  s.on('timeout', () => s.destroy(new Error('Tidsgränsen nåddes')));
  let done = false;
  s.once(useTls ? 'secureConnect' : 'connect', () => { done = true; s.setTimeout(0); attach(id, s, e.sender); resolve(id); });
  s.once('error', (err) => { if (!done) reject(new Error(friendly(err, host, port))); });
}));

function friendly(err, host, port) {
  const c = err.code || '';
  if (c === 'ENOTFOUND') return `Hittar inte servern ${host}. Kontrollera namnet och internetanslutningen.`;
  if (c === 'ECONNREFUSED') return `Servern ${host} vägrade anslutning på port ${port}.`;
  if (c === 'ETIMEDOUT') return `Ingen kontakt med ${host}:${port}.`;
  if (/certificate|CERT|self.signed/i.test(c + err.message)) return `Serverns certifikat är ogiltigt (${host}).`;
  return err.message;
}

ipcMain.on('net:write', (e, id, data) => { const s = sockets.get(id); if (s) s.sock.write(Buffer.from(data)); });
ipcMain.on('net:close', (e, id) => { const s = sockets.get(id); if (s) { s.sock.destroy(); sockets.delete(id); } });
ipcMain.handle('net:starttls', (e, id, host) => new Promise((resolve, reject) => {
  const entry = sockets.get(id);
  if (!entry) return reject(new Error('Ingen anslutning'));
  entry.detach();
  const t = tls.connect({ socket: entry.sock, servername: net.isIP(host) ? undefined : host }, () => resolve(true));
  t.once('error', (err) => reject(new Error(friendly(err, host, 0))));
  attach(id, t, entry.wc);
}));

ipcMain.handle('net:listen', (e, { host, port }) => new Promise((resolve, reject) => {
  const sid = nextId++;
  const srv = net.createServer((s) => {
    const id = nextId++;
    attach(id, s, e.sender);
    if (!e.sender.isDestroyed()) e.sender.send('srv', { sid, id, remote: s.remoteAddress });
  });
  srv.once('error', (err) => reject(err));
  srv.listen(port || 0, host || '0.0.0.0', () => { servers.set(sid, srv); resolve({ sid, port: srv.address().port }); });
}));
ipcMain.on('net:unlisten', (e, sid) => { const s = servers.get(sid); if (s) { s.close(); servers.delete(sid); } });
ipcMain.handle('net:addresses', () => Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address));

ipcMain.handle('http', async (e, { method = 'GET', url, headers = {}, body, timeout = 15000 }) => {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeout);
  try {
    const r = await enet.fetch(url, { method, headers, body, signal: ctrl.signal });
    return { status: r.status, text: await r.text() };
  } catch (err) { return { status: 0, text: '', error: err.message }; }
  finally { clearTimeout(t); }
});

// ---------------- Säker lagring ----------------
ipcMain.handle('secure:enc', (e, s) => (safeStorage.isEncryptionAvailable() ? 'ss:' + safeStorage.encryptString(s).toString('base64') : 'plain:' + s));
ipcMain.handle('secure:dec', (e, s) => {
  if (s.startsWith('ss:')) return safeStorage.decryptString(Buffer.from(s.slice(3), 'base64'));
  if (s.startsWith('plain:')) return s.slice(6);
  return s;
});

// ---------------- Filer ----------------
ipcMain.handle('file:save', async (e, name, data) => {
  const win = BrowserWindow.fromWebContents(e.sender);
  const r = await dialog.showSaveDialog(win, { defaultPath: path.join(app.getPath('downloads'), name) });
  if (r.canceled || !r.filePath) return null;
  fs.writeFileSync(r.filePath, Buffer.from(data));
  return r.filePath;
});
ipcMain.handle('file:open', async (e, name, data) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'noixerus-'));
  const p = path.join(dir, name.replace(/[\\/:*?"<>|]+/g, '_'));
  fs.writeFileSync(p, Buffer.from(data));
  const err = await shell.openPath(p);
  return err || null;
});
const updater = require('./updater.cjs');
ipcMain.handle('upd:check', () => updater.check().catch(() => null));
ipcMain.handle('upd:install', (e, info) => updater.install(info));
ipcMain.on('open-external', (e, url) => { if (/^(https?|mailto):/i.test(url)) shell.openExternal(url); });

ipcMain.handle('print', async (e, html) => {
  const w = new BrowserWindow({ show: false, webPreferences: { javascript: false } });
  await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
  w.webContents.print({}, () => w.close());
});

// ---------------- Fönster ----------------
ipcMain.on('win', (e, cmd, a, b) => {
  const w = BrowserWindow.fromWebContents(e.sender);
  if (!w) return;
  if (cmd === 'min') w.minimize();
  else if (cmd === 'max') (w.isMaximized() ? w.unmaximize() : w.maximize());
  else if (cmd === 'close') w.close();
  else if (cmd === 'quit') app.quit();
  else if (cmd === 'open') createWindow(a, b || {});
  else if (cmd === 'frame') { const c = readCfg(); c.frame = a; writeCfg(c); }
});
ipcMain.handle('win:info', (e) => ({ device: os.hostname().replace(/\.local$/, ''), platform: process.platform, maximized: !!BrowserWindow.fromWebContents(e.sender)?.isMaximized(), mailto: pendingMailto }));

app.on('second-instance', (e, argv) => {
  if (mainWin) { if (mainWin.isMinimized()) mainWin.restore(); mainWin.focus(); }
  const m = argv.find((a) => /^mailto:/i.test(a));
  if (m && mainWin) mainWin.webContents.send('mailto', m);
});
app.on('open-url', (e, url) => { e.preventDefault(); if (mainWin) mainWin.webContents.send('mailto', url); else pendingMailto = url; });

app.whenReady().then(() => {
  Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([
    { label: 'Noixerus E-post', submenu: [{ role: 'about', label: 'Om Noixerus E-post' }, { type: 'separator' }, { role: 'hide', label: 'Göm' }, { role: 'hideOthers', label: 'Göm övriga' }, { type: 'separator' }, { role: 'quit', label: 'Avsluta Noixerus E-post' }] },
    { label: 'Redigera', submenu: [{ role: 'undo', label: 'Ångra' }, { role: 'redo', label: 'Gör om' }, { type: 'separator' }, { role: 'cut', label: 'Klipp ut' }, { role: 'copy', label: 'Kopiera' }, { role: 'paste', label: 'Klistra in' }, { role: 'selectAll', label: 'Markera allt' }] },
    { label: 'Fönster', submenu: [{ role: 'minimize', label: 'Minimera' }, { role: 'zoom', label: 'Zooma' }, { role: 'close', label: 'Stäng' }, { role: 'toggleDevTools', label: 'Utvecklarverktyg' }] },
  ]) : null);
  try { session.defaultSession.setSpellCheckerLanguages(['sv-SE', 'en-US']); } catch (e) {}
  session.defaultSession.setPermissionRequestHandler((wc, perm, cb) => cb(['media', 'notifications', 'local-fonts', 'clipboard-sanitized-write'].includes(perm)));
  session.defaultSession.setPermissionCheckHandler((wc, perm) => ['media', 'notifications', 'local-fonts', 'clipboard-sanitized-write'].includes(perm));
  if (process.platform === 'darwin' && app.dock) { try { app.dock.setIcon(nativeImage.createFromPath(ICON)); } catch (e) {} }
  createWindow();
  const m = process.argv.find((a) => /^mailto:/i.test(a));
  if (m) pendingMailto = m;
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
});

app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
