// Appens tillstånd och de åtgärder som komponenterna anropar.
// Ändringar meddelas per ämne ('list', 'folders', 'read', 'ui') så att bara berörda delar ritas om.
import { useLayoutEffect, useState } from 'preact/hooks';
import { mail, ROLE_NAMES } from '../core/mail.js';
import { store, boxKey } from '../core/store.js';
import { getAccounts, getAccount, isGmail } from '../core/accounts.js';
import { parseQuery, highlightTerms } from '../core/search.js';
import { searchIndex, setSearchContext } from '../core/searchclient.js';
import { platform } from '../core/platform.js';
import { getSettings, setSettings } from './settings.js';
import { threadify, normSubject } from './util.js';

const PAGE = 300;

export const app = {
  ready: false,      // databasen är öppnad och första listan läst
  view: { kind: 'unified', role: 'inbox' },
  filter: null,      // snabbfilter i listan: null | 'unread' | 'flagged' | 'att'
  limit: PAGE,       // hur många brev per mapp som läses in (ökas när man skrollar)
  hasMore: false,
  messages: [],      // brev i aktuell vy, sorterade
  rows: [],          // rader som visas (trådar => senaste brevet + _thread)
  selected: new Set(),
  focus: null,
  anchor: null,
  openKey: null,
  query: '',
  searchAll: true,
  serverHits: null,
  searching: false,
  searchInfo: null,
  hl: null,
  dialog: null,
  toasts: [],
  composers: [],
  mdi: [],
  mobileScreen: 'list',
  drawer: false,
  menu: null,        // {x, y, items}
  mobile: false,
  multi: false,      // flerval på mobil (långt tryck)
};

// ---------- Prenumerationer ----------
const subs = new Set();
let dirty = null;
export function bump(...topics) {
  if (!dirty) { dirty = new Set(); queueMicrotask(flush); }
  if (!topics.length) dirty.add('*');
  for (const t of topics) dirty.add(t);
}
function flush() {
  const d = dirty; dirty = null;
  for (const s of [...subs]) if (d.has('*') || !s.topics.length || s.topics.some((t) => d.has(t))) s.fn();
}
export function useApp(...topics) {
  const [, set] = useState(0);
  useLayoutEffect(() => {
    const s = { topics, fn: () => set((n) => n + 1) };
    subs.add(s);
    return () => subs.delete(s);
  }, []);
  return app;
}

// ---------- Meddelanden ----------
let toastId = 0;
export function dropToast(id) { app.toasts = app.toasts.filter((x) => x.id !== id); bump('toast'); }
export function toast(text, opts = {}) {
  // samma fel ska inte staplas på hög
  if (app.toasts.some((t) => t.text === text)) return;
  const t = { id: ++toastId, text, err: !!opts.err, action: opts.action };
  app.toasts = [...app.toasts.slice(-2), t];
  bump('toast');
  setTimeout(() => dropToast(t.id), opts.ms || (opts.err || opts.action ? 7000 : 3000));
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

// De senaste breven räcker när listan är sorterad på datum med nyast först. POP3 saknar stigande nummer.
function pagedView() {
  const s = getSettings();
  return (s.sortBy || 'date') === 'date' && s.sortDir !== 'asc';
}
const readBox = (acc, path, limit) => (pagedView() && acc.type !== 'pop3' ? store.getBoxTop(acc.id, path, limit) : store.getBox(acc.id, path));
const skipBoxes = (acc, roles) => new Set(mail.getFolders(acc.id).filter((f) => roles.includes(f.role)).map((f) => boxKey(acc.id, f.path)));

// Mapparna som ingår i en vy: [[konto, sökväg], ...]
function viewBoxes(v) {
  if (v.kind === 'folder') { const a = getAccount(v.accountId); return a ? [[a, v.path]] : []; }
  const accs = getAccounts().filter((a) => a.enabled && a.unified !== false);
  if (v.role === 'all') return accs.flatMap((a) => {
    const fs = mail.getFolders(a.id).filter((f) => !f.noselect && !EXCLUDE.has(f.role));
    const all = fs.find((f) => f.role === 'all');
    return (all ? [all] : fs).map((f) => [a, f.path]);
  });
  return accs.map((a) => [a, mail.folderByRole(a, v.role)]).filter(([, f]) => f).map(([a, f]) => [a, f.path]);
}

async function loadMessages(v, limit, filter) {
  if (v.kind === 'label') return dedupe((await store.getAccountMessages(v.accountId)).filter((m) => (m.labels || []).includes(v.label)));
  if (v.kind === 'unified' && (v.role === 'unread' || v.role === 'flagged')) {
    const out = [];
    for (const a of getAccounts().filter((x) => x.enabled && x.unified !== false)) out.push(...await store.marked(a.id, v.role === 'unread' ? 'u' : 'f', skipBoxes(a, ['trash', 'junk', 'sent', 'drafts'])));
    return dedupe(out);
  }
  const boxes = viewBoxes(v);
  let lists;
  if (filter === 'unread' || filter === 'flagged') {
    // hela mappen, inte bara det som råkar vara inläst
    const k = filter === 'unread' ? 'u' : 'f';
    lists = await Promise.all(boxes.map(async ([a, p]) => (await store.getMany((await store.boxMarks(a.id, p)).filter((x) => x[k]).map((x) => x.key))).filter(Boolean)));
  } else {
    lists = await Promise.all(boxes.map(([a, p]) => readBox(a, p, limit)));
    app.hasMore = pagedView() && lists.some((l) => l.length >= limit);
  }
  const out = lists.flat();
  return v.role === 'all' ? dedupe(out) : out;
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

let loadSeq = 0;
let serverTimer = null;
let prefetchTimer = null;
const passes = (m, f) => !f || (f === 'unread' ? !m.flags.includes('\\Seen') : f === 'flagged' ? m.flags.includes('\\Flagged') : m.hasAtt);

export async function refreshList() {
  const seq = ++loadSeq;
  const v = app.view, filter = app.filter;
  let list;
  if (app.query) {
    pushSearchContext();
    const r = await searchIndex(app.query, searchScope(v), 1500, () => { if (seq === loadSeq) refreshList(); });
    if (seq !== loadSeq) return;
    list = r.results;
    app.hasMore = false;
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
    app.hasMore = false;
    try { list = await loadMessages(v, app.limit, filter); } catch (e) { console.error('Kunde inte läsa listan: ' + e.message); list = []; }
    if (seq !== loadSeq) return;
  }
  if (filter) list = list.filter((m) => passes(m, filter));
  // Brevet man läser stannar i listan även om det just blivit läst
  const open = app.openKey && byKey.get(app.openKey);
  if (open && !app.query && (filter || v.role === 'unread' || v.role === 'flagged') && !list.some((m) => m.key === open.key) && !gone.has(open.key)) list.push(open);
  // Brev som är på väg bort (flyttas eller raderas) ska inte blinka till
  if (gone.size) list = list.filter((m) => !gone.has(m.key));
  setMessages(sortList(list));
  app.ready = true;
  bump('list');
  clearTimeout(prefetchTimer);
  if (!app.query) prefetchTimer = setTimeout(() => mail.prefetch(app.rows.slice(0, 8).map((r) => (r._thread ? r._thread[0] : r))), 900);
}

const byKey = new Map();   // nyckel -> brev i vyn
const gone = new Set();    // brev som tagits bort ur listan men där servern inte svarat än

function setMessages(list) {
  app.messages = list;
  byKey.clear();
  for (const m of list) byKey.set(m.key, m);
  if (getSettings().threads) {
    app.rows = sortList(threadify(list).map((g) => {
      g.sort((a, b) => b.date - a.date);
      return threadRow(g);
    }));
  } else app.rows = list;
  const keys = new Set(app.rows.map((m) => m.key));
  app.selected = new Set([...app.selected].filter((k) => keys.has(k)));
}
const threadRow = (g) => ({ ...g[0], _thread: g.length > 1 ? g : null, _unread: g.some((m) => !m.flags.includes('\\Seen')) });

// Uppdaterar enskilda brev i listan utan att läsa om den
export function applyPatch(list) {
  let hit = false;
  const touched = new Set();
  for (const { key, patch } of list) {
    const m = byKey.get(key);
    if (!m) continue;
    hit = true;
    Object.assign(m, patch);
    m._v = (m._v || 0) + 1;
    touched.add(key);
  }
  if (!hit) return;
  if (getSettings().threads) app.rows = app.rows.map((r) => (r._thread ? (r._thread.some((m) => touched.has(m.key)) ? { ...threadRow(r._thread), _v: (r._v || 0) + 1 } : r) : touched.has(r.key) ? { ...byKey.get(r.key), _unread: r._unread && !byKey.get(r.key).flags.includes('\\Seen') } : r));
  bump('list');
}

export async function setView(v, { keepSearch } = {}) {
  app.view = v;
  if (!keepSearch) { app.query = ''; app.serverHits = null; }
  app.selected = new Set();
  app.multi = false;
  app.focus = null;
  app.openKey = null;
  app.filter = null;
  app.mobileScreen = 'list';
  app.drawer = false;
  app.limit = PAGE;
  app.scrollTop = true;
  localStorage.setItem('noix.lastView', JSON.stringify(v));
  bump();
  await refreshList();
  if (v.kind === 'folder') {
    const acc = getAccount(v.accountId);
    if (acc) mail.syncBox(acc, v.path, { prio: 6 }).catch(() => {});
  }
}

export function setFilter(f) {
  app.filter = app.filter === f ? null : f;
  app.limit = PAGE;
  app.scrollTop = true;
  bump('list');
  return refreshList();
}

export function search(q) {
  app.query = q.trim();
  app.serverHits = null;
  app.scrollTop = true;
  bump('ui');
  return refreshList();
}

export function rowByKey(k) { return app.rows.find((m) => m.key === k) || byKey.get(k); }
export function selectedMessages() {
  if (!app.selected.size) return [];
  const out = [];
  for (const r of app.rows) if (app.selected.has(r.key)) out.push(...(r._thread || [r]));
  return out;
}

let readTimer = null;
export function selectRow(key, e = {}) {
  const idx = app.rows.findIndex((m) => m.key === key);
  if (idx < 0) return;
  const mod = e.ctrlKey || e.metaKey;
  if (e.shiftKey && app.anchor) {
    const a = app.rows.findIndex((m) => m.key === app.anchor);
    const [s, t] = a < idx ? [Math.max(0, a), idx] : [idx, a];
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
  bump('list', 'read');
}

export function openInPane(key) {
  const wasMobile = app.mobileScreen;
  app.openKey = key;
  clearTimeout(readTimer);
  const m = rowByKey(key);
  const delay = getSettings().markReadDelay;
  if (m && delay >= 0) {
    const ids = (m._thread || [m]).filter((x) => !x.flags.includes('\\Seen')).map((x) => x.key);
    // läs posterna på nytt när tiden gått ut, så att en gammal kopia aldrig används
    if (ids.length) readTimer = setTimeout(() => { if (app.openKey === key) mail.setFlag(ids.map((k) => byKey.get(k)).filter(Boolean), '\\Seen', true); }, delay * 1000);
  }
  if (app.mobile) app.mobileScreen = 'message';
  bump('list', 'read', ...(wasMobile !== app.mobileScreen ? ['ui'] : []));
}

export function closeMessage() { app.openKey = null; app.mobileScreen = 'list'; bump('list', 'read', 'ui'); }

let moreBusy = false;
export async function loadMore() {
  if (!app.hasMore || app.query || moreBusy) return;
  moreBusy = true;
  app.limit += PAGE;
  try { await refreshList(); } finally { moreBusy = false; }
}

export function moveFocus(delta, extend) {
  if (!app.rows.length) return;
  let i = app.rows.findIndex((m) => m.key === app.focus);
  i = Math.max(0, Math.min(app.rows.length - 1, (i < 0 ? -1 : i) + delta));
  if (app.hasMore && app.rows.length - i < 30) loadMore();
  selectRow(app.rows[i].key, { shiftKey: extend });
}

export function selectAll() { app.selected = new Set(app.rows.map((m) => m.key)); bump('list', 'read'); }
export function clearSelection() { app.selected = new Set(); app.multi = false; bump('list', 'read'); }

// Tar bort rader ur listan direkt och väljer nästa brev
function afterRemove(keys) {
  const s = getSettings();
  const ks = new Set(keys);
  const idx = app.rows.findIndex((m) => ks.has(m.key));
  for (const k of keys) gone.add(k);
  const openGone = ks.has(app.openKey);
  app.rows = app.rows.filter((m) => !ks.has(m.key));
  app.messages = app.messages.filter((m) => !ks.has(m.key));
  app.selected = new Set();
  app.multi = false;
  if (openGone || !app.openKey) {
    if (s.afterDelete !== 'list' && app.rows.length && idx >= 0 && openGone && !app.mobile) {
      const n = app.rows[Math.min(s.afterDelete === 'prev' ? Math.max(0, idx - 1) : idx, app.rows.length - 1)];
      app.selected = new Set([n.key]); app.focus = n.key; app.anchor = n.key; openInPane(n.key);
    } else { app.openKey = null; app.mobileScreen = 'list'; }
  }
  bump();
}

// Gemensamt för arkivera, flytta, skräppost och ta bort: raden försvinner direkt,
// servern får jobbet i bakgrunden och en ruta erbjuder Ångra.
async function away(msgs, fn, text) {
  if (!msgs.length) return;
  const keys = msgs.map((m) => m.key);
  const sel = msgs.length > 1 ? [...app.selected] : [];
  afterRemove([...new Set([...keys, ...sel.filter((k) => keys.includes(k) || rowInThread(k, keys))])]);
  const list = msgs.map((m) => ({ ...m }));
  let undo = null;
  try {
    undo = await fn(list);
    const n = msgs.length;
    toast(text(n), undo && undo.length ? { action: { label: 'Ångra', fn: () => mail.undo(undo).then(refreshList, errToast) } } : {});
  } catch (e) { errToast(e); }
  for (const k of keys) gone.delete(k);
  refreshList();
}
const rowInThread = (k, keys) => { const r = app.rows.find((x) => x.key === k); return !!(r && r._thread && r._thread.every((m) => keys.includes(m.key))); };
const many = (n, one, more) => (n === 1 ? one : more.replace('#', n));

// ---------- Åtgärder ----------
export const actions = {
  async deleteSel(msgs = selectedMessages(), permanent = false) {
    if (!msgs.length) return;
    const inTrash = msgs.every((m) => { const f = mail.getFolders(m.accountId).find((x) => x.path === m.folder); return f && f.role === 'trash'; });
    if ((getSettings().confirmDelete || permanent) && !(await confirmDlg(permanent || inTrash ? `Radera ${many(msgs.length, 'brevet', '# brev')} för gott? Det går inte att ångra.` : `Ta bort ${many(msgs.length, 'brevet', '# brev')}?`, permanent || inTrash ? 'Radera' : 'Ta bort', { danger: true }))) return;
    return away(msgs, (l) => mail.remove(l, permanent), (n) => (permanent || inTrash ? many(n, 'Brevet raderades', '# brev raderades') : many(n, 'Brevet ligger i papperskorgen', '# brev ligger i papperskorgen')));
  },
  archive: (msgs = selectedMessages()) => away(msgs, (l) => mail.move(l, 'archive'), (n) => many(n, 'Brevet arkiverades', '# brev arkiverades')),
  junk: (msgs = selectedMessages()) => away(msgs, (l) => mail.move(l, 'junk'), (n) => many(n, 'Flyttat till skräppost', '# brev flyttade till skräppost')),
  moveTo(msgs, accountId, path) {
    const f = mail.getFolders(accountId).find((x) => x.path === path);
    const nm = f ? (f.role ? ROLE_NAMES[f.role] : f.name) : path;
    return away(msgs, async (l) => {
      const other = l.filter((m) => m.accountId !== accountId);
      const undo = await mail.move(l.filter((m) => m.accountId === accountId), path);
      if (other.length) { await moveAcross(other, accountId, path); return null; }
      return undo;
    }, (n) => many(n, `Flyttat till ${nm}`, `# brev flyttade till ${nm}`));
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
    if (msgs.length) await mail.setFlag(msgs, flag, !msgs.every((m) => m.flags.includes(flag)));
  },
  async setRead(msgs = selectedMessages(), read = true) {
    if (!msgs.length) return;
    if (!read) clearTimeout(readTimer);
    await mail.setFlag(msgs, '\\Seen', read);
  },
  async checkMail() {
    app.checking = true; bump('folders');
    try {
      await mail.syncAll(true, true);
      const v = app.view;
      if (v.kind === 'folder') { const a = getAccount(v.accountId); if (a) await mail.syncBox(a, v.path, { prio: 7 }).catch(() => {}); }
    } finally { app.checking = false; bump('folders'); }
  },
  async serverSearch(quiet) {
    if (!app.query) return;
    const q0 = app.query;
    app.searching = true; bump('list');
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
export function openDialog(d) { app.dialog = d; bump('ui'); }
export function closeDialog() { app.dialog = null; bump('ui'); }
export function confirmDlg(text, okText = 'OK', opts = {}) {
  return new Promise((resolve) => openDialog({ type: 'confirm', text, okText, resolve, ...opts }));
}
export function promptDlg(text, value = '') {
  return new Promise((resolve) => openDialog({ type: 'prompt', text, value, resolve }));
}

export function openMenu(e, items, title) {
  e.preventDefault();
  e.stopPropagation();
  const r = !e.clientX && e.currentTarget && e.currentTarget.getBoundingClientRect ? e.currentTarget.getBoundingClientRect() : null;
  app.menu = { x: r ? r.left : e.clientX, y: r ? r.bottom : e.clientY, items, title };
  bump('menu');
}
export function closeMenu() { if (app.menu) { app.menu = null; bump('menu'); } }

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
