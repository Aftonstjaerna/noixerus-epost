import { render } from 'preact';
import './styles.css';
import './chrome.css';
import './motion.css';
import { setPlatform, platform } from '../core/platform.js';
import { loadAccounts, getAccounts } from '../core/accounts.js';
import { mail } from '../core/mail.js';
import { store } from '../core/store.js';
import { getSettings, maybeSurprise, setSettings } from './settings.js';
import { App, StandaloneCompose, StandaloneMessage } from './app.jsx';
import { app, bump, refreshList, setView, toast } from './state.js';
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
  // Uppdateringsrutan och kontroll av nyare version (körs i bakgrunden)
  const updHost = document.createElement('div'); updHost.id = 'upd-host'; document.body.appendChild(updHost);
  render(<UpdateBar />, updHost);
  checkForUpdates();

  const params = new URLSearchParams(location.search);
  const composeId = params.get('compose');
  const messageKey = params.get('message');
  const root = document.getElementById('root');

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
  await Promise.all(getAccounts().map((a) => mail.loadFolders(a)));
  if (!composeId && !messageKey) startIndex('search-worker.js');

  const refresh = debounce(() => refreshList(), 250);
  mail.on('messages', refresh);
  mail.on('bodies', refresh);
  mail.on('flags', refresh);
  mail.on('folders', () => bump());
  mail.on('status', () => bump());
  mail.on('index', debounce(() => bump(), 400));
  onIndexState(debounce(() => { bump(); if (app.query) refreshList(); }, 300));
  mail.on('error', (m) => toast(m, { err: true }));
  mail.on('newmail', (acc, list) => {
    if (!getSettings().notify) return;
    const first = list[0];
    platform.notify(list.length === 1 ? (first.fromName || first.fromAddr) : `${list.length} nya brev`, list.length === 1 ? first.subject : `till ${acc.name || acc.email}`);
    if (getSettings().sound) beep();
  });

  if (composeId) {
    const d = await store.kvGet('compose.' + composeId);
    if (d) render(<StandaloneCompose draft={d} />, root);
    return;
  }
  if (messageKey) {
    render(<StandaloneMessage messageKey={messageKey} />, root);
    return;
  }

  let view = { kind: 'unified', role: 'inbox' };
  try { const v = JSON.parse(localStorage.getItem('noix.lastView') || 'null'); if (v) view = v; } catch (e) {}
  if (!getSettings().unifiedInbox && view.kind === 'unified') {
    const a = getAccounts()[0];
    const f = a && mail.folderByRole(a, 'inbox');
    if (f) view = { kind: 'folder', accountId: a.id, path: f.path };
  }
  app.view = view;
  window.__noix = { app, mail, bump, platform };
  render(<App />, root);
  await refreshList();
  if (s.surprise && s.lastSurprise) setTimeout(() => toast('Dagens tema: ' + themeById(getSettings().theme).name), 600);
  if (!getAccounts().length) { app.dialog = { type: 'account' }; bump(); }

  try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch (e) {}
  if (getSettings().checkOnStart) mail.syncAll(false).then(() => refreshList());
  else for (const a of getAccounts()) if (!mail.getFolders(a.id).length) mail.fullSync(a);
  mail.startTimers();
  if (platform.onOpenUrl) platform.onOpenUrl((u) => import('./compose.js').then((c) => c.openComposer(c.mailtoDraft(u))));
  if (platform.onFocusSync) platform.onFocusSync(() => mail.syncAll(true));
  if (platform.onBack) platform.onBack(() => {
    if (app.menu) { app.menu = null; bump(); return true; }
    if (app.dialog) { if (app.dialog.resolve) app.dialog.resolve(null); app.dialog = null; bump(); return true; }
    if (app.drawer) { app.drawer = false; bump(); return true; }
    if (app.mobileScreen === 'compose') { const c = document.querySelector('.composer'); if (c) c.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return true; }
    if (app.mobileScreen === 'message') { app.mobileScreen = 'list'; app.openKey = null; bump(); return true; }
    if (app.query) { app.query = ''; refreshList(); return true; }
    if (app.view.kind !== 'unified' || app.view.role !== 'inbox') { setView({ kind: 'unified', role: 'inbox' }); return true; }
    return false;
  });
}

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
  document.getElementById('root').innerHTML = '<pre style="padding:20px;color:#b00">Noixerus E-post kunde inte starta:\n' + (e && e.stack || e) + '</pre>';
});
