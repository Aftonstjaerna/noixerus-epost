// Global appstatus + åtgärder som komponenterna anropar.
import { useLayoutEffect, useState } from 'preact/hooks';
import { mail, ROLE_NAMES } from '../core/mail.js';
import { store } from '../core/store.js';
import { getAccounts, getAccount, isGmail } from '../core/accounts.js';
import { parseQuery, matches, highlightTerms } from '../core/search.js';
import { searchIndex, setSearchContext } from '../core/searchclient.js';
import { boxKey } from '../core/store.js';
import { platform } from '../core/platform.js';
import { getSettings, setSettings } from './settings.js';
import { threadify, normSubject } from './util.js';

export const app = {
  limit: 300,       // hur många brev per mapp som hämtas i listan (ökas vid scroll)
  hasMore: false,   // finns fler brev att visa i den här vyn
  view: { kind: 'unified', role: 'inbox' },
  messages: [],      // poster i aktuell vy (sorterade, ev. trådade)
  rows: [],          // rader som visas (trådar => första meddelandet + _thread)
  selected: new Set(),
  focus: null,       // nyckel
  anchor: null,
  openKey: null,
  query: '',
  searchAll: true,
  serverHits: null,
  searching: false,
  searchInfo: null,
  hl: null,
  loading: false,
  dialog: null,
  toasts: [],
  composers: [],     // inline/MDI-skrivfönster
  mdi: [],           // inre fönster i MDI-layout
  mobileScreen: 'list',
  drawer: false,
  menu: null,        // {x, y, items}
  mobile: false,
  multi: false,     // flerval på mobil (långt tryck)
  v: 0,
};

const subs = new Set();
export function bump() { app.v++; for (const f of subs) f(app.v); }
export function useApp() {
  const [, set] = useState(0);
  const seen = app.v;
  useLayoutEffect(() => {
    const f = (v) => set(v);
    subs.add(f);
    if (app.v !== seen) set(app.v);
    return () => subs.delete(f);
  }, []);
  return app;
}

// ---------- Meddelanden ----------
let toastId = 0;
export function toast(text, opts = {}) {
  const t = { id: ++toastId, text, err: !!opts.err, action: opts.action };
  app.toasts = [...app.toasts, t];
  bump();
  setTimeout(() => { app.toasts = app.toasts.filter((x) => x.id !== t.id); bump(); }, opts.ms || (opts.err ? 7000 : 3500));
}
export const errToast = (e) => toast(e && e.message ? e.message : String(e), { err: true });

// ---------- Vyer ----------
// Är alla konton helt nedladdade (så att servern inte behöver frågas)?
export function indexComplete() {
  return getAccounts().filter((a) => a.enabled && a.type !== 'pop3').every((a) => { const st = mail.indexStatus.get(a.id); return st && st.complete; });
}

export function viewTitle(v = app.view) {
  if (v.kind === 'unified') return { inbox: 'Alla inkorgar', unread: 'Olästa', flagged: 'Flaggade', drafts: 'Alla utkast', sent: 'Alla skickade', all: 'Alla brev' }[v.role] || 'Brev';
  if (v.kind === 'folder') {
    const acc = getAccount(v.accountId);
    const f = mail.getFolders(v.accountId).find((x) => x.path === v.path);
    const nm = f ? (f.role ? ROLE_NAMES[f.role] : f.name) : v.path;
    return { title: nm, sub: acc ? acc.name || acc.email : '' };
  }
  if (v.kind === 'label') return 'Etikett: ' + v.label;
  return 'Brev';
}

const EXCLUDE = new Set(['trash', 'junk']);

// Sidvis hämtning gäller när listan är sorterad på datum, nyast först. Då räcker de senaste breven.
function pagedView() {
  const s = getSettings();
  return (s.sortBy || 'date') === 'date' && s.sortDir !== 'asc';
}

async function loadMessages(v, limit) {
  const accs = getAccounts().filter((a) => a.enabled);
  const paged = pagedView();
  if (v.kind === 'folder') return paged ? store.getBoxTop(v.accountId, v.path, limit) : store.getBox(v.accountId, v.path);
  if (v.kind === 'label') {
    const all = await store.getAccountMessages(v.accountId);
    return dedupe(all.filter((m) => (m.labels || []).includes(v.label)));
  }
  if (v.kind === 'unified') {
    const s = getSettings();
    const useAccs = accs.filter((a) => a.unified !== false);
    if (['inbox', 'drafts', 'sent', 'all'].includes(v.role)) {
      const out = [];
      for (const a of useAccs) {
        const f = mail.folderByRole(a, v.role === 'all' ? 'inbox' : v.role);
        if (v.role === 'all') { out.push(...(await store.getAccountMessages(a.id)).filter((m) => !isRole(a, m.folder, EXCLUDE))); continue; }
        if (f) out.push(...(await (paged ? store.getBoxTop(a.id, f.path, limit) : store.getBox(a.id, f.path))));
      }
      return v.role === 'all' ? dedupe(out) : out;
    }
    const out = [];
    for (const a of useAccs) {
      const all = await store.getAccountMessages(a.id);
      for (const m of all) {
        if (isRole(a, m.folder, new Set(['trash', 'junk', 'sent', 'drafts']))) continue;
        if (v.role === 'unread' && !m.flags.includes('\\Seen')) out.push(m);
        if (v.role === 'flagged' && m.flags.includes('\\Flagged')) out.push(m);
      }
    }
    return dedupe(out);
  }
  return [];
}

function isRole(acc, path, roles) {
  const f = mail.getFolders(acc.id).find((x) => x.path === path);
  return !!(f && roles.has(f.role));
}

// Gmail visar samma brev i flera mappar – visa bara ett
function dedupe(list) {
  const seen = new Map();
  for (const m of list) {
    const k = m.accountId + '|' + (m.msgId || m.key);
    const prev = seen.get(k);
    if (!prev || (prev.folder !== 'INBOX' && m.folder === 'INBOX')) seen.set(k, m);
  }
  return [...seen.values()];
}

function sortList(list) {
  const s = getSettings();
  const dir = s.sortDir === 'asc' ? 1 : -1;
  const key = {
    date: (m) => m.date,
    from: (m) => (m.fromName || m.fromAddr || '').toLowerCase(),
    subject: (m) => normSubject(m.subject),
    size: (m) => m.size || 0,
    to: (m) => (m.toStr || '').toLowerCase(),
    account: (m) => m.accountId,
    folder: (m) => m.folder,
    flag: (m) => (m.flags.includes('\\Flagged') ? 1 : 0),
    unread: (m) => (m.flags.includes('\\Seen') ? 0 : 1),
    att: (m) => (m.hasAtt ? 1 : 0),
  }[s.sortBy] || ((m) => m.date);
  return list.sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * dir || (b.date - a.date); });
}

let loadSeq = 0;
// Vilka brevlådor en sökning i aktuell vy omfattar
function searchScope(v) {
  if (app.searchAll) return null;
  const accs = getAccounts().filter((a) => a.enabled);
  const boxesFor = (roles) => {
    const out = [];
    for (const a of accs) for (const f of mail.getFolders(a.id)) if (roles.includes(f.role)) out.push(boxKey(a.id, f.path));
    return out;
  };
  if (v.kind === 'folder') return { boxes: [boxKey(v.accountId, v.path)] };
  if (v.kind === 'unified') {
    if (['inbox', 'drafts', 'sent'].includes(v.role)) {
      const out = [];
      for (const a of accs.filter((x) => x.unified !== false)) { const f = mail.folderByRole(a, v.role); if (f) out.push(boxKey(a.id, f.path)); }
      return { boxes: out };
    }
    if (v.role === 'all') return { exclude: boxesFor(['trash', 'junk']) };
    return { flag: v.role, exclude: boxesFor(['trash', 'junk', 'sent', 'drafts']) };
  }
  return null;
}

let lastCtxJson = '';
function pushSearchContext() {
  const accounts = {}, folders = {};
  for (const a of getAccounts()) {
    accounts[a.id] = (a.name || '') + ' ' + a.email;
    for (const f of mail.getFolders(a.id)) folders[boxKey(a.id, f.path)] = (f.role ? ROLE_NAMES[f.role] + ' ' : '') + f.name;
  }
  const j = JSON.stringify({ accounts, folders });
  if (j !== lastCtxJson) { lastCtxJson = j; setSearchContext({ accounts, folders }); }
}

let serverTimer = null;
// Efter att ett brev lästs eller stjärnmärkts behövs bara listan läsas om i filtrerade vyer (olästa/flaggade)
export function refreshAfterFlag() {
  const v = app.view;
  if (v.kind === 'unified' && (v.role === 'unread' || v.role === 'flagged')) return refreshList();
  bump();
}

export async function refreshList() {
  const seq = ++loadSeq;
  const v = app.view;
  let list;
  if (app.query) {
    pushSearchContext();
    const r = await searchIndex(app.query, searchScope(v), 1500, () => { if (seq === loadSeq) refreshList(); });
    if (seq !== loadSeq) return;
    list = r.results;
    app.searchInfo = { total: r.total, ms: r.ms, indexed: r.indexed, ready: r.ready };
    app.hl = highlightTerms(parseQuery(app.query));
    if (app.serverHits) {
      const have = new Set(list.map((m) => m.key));
      for (const h of app.serverHits) if (!have.has(h.key)) list.push(h);
    }
    // sök automatiskt även på servern i brev som inte är nedladdade än
    clearTimeout(serverTimer);
    if (getSettings().autoServerSearch !== false && !app.serverHits && app.query.length >= 3 && !indexComplete()) {
      const q = app.query;
      serverTimer = setTimeout(() => { if (app.query === q) actions.serverSearch(true); }, 900);
    }
  } else {
    app.hl = null;
    try { list = await loadMessages(v, app.limit); } catch (e) { list = []; }
    if (seq !== loadSeq) return;
    // sidvis: om vi fick fullt antal finns troligen fler brev
    app.hasMore = pagedView() && (v.kind === 'folder' || ['inbox', 'drafts', 'sent'].includes(v.role)) && list.length >= app.limit;
  }
  sortList(list);
  app.messages = list;
  if (getSettings().threads) {
    const groups = threadify(list);
    const rows = groups.map((g) => {
      g.sort((a, b) => b.date - a.date);
      const head = g[0];
      return { ...head, _thread: g.length > 1 ? g : null, _unreadInThread: g.some((m) => !m.flags.includes('\\Seen')) };
    });
    app.rows = sortList(rows);
  } else app.rows = list;
  // behåll markering om möjligt
  const keys = new Set(app.rows.map((m) => m.key));
  app.selected = new Set([...app.selected].filter((k) => keys.has(k)));
  bump();
  // förhämta de översta breven i listan i bakgrunden så att de öppnas direkt
  clearTimeout(prefetchTimer);
  if (!app.query) prefetchTimer = setTimeout(() => {
    const top = [];
    for (const r of app.rows.slice(0, 12)) top.push(...(r._thread ? r._thread.slice(-2) : [r]));
    mail.prefetch(top);
  }, 700);
}
let prefetchTimer = null;

export async function setView(v, { keepSearch } = {}) {
  app.view = v;
  if (!keepSearch) { app.query = ''; app.serverHits = null; }
  app.selected = new Set();
  app.multi = false;
  app.focus = null;
  app.openKey = null;
  app.mobileScreen = 'list';
  app.drawer = false;
  app.limit = 300;
  localStorage.setItem('noix.lastView', JSON.stringify(v));
  await refreshList();
  // synka mappen i bakgrunden
  if (v.kind === 'folder') {
    const acc = getAccount(v.accountId);
    if (acc) mail.syncBox(acc, v.path).catch(() => {});
  }
}

export function rowByKey(k) { return app.rows.find((m) => m.key === k) || app.messages.find((m) => m.key === k); }
export function selectedMessages() {
  const out = [];
  for (const k of app.selected) {
    const r = rowByKey(k);
    if (!r) continue;
    if (r._thread) out.push(...r._thread); else out.push(r);
  }
  return out;
}

let readTimer = null;
export function selectRow(key, e = {}) {
  const idx = app.rows.findIndex((m) => m.key === key);
  if (idx < 0) return;
  const mod = e.ctrlKey || e.metaKey;
  if (e.shiftKey && app.anchor) {
    const a = app.rows.findIndex((m) => m.key === app.anchor);
    const [s, t] = a < idx ? [a, idx] : [idx, a];
    app.selected = new Set(app.rows.slice(s, t + 1).map((m) => m.key));
  } else if (mod) {
    const s = new Set(app.selected);
    s.has(key) ? s.delete(key) : s.add(key);
    app.selected = s;
    app.anchor = key;
  } else {
    app.selected = new Set([key]);
    app.anchor = key;
  }
  app.focus = key;
  if (app.selected.size === 1 && !e.shiftKey && !mod) openInPane(key);
  bump();
}

export function openInPane(key) {
  app.openKey = key;
  clearTimeout(readTimer);
  const m = rowByKey(key);
  const delay = getSettings().markReadDelay;
  if (m && delay >= 0) {
    const targets = (m._thread || [m]).filter((x) => !x.flags.includes('\\Seen'));
    if (targets.length) readTimer = setTimeout(() => { if (app.openKey === key) mail.setFlag(targets, '\\Seen', true).then(() => refreshAfterFlag()); }, delay * 1000);
  }
  if (app.mobile) app.mobileScreen = 'message';
  bump();
}

let moreBusy = false;
// Hämtar fler brev i listan (anropas när användaren scrollar eller flyttar sig nära slutet)
export async function loadMore() {
  if (!app.hasMore || app.query || moreBusy) return;
  moreBusy = true;
  app.limit += 300;
  try { await refreshList(); } finally { moreBusy = false; }
}

export function moveFocus(delta, extend) {
  if (!app.rows.length) return;
  let i = app.rows.findIndex((m) => m.key === app.focus);
  i = Math.max(0, Math.min(app.rows.length - 1, (i < 0 ? -1 : i) + delta));
  if (app.hasMore && app.rows.length - i < 30) loadMore();
  selectRow(app.rows[i].key, { shiftKey: extend });
}

export function selectAll() {
  app.selected = new Set(app.rows.map((m) => m.key));
  bump();
}

// Efter borttagning/flytt: välj nästa
function afterRemove(keys) {
  const s = getSettings();
  const idx = app.rows.findIndex((m) => keys.includes(m.key));
  app.rows = app.rows.filter((m) => !keys.includes(m.key));
  app.messages = app.messages.filter((m) => !keys.includes(m.key));
  app.selected = new Set();
  app.multi = false;
  if (s.afterDelete !== 'list' && app.rows.length && idx >= 0 && !app.mobile) {
    const n = app.rows[Math.min(s.afterDelete === 'prev' ? Math.max(0, idx - 1) : idx, app.rows.length - 1)];
    app.selected = new Set([n.key]); app.focus = n.key; app.anchor = n.key; openInPane(n.key);
  } else { app.openKey = null; app.mobileScreen = 'list'; }
  bump();
}

// ---------- Åtgärder ----------
export const actions = {
  async deleteSel(msgs = selectedMessages(), permanent = false) {
    if (!msgs.length) return;
    if (getSettings().confirmDelete && !(await confirmDlg(`Ta bort ${msgs.length} brev?`))) return;
    const keys = msgs.map((m) => m.key);
    afterRemove([...app.selected, ...keys]);
    try { await mail.remove(msgs, permanent); } catch (e) { errToast(e); }
    refreshList();
  },
  async archive(msgs = selectedMessages()) {
    if (!msgs.length) return;
    afterRemove([...app.selected, ...msgs.map((m) => m.key)]);
    try { await mail.move(msgs, 'archive'); toast(msgs.length + ' brev arkiverade'); } catch (e) { errToast(e); }
    refreshList();
  },
  async junk(msgs = selectedMessages()) {
    if (!msgs.length) return;
    afterRemove([...app.selected, ...msgs.map((m) => m.key)]);
    try { await mail.move(msgs, 'junk'); toast('Flyttat till skräppost'); } catch (e) { errToast(e); }
    refreshList();
  },
  async moveTo(msgs, accountId, path) {
    if (!msgs.length) return;
    afterRemove([...app.selected, ...msgs.map((m) => m.key)]);
    try {
      const same = msgs.filter((m) => m.accountId === accountId);
      const other = msgs.filter((m) => m.accountId !== accountId);
      if (same.length) await mail.move(same, path);
      if (other.length) await moveAcross(other, accountId, path);
      toast(`${msgs.length} brev flyttade`);
    } catch (e) { errToast(e); }
    refreshList();
  },
  async copyTo(msgs, accountId, path) {
    try {
      const same = msgs.filter((m) => m.accountId === accountId);
      if (same.length) await mail.copy(same, path);
      const other = msgs.filter((m) => m.accountId !== accountId);
      if (other.length) await moveAcross(other, accountId, path, true);
      toast(`${msgs.length} brev kopierade`);
    } catch (e) { errToast(e); }
  },
  async toggleFlag(msgs = selectedMessages(), flag = '\\Flagged') {
    if (!msgs.length) return;
    const on = !msgs.every((m) => m.flags.includes(flag));
    await mail.setFlag(msgs, flag, on);
    refreshAfterFlag();
  },
  async setRead(msgs = selectedMessages(), read = true) {
    if (!msgs.length) return;
    await mail.setFlag(msgs, '\\Seen', read);
    if (!read) clearTimeout(readTimer);
    refreshAfterFlag();
  },
  async checkMail() {
    toast('Hämtar post…', { ms: 1500 });
    await mail.syncAll(true, true);
    const v = app.view;
    if (v.kind === 'folder') { const a = getAccount(v.accountId); if (a) await mail.syncBox(a, v.path).catch(() => {}); }
    refreshList();
  },
  async serverSearch(quiet) {
    if (!app.query) return;
    const q0 = app.query;
    app.searching = true; bump();
    const hits = [];
    try {
      const targets = [];
      if (app.view.kind === 'folder' && !app.searchAll) targets.push([getAccount(app.view.accountId), app.view.path]);
      else for (const a of getAccounts().filter((x) => x.enabled && x.type !== 'pop3')) {
        const f = (isGmail(a) && mail.folderByRole(a, 'all')) || mail.folderByRole(a, 'inbox');
        if (f) targets.push([a, f.path]);
      }
      for (const [a, p] of targets) hits.push(...(await mail.serverSearch(a, p, q0).catch((e) => { if (!quiet) errToast(e); return []; })));
      if (app.query !== q0) return;
      app.serverHits = hits;
      if (!quiet) toast(`Servern hittade ${hits.length} brev`);
    } finally { app.searching = false; }
    refreshList();
  },
};

// Flytta/kopiera mellan konton: hämta råbrevet och lägg in det i målkontot
async function moveAcross(msgs, accountId, path, keep = false) {
  const dest = getAccount(accountId);
  for (const m of msgs) {
    const { raw } = await mail.openMessage(m);
    if (dest.type === 'pop3') {
      const r = await mail.localRecord(dest, path, 'l' + Date.now() + Math.random().toString(36).slice(2, 6), raw, m.flags);
      await store.putMessages([r]);
    } else {
      await mail.lock(dest.id, () => mail.withImap(dest, (c) => c.append(path, raw, m.flags.filter((f) => f.startsWith('\\') && f !== '\\Recent'))));
    }
  }
  if (!keep) await mail.remove(msgs, true);
  if (dest.type !== 'pop3') mail.syncBox(dest, path, { bodies: false }).catch(() => {});
}

// ---------- Dialoghjälp ----------
export function openDialog(d) { app.dialog = d; bump(); }
export function closeDialog() { app.dialog = null; bump(); }
export function confirmDlg(text, okText = 'OK') {
  return new Promise((resolve) => openDialog({ type: 'confirm', text, okText, resolve }));
}
export function promptDlg(text, value = '') {
  return new Promise((resolve) => openDialog({ type: 'prompt', text, value, resolve }));
}

export function openMenu(e, items) {
  e.preventDefault();
  e.stopPropagation();
  app.menu = { x: e.clientX, y: e.clientY, items };
  bump();
}
export function closeMenu() { if (app.menu) { app.menu = null; bump(); } }

export function setSetting(patch) {
  // mjuk övertoning när temat byts
  if (patch.theme && patch.theme !== getSettings().theme && document.startViewTransition && getSettings().motion !== 'off') {
    document.startViewTransition(() => { setSettings(patch); if (app.applyThemeNow) app.applyThemeNow(); bump(); });
    return;
  }
  setSettings(patch);
  bump();
}

// ---------- Mobil: statusraden döljs när man skrollar nedåt och kommer tillbaka uppåt ----------
let immersive = false;
let lastToggle = 0;
const scrollMemo = new WeakMap();
export function setImmersive(on) {
  if (!app.mobile) return;
  const s = getSettings();
  if (s.barMode !== 'auto') on = false;
  if (on === immersive) return;
  immersive = on;
  lastToggle = Date.now();
  document.documentElement.classList.toggle('immersive', on);
  if (platform.setFullscreen) platform.setFullscreen(on || s.barMode === 'hidden');
}
export function chromeScroll(el) {
  if (!app.mobile || !el) return;
  const top = el.scrollTop;
  if (!scrollMemo.has(el)) { scrollMemo.set(el, top); return; }
  const last = scrollMemo.get(el);
  if (top < 24) { setImmersive(false); scrollMemo.set(el, top); return; }
  if (Math.abs(top - last) < 14) return;
  if (Date.now() - lastToggle < 400) { scrollMemo.set(el, top); return; }
  scrollMemo.set(el, top);
  setImmersive(top > last);
}
