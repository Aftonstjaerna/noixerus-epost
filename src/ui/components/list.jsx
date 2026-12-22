// Meddelandelistan. Bara synliga rader finns i dokumentet, så den är lika snabb med 200 000 brev.
import { Component } from 'preact';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Icon } from '../icons.jsx';
import { app, bump, useApp, selectRow, openMenu, actions, viewTitle, refreshList, moveFocus, selectedMessages, openInPane, errToast, loadMore, setFilter, selectAll, clearSelection, openDialog, chromeScroll } from '../state.js';
import { getSettings, setSettings, COLUMNS, baseTextPx } from '../settings.js';
import { getAccount, getAccounts, isGmail } from '../../core/accounts.js';
import { mail, ROLE_NAMES } from '../../core/mail.js';
import { platform } from '../../core/platform.js';
import { fmtDate, fmtSize, colorFor, modKey, dayGroup, MOD } from '../util.js';
import { Avatar, Hl } from './common.jsx';
import { sidebarMode, setSidebarMode } from './sidebar.jsx';
import { replyDraft, openComposer, draftFromExisting } from '../compose.js';
import { swipeHandlers, SwipeBg, justSwiped } from './swipe.jsx';

const seen = (m) => m.flags.includes('\\Seen');
const isUnread = (m) => (m._thread ? m._unread : !seen(m));
const folderOf = (m) => mail.getFolders(m.accountId).find((x) => x.path === m.folder);

export function rowHeight(style, s) {
  const base = { compact: 0.84, normal: 1, roomy: 1.2 }[s.density] || 1;
  const fs = s.sizeList || baseTextPx(s, app.mobile);
  const lines = Number(s.snippetLines) || 0;
  if (style === 'table') return Math.round((fs * 1.55 + 7) * base);
  if (style === 'twoline') return Math.round((fs * 2.9 + 18) * base);
  if (style === 'mobile') return Math.round(fs * 1.4 * (2 + Math.max(1, lines)) + 26 * base);
  return Math.round(fs * 1.4 * (2 + lines) + 22 * base);
}

// ---------- Menyer ----------
export function moveMenuItems(msgs, copy = false) {
  const accs = getAccounts().filter((a) => a.enabled);
  const single = msgs.length && new Set(msgs.map((m) => m.accountId)).size === 1 ? msgs[0].accountId : null;
  const ordered = single ? [getAccount(single), ...accs.filter((a) => a.id !== single)] : accs;
  const items = [];
  for (const a of ordered) {
    if (!a) continue;
    items.push({ header: a.name || a.email });
    for (const f of mail.getFolders(a.id)) {
      if (f.noselect || (a.hiddenFolders || []).includes(f.path)) continue;
      items.push({ label: f.role ? ROLE_NAMES[f.role] : f.path, icon: 'folder', action: () => (copy ? actions.copyTo(msgs, a.id, f.path) : actions.moveTo(msgs, a.id, f.path)) });
    }
  }
  return items;
}

export const saveEml = async (m) => { try { const { raw } = await mail.openMessage(m); await platform.saveFile((m.subject || 'brev').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80) + '.eml', raw, 'message/rfc822'); } catch (e) { errToast(e); } };
export const showSource = async (m) => { try { const { raw } = await mail.openMessage(m); openDialog({ type: 'source', raw }); } catch (e) { errToast(e); } };
const canPop = () => platform.window && platform.window.openWindow && !app.mobile;
export const popOut = (m) => platform.window.openWindow({ message: m.key }, { width: 900, height: 700 });

export function messageMenu(e, m) {
  if (!app.selected.has(m.key)) selectRow(m.key, {});
  const msgs = selectedMessages();
  const one = msgs.length === 1 ? msgs[0] : null;
  const allRead = msgs.every(seen);
  const allFlag = msgs.every((x) => x.flags.includes('\\Flagged'));
  const acc = getAccount(m.accountId);
  const f = folderOf(m);
  openMenu(e, [
    one && f && f.role === 'drafts' && { label: 'Redigera utkast', icon: 'compose', action: () => draftFromExisting(one).then(openComposer).catch(errToast) },
    one && canPop() && { label: 'Öppna i nytt fönster', icon: 'window', action: () => popOut(one) },
    one && '-',
    one && { label: 'Svara', icon: 'reply', kb: MOD + 'R', action: () => replyDraft(one, 'reply').then(openComposer) },
    one && { label: 'Svara alla', icon: 'replyAll', kb: MOD + 'Shift+R', action: () => replyDraft(one, 'all').then(openComposer) },
    one && { label: 'Vidarebefordra', icon: 'forward', kb: MOD + 'L', action: () => replyDraft(one, 'forward').then(openComposer) },
    one && '-',
    { label: allRead ? 'Markera som oläst' : 'Markera som läst', icon: allRead ? 'unreadIc' : 'read', kb: 'U', action: () => actions.setRead(msgs, !allRead) },
    { label: allFlag ? 'Ta bort flagga' : 'Flagga', icon: 'flag', kb: 'S', action: () => actions.toggleFlag(msgs) },
    { label: 'Flytta till', icon: 'move', sub: () => moveMenuItems(msgs) },
    { label: 'Kopiera till', icon: 'folder', sub: () => moveMenuItems(msgs, true) },
    acc && isGmail(acc) && { label: 'Etiketter', icon: 'tag', sub: () => mail.getFolders(acc.id).filter((x) => !x.role && !x.noselect && x.path !== 'INBOX').map((x) => { const on = msgs.every((y) => (y.labels || []).includes(x.path)); return { label: x.path, check: on, action: () => mail.setLabels(msgs, on ? [] : [x.path], on ? [x.path] : []).catch(errToast) }; }) },
    '-',
    { label: 'Arkivera', icon: 'archive', kb: 'A', action: () => actions.archive(msgs) },
    { label: 'Skräppost', icon: 'junk', kb: 'J', action: () => actions.junk(msgs) },
    { label: 'Ta bort', icon: 'trash', kb: 'Del', action: () => actions.deleteSel(msgs) },
    { label: 'Radera för gott', kb: 'Shift+Del', action: () => actions.deleteSel(msgs, true) },
    one && '-',
    one && { label: 'Spara som .eml…', icon: 'save', action: () => saveEml(one) },
    one && { label: 'Visa källkod', icon: 'code', action: () => showSource(one) },
  ]);
}

export function sortMenu() {
  const s = getSettings();
  const set = (p) => { setSettings(p); bump(); refreshList(); };
  return [
    { header: 'Sortera efter' },
    ...[['date', 'Datum'], ['from', 'Avsändare'], ['subject', 'Ämne'], ['size', 'Storlek'], ['unread', 'Olästa först'], ['flag', 'Flaggade först']].map(([k, l]) => ({ label: l, check: s.sortBy === k, action: () => set({ sortBy: k, sortDir: k === 'from' || k === 'subject' ? 'asc' : 'desc' }) })),
    '-',
    { label: s.sortBy === 'date' ? 'Nyast först' : 'Fallande', check: s.sortDir !== 'asc', action: () => set({ sortDir: 'desc' }) },
    { label: s.sortBy === 'date' ? 'Äldst först' : 'Stigande', check: s.sortDir === 'asc', action: () => set({ sortDir: 'asc' }) },
    '-',
    { label: 'Gruppera i konversationer', check: !!s.threads, action: () => set({ threads: !s.threads }) },
    { label: 'Visa datumrubriker', check: s.groupDates !== false, action: () => set({ groupDates: s.groupDates === false }) },
  ];
}

// ---------- Tabell ----------
const widthsFor = (cw) => ({ ...Object.fromEntries(COLUMNS.map((c) => [c.id, c.width])), ...cw });

function Columns({ cols, s }) {
  const widths = widthsFor(s.colWidths);
  const sortClick = (id) => {
    if (id === 'labels') return;
    setSettings({ sortBy: id, sortDir: s.sortBy === id && s.sortDir === 'desc' ? 'asc' : 'desc' });
    bump(); refreshList();
  };
  const resize = (e, id) => {
    e.preventDefault(); e.stopPropagation();
    const sx = e.clientX, w0 = widths[id] || 100;
    const mv = (ev) => { setSettings({ colWidths: { ...getSettings().colWidths, [id]: Math.max(24, w0 + ev.clientX - sx) } }, { silent: true }); bump('list'); };
    const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); };
    document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
  };
  const colMenu = (e) => openMenu(e, COLUMNS.map((c) => ({ label: c.label, check: cols.includes(c.id), action: () => { const nc = cols.includes(c.id) ? cols.filter((x) => x !== c.id) : [...cols, c.id]; setSettings({ columns: COLUMNS.map((x) => x.id).filter((x) => nc.includes(x)) }); bump(); } })));
  return (
    <div class="colhead" onContextMenu={colMenu}>
      {cols.map((id) => {
        const c = COLUMNS.find((x) => x.id === id);
        if (!c) return null;
        const w = id === 'subject' ? null : widths[id];
        const label = id === 'flag' ? <Icon name="flag" size={13} /> : id === 'unread' ? '●' : id === 'att' ? <Icon name="attach" size={13} /> : c.label;
        return (
          <div key={id} style={w ? { width: w + 'px', flex: 'none' } : { flex: 1 }} onClick={() => sortClick(id)} title={c.label}>
            {label}{s.sortBy === id ? (s.sortDir === 'asc' ? ' ▲' : ' ▼') : ''}
            {!c.fixed && id !== 'subject' ? <span class="rs" onPointerDown={(e) => resize(e, id)} onClick={(e) => e.stopPropagation()} /> : null}
          </div>
        );
      })}
    </div>
  );
}

const Labels = ({ m, s }) => (s.showLabels && m.labels && m.labels.length ? <span class="lbls">{m.labels.slice(0, 3).map((l) => <span class="chip" style={{ background: colorFor(l).replace(')', ' / .2)') }}>{l}</span>)}</span> : null);
const stop = (fn) => (e) => { e.stopPropagation(); fn(e); };

function TableRow({ m, cols, s, widths }) {
  const acc = getAccount(m.accountId);
  const flagged = m.flags.includes('\\Flagged');
  return cols.map((id) => {
    const st = id !== 'subject' && widths[id] ? { width: widths[id] + 'px' } : null;
    switch (id) {
      case 'flag': return <div class={'c fx flagbtn' + (flagged ? ' on' : '')} style={st} onMouseDown={stop(() => {})} onClick={stop(() => actions.toggleFlag(m._thread || [m]))}><Icon name={flagged ? 'flagFill' : 'flag'} size={14} /></div>;
      case 'unread': return <div class="c fx" style={st} onMouseDown={stop(() => {})} onClick={stop(() => actions.setRead(m._thread || [m], isUnread(m)))}><div class="dotbtn" /></div>;
      case 'att': return <div class="c fx muted" style={st}>{m.hasAtt ? <Icon name="attach" size={14} /> : null}</div>;
      case 'from': return <div class="c from" style={st}><Hl text={m.fromName || m.fromAddr} terms={app.hl} /></div>;
      case 'to': return <div class="c" style={st}>{(m.to || []).map((a) => a.name || a.address).join(', ')}</div>;
      case 'subject': return <div class="c subject subj"><Hl text={m.subject || '(inget ämne)'} terms={app.hl} />{m._thread ? <span class="tcount">{m._thread.length}</span> : null}<Labels m={m} s={s} /></div>;
      case 'date': return <div class="c muted" style={st}>{fmtDate(m.date)}</div>;
      case 'size': return <div class="c muted" style={{ ...st, textAlign: 'right' }}>{fmtSize(m.size)}</div>;
      case 'account': return <div class="c muted" style={st}>{acc ? acc.name || acc.email : ''}</div>;
      case 'folder': { const f = folderOf(m); return <div class="c muted" style={st}>{f ? (f.role ? ROLE_NAMES[f.role] : f.name) : m.folder}</div>; }
      case 'labels': return <div class="c" style={st}>{(m.labels || []).map((l) => <span class="chip">{l}</span>)}</div>;
      default: return null;
    }
  });
}

// ---------- Kort (dator och mobil) ----------
function who(m) {
  const f = folderOf(m);
  if (f && (f.role === 'sent' || f.role === 'drafts')) {
    const t = m.to || [];
    return { text: 'Till: ' + (t.map((a) => a.name || a.address).join(', ') || '–'), name: t[0] && t[0].name, addr: t[0] && t[0].address };
  }
  return { text: m.fromName || m.fromAddr || '(okänd avsändare)', name: m.fromName, addr: m.fromAddr };
}

function CardRow({ m, s, style, picked }) {
  const mob = style === 'mobile';
  const acc = getAccount(m.accountId);
  const flagged = (m._thread || [m]).some((x) => x.flags.includes('\\Flagged'));
  const multiAcc = getAccounts().length > 1 && app.view.kind !== 'folder';
  const w = who(m);
  const lines = style === 'twoline' ? 0 : mob ? Math.max(1, Number(s.snippetLines) || 1) : Number(s.snippetLines) || 0;
  const msgs = m._thread || [m];
  const unread = isUnread(m);
  const Q = ({ icon, label, fn }) => <button title={label} aria-label={label} onMouseDown={stop(() => {})} onClick={stop(fn)}><Icon name={icon} size={16} /></button>;
  return (
    <>
      {s.showAccountColor && multiAcc && acc ? <div class="accbar" style={{ background: acc.color || colorFor(acc.email) }} /> : null}
      <div class={'unreaddot' + (unread ? '' : ' off')} />
      {picked ? <div class="avatar mcheck"><Icon name="check" size={20} /></div> : s.showAvatars && style !== 'twoline' ? <Avatar name={w.name} addr={w.addr} size={mob ? 42 : 36} /> : null}
      <div class="mcard">
        <div class="l1">
          <span class="from"><Hl text={w.text} terms={app.hl} /></span>
          {m._thread ? <span class="tcount">{m._thread.length}</span> : null}
          <span class="icons">
            {m.priority === 'high' ? <b class="prio">!</b> : null}
            {m.flags.includes('\\Answered') ? <Icon name="reply" size={14} /> : null}
            {m.hasAtt ? <Icon name="attach" size={14} /> : null}
            {flagged && !mob ? <Icon name="flagFill" size={14} className="on" /> : null}
          </span>
          <span class="dt">{fmtDate(m.date)}</span>
        </div>
        <div class="subj"><Hl text={m.subject || '(inget ämne)'} terms={app.hl} /><Labels m={m} s={s} /></div>
        {lines ? <div class="snip" style={{ WebkitLineClamp: lines }}><Hl text={(app.hl && m._excerpt) || m.snippet || ''} terms={app.hl} /></div> : null}
      </div>
      {mob ? <button class={'mstar' + (flagged ? ' on' : '')} aria-label={flagged ? 'Ta bort stjärna' : 'Stjärnmärk'} onPointerDown={(e) => e.stopPropagation()} onClick={stop(() => actions.toggleFlag(msgs))}><Icon name={flagged ? 'starFill' : 'star'} size={22} /></button> : (
        <div class="quick">
          <Q icon={unread ? 'read' : 'unreadIc'} label={unread ? 'Markera som läst' : 'Markera som oläst'} fn={() => actions.setRead(msgs, unread)} />
          <Q icon={flagged ? 'flagFill' : 'flag'} label={flagged ? 'Ta bort flagga' : 'Flagga'} fn={() => actions.toggleFlag(msgs)} />
          <Q icon="archive" label="Arkivera" fn={() => actions.archive(msgs)} />
          <Q icon="trash" label="Ta bort" fn={() => actions.deleteSel(msgs)} />
        </div>
      )}
    </>
  );
}

// Ritar om en rad bara när något som syns i den har ändrats
class Memo extends Component {
  shouldComponentUpdate(n) { const o = this.props; return n.m !== o.m || n.sig !== o.sig || n.s !== o.s || n.cols !== o.cols || n.style !== o.style || n.hl !== o.hl; }
  render({ as: R, ...p }) { return <R {...p} />; }
}

// ---------- Listan ----------
function layoutRows(rows, rh, hh) {
  const items = [];
  let top = 0, last = null;
  const now = new Date();
  for (let i = 0; i < rows.length; i++) {
    if (hh) {
      const g = dayGroup(rows[i].date, now);
      if (g !== last) { items.push({ h: g, top }); top += hh; last = g; }
    }
    items.push({ m: rows[i], i, top });
    top += rh;
  }
  return { items, total: top };
}
function firstVisible(items, y) {
  let a = 0, b = items.length;
  while (a < b) { const c = (a + b) >> 1; if (items[c].top < y) a = c + 1; else b = c; }
  return Math.max(0, a - 1);
}

export function toggleMulti(key) {
  const sel = new Set(app.selected);
  sel.has(key) ? sel.delete(key) : sel.add(key);
  app.selected = sel;
  app.multi = sel.size > 0;
  bump('list', 'ui');
}

const FILTERS = [[null, 'Alla'], ['unread', 'Olästa'], ['flagged', 'Flaggade'], ['att', 'Bilagor']];
export function FilterChips() {
  const role = app.view.role;
  return (
    <div class="chips" role="tablist" aria-label="Filter">
      {FILTERS.filter(([f]) => !f || f !== role).map(([f, l]) => (
        <button role="tab" aria-selected={app.filter === f} class={app.filter === f ? 'on' : ''} onClick={() => setFilter(f)}>{l}</button>
      ))}
    </div>
  );
}

function usePullToRefresh(scroller, ptr, on) {
  useEffect(() => {
    const el = scroller.current;
    if (!el || !on) return;
    let y0 = null, dy = 0, busy = false;
    const show = (d, spin) => {
      const p = ptr.current; if (!p) return;
      p.style.transition = spin === undefined ? 'none' : 'transform .25s, opacity .25s';
      p.style.transform = `translateY(${Math.min(90, d) - 50}px) rotate(${d * 3}deg)`;
      p.style.opacity = String(Math.min(1, d / 60));
      p.classList.toggle('spin', !!spin);
    };
    const ts = (e) => { if (busy || el.scrollTop > 0) { y0 = null; return; } y0 = e.touches[0].clientY; dy = 0; };
    const tm = (e) => { if (y0 == null) return; dy = (e.touches[0].clientY - y0) * 0.5; if (dy <= 0 || el.scrollTop > 0) { y0 = null; show(0); return; } show(dy); };
    const te = () => {
      if (y0 == null) return; y0 = null;
      if (dy > 60) { busy = true; show(70, true); actions.checkMail().finally(() => { busy = false; show(0, false); }); } else show(0, false);
    };
    const o = { passive: true };
    el.addEventListener('touchstart', ts, o); el.addEventListener('touchmove', tm, o); el.addEventListener('touchend', te, o);
    return () => { el.removeEventListener('touchstart', ts); el.removeEventListener('touchmove', tm); el.removeEventListener('touchend', te); };
  }, [on]);
}

export function MessageList({ style: paneStyle, listStyle, showHead = true, top }) {
  useApp('list');
  const s = getSettings();
  const style = listStyle || (app.eff && app.eff.listStyle) || 'cards';
  const mob = style === 'mobile';
  const rh = rowHeight(style, s);
  const rows = app.rows;
  const grouped = s.groupDates !== false && style !== 'table' && (s.sortBy || 'date') === 'date';
  const hh = grouped ? Math.round(baseTextPx(s, app.mobile) * 1.3 + (mob ? 18 : 14)) : 0;
  const { items, total } = useMemo(() => layoutRows(rows, rh, hh), [rows, rh, hh, new Date().getDate()]);
  const scroller = useRef(), inner = useRef(), ptr = useRef(), raf = useRef(0);
  const [win, setWin] = useState({ a: 0, b: 30 });
  usePullToRefresh(scroller, ptr, mob);

  // Vilka rader syns? Ändras i steg så att de flesta skrollhändelser inte ritar om något.
  const measure = () => {
    const el = scroller.current;
    if (!el) return;
    const y = el.scrollTop - (inner.current ? inner.current.offsetTop : 0);
    const a = Math.floor(Math.max(0, firstVisible(items, y) - 6) / 6) * 6;
    const b = Math.ceil((firstVisible(items, y + el.clientHeight) + 8) / 6) * 6;
    setWin((o) => (o.a === a && o.b === b ? o : { a, b }));
  };
  useLayoutEffect(measure, [items]);
  useEffect(() => { const ro = new ResizeObserver(measure); ro.observe(scroller.current); return () => ro.disconnect(); }, [items]);
  useLayoutEffect(() => { if (app.scrollTop && scroller.current) { app.scrollTop = false; scroller.current.scrollTop = 0; } });

  // håll markerad rad synlig vid tangentbordsnavigering
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || !app.focus || mob) return;
    const it = items.find((x) => x.m && x.m.key === app.focus);
    if (!it) return;
    const y = it.top + (inner.current ? inner.current.offsetTop : 0);
    const head = it.i === 0 ? hh : 0;
    if (y - head < el.scrollTop) el.scrollTop = y - head;
    else if (y + rh > el.scrollTop + el.clientHeight) el.scrollTop = y + rh - el.clientHeight;
  }, [app.focus]);

  const open = (m) => {
    const f = folderOf(m);
    if (f && f.role === 'drafts') { draftFromExisting(m).then(openComposer).catch(errToast); return true; }
    return false;
  };
  const openBig = (m) => { if (open(m)) return; if (app.eff && app.eff.layout === 'mdi') openMdiMessage(m); else if (canPop()) popOut(m); else openInPane(m.key); };
  const onKey = (e) => {
    if (/^(INPUT|BUTTON)$/.test(e.target.tagName)) return;
    const page = Math.max(1, Math.floor(scroller.current.clientHeight / rh) - 1);
    const d = { ArrowDown: 1, ArrowUp: -1, PageDown: page, PageUp: -page, Home: -1e9, End: 1e9 }[e.key];
    if (d) { e.preventDefault(); moveFocus(d, e.shiftKey); } else if (e.key === 'Enter' && app.focus) { const m = rows.find((x) => x.key === app.focus); if (m) openBig(m); } else if (e.key === 'a' && modKey(e)) { e.preventDefault(); selectAll(); }
  };
  const onScroll = (e) => {
    const el = e.currentTarget;
    if (!raf.current) raf.current = requestAnimationFrame(() => { raf.current = 0; measure(); });
    if (app.hasMore && el.scrollHeight - el.scrollTop - el.clientHeight < 1500) loadMore();
    if (mob) chromeScroll(el);
  };

  const widths = useMemo(() => widthsFor(s.colWidths), [s.colWidths]);
  const vis = items.slice(win.a, win.b);
  return (
    <div class={'pane listpane list-' + style} style={paneStyle}>
      {showHead ? <ListHead s={s} /> : null}
      {style === 'table' ? <Columns cols={s.columns} s={s} /> : null}
      {mob ? <div class="ptr" ref={ptr}><Icon name="refresh" size={22} /></div> : null}
      <div class="vlist" tabIndex={0} ref={scroller} onKeyDown={onKey} onScroll={onScroll} aria-label="Brev">
        {top}
        <div class="inner" ref={inner} style={{ height: total + 'px' }}>
          {vis.map((it) => {
            if (it.h) return <div key={'h' + it.h} class="lgroup" style={{ transform: `translateY(${it.top}px)`, height: hh + 'px' }}>{it.h}</div>;
            const { m } = it;
            const sel = app.selected.has(m.key);
            const st = { transform: `translateY(${it.top}px)`, height: rh + 'px' };
            const cls = (sel && !app.mobile ? ' sel' : '') + (isUnread(m) ? ' unread' : '');
            const sig = (m._v || 0) + '|' + m.flags.length + (isUnread(m) ? 'u' : '') + (m._thread ? m._thread.length : '') + (app.multi && sel ? 'p' : '');
            if (mob) {
              return (
                <div key={m.key} class={'mrow mob' + cls + (app.multi && sel ? ' msel' : '')} style={st} {...swipeHandlers(m)}
                  onClick={() => { if (justSwiped()) return; if (app.multi) return toggleMulti(m.key); if (!open(m)) selectRow(m.key, {}); }}
                  onContextMenu={(e) => { e.preventDefault(); if (!app.mobile) return messageMenu(e, m); if (!app.multi) app.selected = new Set(); toggleMulti(m.key); try { navigator.vibrate && navigator.vibrate(15); } catch (x) {} }}>
                  <SwipeBg />
                  <div class="swipe-fg"><Memo as={CardRow} m={m} s={s} style={style} sig={sig} hl={app.hl} picked={app.multi && sel} /></div>
                </div>
              );
            }
            return (
              <div key={m.key} class={'mrow' + cls + (it.i % 2 ? ' alt' : '')} style={st} draggable
                onDragStart={(e) => { if (!app.selected.has(m.key)) selectRow(m.key, {}); e.dataTransfer.setData('noix/keys', JSON.stringify([...app.selected])); e.dataTransfer.effectAllowed = 'copyMove'; }}
                onMouseDown={(e) => { if (e.button === 0) selectRow(m.key, e); }}
                onMouseEnter={() => hover(m)} onDblClick={() => openBig(m)} onContextMenu={(e) => messageMenu(e, m)}>
                <Memo as={style === 'table' ? TableRow : CardRow} m={m} s={s} style={style} sig={sig} hl={app.hl} cols={s.columns} widths={widths} />
              </div>
            );
          })}
        </div>
        {!rows.length ? <EmptyList /> : null}
      </div>
      {app.query ? <SearchFoot /> : null}
    </div>
  );
}

let hoverT = null;
function hover(m) { clearTimeout(hoverT); hoverT = setTimeout(() => mail.prefetch([m]), 150); }

function EmptyList() {
  if (!app.ready) return <div class="skel list">{[1, 2, 3, 4, 5].map((i) => <div class="row" key={i}><i class="circ" /><div style={{ flex: 1 }}><i class="s" /><i class="m" /></div></div>)}</div>;
  const role = app.view.role;
  const text = app.query ? 'Inga brev matchar sökningen.' : app.filter || role === 'unread' ? 'Inget här. Du är ikapp!' : 'Här är det tomt.';
  return (
    <div class="list-empty">
      <Icon name={app.query ? 'search' : 'check'} size={34} />
      <div>{text}</div>
      {app.filter ? <button class="btn small" onClick={() => setFilter(null)}>Visa alla brev</button> : null}
    </div>
  );
}

// Rubriken ovanför listan. När flera brev är markerade blir den en rad med åtgärder.
function ListHead({ s }) {
  const t = viewTitle();
  const title = typeof t === 'string' ? t : t.title;
  const msgs = app.selected.size > 1 ? selectedMessages() : null;
  if (msgs) {
    const read = msgs.every(seen);
    const B = ({ icon, label, fn }) => <button class="iconbtn" title={label} aria-label={label} onClick={fn}><Icon name={icon} size={18} /></button>;
    return (
      <div class="list-head picked">
        <button class="iconbtn" title="Avmarkera" onClick={clearSelection}><Icon name="close" size={18} /></button>
        <div class="ttl">{app.selected.size} markerade</div>
        <B icon={read ? 'unreadIc' : 'read'} label={read ? 'Markera som olästa' : 'Markera som lästa'} fn={() => actions.setRead(msgs, !read)} />
        <B icon="flag" label="Flagga" fn={() => actions.toggleFlag(msgs)} />
        <B icon="move" label="Flytta" fn={(e) => openMenu(e, moveMenuItems(msgs))} />
        <B icon="archive" label="Arkivera" fn={() => actions.archive(msgs)} />
        <B icon="trash" label="Ta bort" fn={() => actions.deleteSel(msgs)} />
      </div>
    );
  }
  let n = 0;
  if (!app.query) {
    if (app.view.kind === 'folder') { const f = mail.getFolders(app.view.accountId).find((x) => x.path === app.view.path); n = (f && f.unseen) || 0; } else if (app.view.role === 'inbox') for (const a of getAccounts()) { const f = a.unified !== false && mail.folderByRole(a, 'inbox'); if (f) n += f.unseen || 0; }
  }
  const sub = app.query ? `${app.rows.length} ${app.rows.length === 1 ? 'träff' : 'träffar'} för "${app.query}"` : [n ? `${n.toLocaleString('sv-SE')} ${n === 1 ? 'oläst' : 'olästa'}` : app.ready ? 'Inga olästa' : 'Läser in…', typeof t === 'string' ? '' : t.sub].filter(Boolean).join(' · ');
  return (
    <div class="list-top">
      <div class="list-head">
        {app.eff && app.eff.shell !== 'modern' && sidebarMode() === 'hidden' && app.eff.layout !== 'mdi' ? <button class="iconbtn" title={`Visa mapparna (${MOD}Shift+B)`} onClick={() => setSidebarMode('full')}><Icon name="menu" size={18} /></button> : null}
        <div class="lt"><div class="ttl">{app.query ? 'Sökresultat' : title}</div><div class="sub">{sub}</div></div>
        <button class="iconbtn" title="Sortera och gruppera" aria-label="Sortera och gruppera" onClick={(e) => openMenu(e, sortMenu())}><Icon name="filter" size={18} /></button>
      </div>
      <FilterChips />
    </div>
  );
}

function SearchFoot() {
  return (
    <div class="list-foot sfoot">
      <span style={{ flex: 1 }}>
        {app.searching ? <span class="srv"><Icon name="refresh" size={12} className="spin" /> Söker även på servern…</span> : app.serverHits ? `Servern gav ${app.serverHits.length} träffar` : app.searchInfo && !app.searchInfo.ready ? 'Sökindexet läses in…' : app.searchInfo ? `${app.searchInfo.ms} ms` : ''}
      </span>
      <button onClick={() => { app.searchAll = !app.searchAll; refreshList(); }}>{app.searchAll ? 'Bara i den här mappen' : 'Sök överallt'}</button>
      {!app.searching && !app.serverHits ? <button onClick={() => actions.serverSearch()}>Sök på servern</button> : null}
    </div>
  );
}

export function openMdiMessage(m) {
  const n = app.mdi.filter((w) => w.type === 'message').length;
  const ex = app.mdi.find((w) => w.type === 'message' && w.key === m.key);
  if (ex) { ex.z = Date.now(); bump(); return; }
  app.mdi = [...app.mdi, { id: 'msg-' + m.key, type: 'message', key: m.key, x: 120 + n * 26, y: 60 + n * 26, w: 620, h: 460, z: Date.now() }];
  bump();
}
