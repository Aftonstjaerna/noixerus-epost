import { render } from 'preact';
import './styles.css';
import './chrome.css';
import './finish.css';
import { setPlatform, platform } from '../core/platform.js';
import { loadAccounts, getAccounts } from '../core/accounts.js';
import { mail } from '../core/mail.js';
import { store, openDb } from '../core/store.js';
import { getSettings, maybeSurprise, setSettings } from './settings.js';
import { App, StandaloneCompose, StandaloneMessage } from './app.jsx';
import { app, bump, refreshList, setView, toast, applyPatch, search, clearSelection, closeMessage } from './state.js';
import { debounce } from './util.js';
import { startIndex, onIndexState } from '../core/searchclient.js';
import { themeById } from './themes.js';
import { UpdateBar, checkForUpdates } from './update.jsx';
import { electronPlatform } from '../platform/electron-renderer.js';
import { androidPlatform } from '../platform/android.js';

async function boot() {
  if (window.noixNative) setPlatform(electronPlatform());
  else if (window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()) setPlatform(await androidPlatform());
  else setPlatform({ name: 'Webbläsare (demo)' });
  if (platform.init) await platform.init();
  const params = new URLSearchParams(location.search);
  const composeId = params.get('compose');
  const messageKey = params.get('message');
  const root = document.getElementById('root');
  // Uppdateringsrutan (bara i huvudfönstret). Kollas i bakgrunden vid start och sedan var sjätte timme.
  if (!composeId && !messageKey) {
    const updHost = document.createElement('div'); updHost.id = 'upd-host'; document.body.appendChild(updHost);
    render(<UpdateBar />, updHost);
    checkForUpdates();
    setInterval(checkForUpdates, 6 * 3600e3);
  }

  if (platform.isMobile) {
    let raw = {};
    try { raw = JSON.parse(localStorage.getItem('noix.settings.v1') || '{}'); } catch (e) {}
    if (!raw.theme) setSettings({ theme: 'oneui-ljus', themeLayout: true }, { silent: true });
    if (platform.setFullscreen) { const s0 = getSettings(); platform.setFullscreen(s0.barMode === 'hidden', { mode: s0.barMode, under: !!s0.underCutout }); }
  }
  if (!composeId && !messageKey) maybeSurprise();
  const s = getSettings();
  if (!s.deviceName) setSettings({ deviceName: platform.deviceName || 'Min enhet' }, { silent: true });
  platform.deviceName = getSettings().deviceName || platform.deviceName;

  await loadAccounts();
  if (composeId) {
    const d = await store.kvGet('compose.' + composeId);
    if (d) render(<StandaloneCompose draft={d} />, root);
    wireErrors();
    return;
  }
  if (messageKey) {
    await Promise.all(getAccounts().map((a) => mail.loadFolders(a)));
    wireErrors();
    mail.on('patch', (list) => { applyPatch(list); bump('list'); });
    render(<StandaloneMessage messageKey={messageKey} />, root);
    return;
  }

  // Skalet visas direkt. Databasen kan behöva en stund första gången efter en uppgradering.
  let view = { kind: 'unified', role: 'inbox' };
  try { const v = JSON.parse(localStorage.getItem('noix.lastView') || 'null'); if (v && v.kind) view = v; } catch (e) {}
  app.view = view;
  window.__noix = { app, mail, bump, platform, store };
  render(<App />, root);
  if (!getAccounts().length) { app.dialog = { type: 'account' }; bump(); }

  await openDb();
  await Promise.all(getAccounts().map((a) => mail.loadFolders(a)));
  if (!getSettings().unifiedInbox && view.kind === 'unified') {
    const a = getAccounts()[0];
    const f = a && mail.folderByRole(a, 'inbox');
    if (f) app.view = { kind: 'folder', accountId: a.id, path: f.path };
  }
  bump();
  await refreshList();
  setTimeout(() => startIndex('search-worker.js'), 600);

  const refresh = debounce(() => refreshList(), 200);
  const older = debounce(() => { if (!app.hasMore || app.view.role === 'unread' || app.view.role === 'flagged') refreshList(); }, 2500);
  const counts = debounce(() => bump('folders'), 80);
  wireErrors();
  mail.on('messages', refresh);
  mail.on('older', older);
  mail.on('patch', (list, kind) => { applyPatch(list); if (kind === 'flags' && (app.view.role === 'flagged' || app.view.role === 'unread') && list.length > 1) refresh(); });
  mail.on('folders', counts);
  mail.on('status', counts);
  mail.on('index', debounce(() => { if (app.dialog && app.dialog.type === 'settings') bump('ui'); }, 700));
  onIndexState(debounce(() => { if (app.query) refreshList(); }, 300));
  mail.on('newmail', (acc, list) => {
    if (!getSettings().notify) return;
    const first = list[0];
    platform.notify(list.length === 1 ? (first.fromName || first.fromAddr) : `${list.length} nya brev`, list.length === 1 ? first.subject : `till ${acc.name || acc.email}`);
    if (getSettings().sound) beep();
  });

  if (s.surprise && s.lastSurprise) setTimeout(() => toast('Dagens tema: ' + themeById(getSettings().theme).name), 600);
  try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {}
  if (getSettings().checkOnStart) mail.syncAll(true);
  else for (const a of getAccounts()) if (!mail.getFolders(a.id).length) mail.fullSync(a);
  mail.startTimers();
  if (platform.onOpenUrl) platform.onOpenUrl((u) => import('./compose.js').then((c) => c.openComposer(c.mailtoDraft(u))));
  if (platform.onFocusSync) platform.onFocusSync(() => mail.refreshStale());
  if (platform.onBack) platform.onBack(() => {
    if (app.menu) { app.menu = null; bump(); return true; }
    if (app.dialog && app.dialog.back) { app.dialog.back(); return true; }
    if (app.dialog) { if (app.dialog.resolve) app.dialog.resolve(null); app.dialog = null; bump(); return true; }
    if (app.drawer) { app.drawer = false; bump(); return true; }
    if (app.mobileScreen === 'compose') { const c = document.querySelector('.composer'); if (c) c.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true; }
    if (app.multi) { clearSelection(); return true; }
    if (app.mobileScreen === 'message') { closeMessage(); return true; }
    if (app.query) { search(''); return true; }
    if (app.view.kind !== 'unified' || app.view.role !== 'inbox') { setView({ kind: 'unified', role: 'inbox' }); return true; }
    return false;
  });
}

function wireErrors() { mail.on('error', (m) => toast(m, { err: true })); }

function beep() {
  try {
    const c = new AudioContext();
    const o = c.createOscillator(); const g = c.createGain();
    o.frequency.value = 880; g.gain.value = 0.08;
    o.connect(g); g.connect(c.destination); o.start();
    o.frequency.setValueAtTime(1320, c.currentTime + 0.12);
    o.stop(c.currentTime + 0.25);
  } catch (e) {}
}

boot().catch((e) => {
  document.getElementById('root').innerHTML = '<pre style="padding:20px;color:#b00;white-space:pre-wrap">Noixerus E-post kunde inte starta:\n' + (e && e.stack || e) + '</pre>';
});
