import { useEffect, useRef, useState } from 'preact/hooks';
import { Component } from 'preact';
import { Icon } from '../icons.jsx';
import { app, bump, selectRow, openMenu, actions, viewTitle, refreshList, moveFocus, selectedMessages, openInPane, errToast, loadMore } from '../state.js';
import { chromeScroll } from '../state.js';
import { getSettings, setSettings, COLUMNS, baseTextPx } from '../settings.js';
import { getAccount, getAccounts, isGmail } from '../../core/accounts.js';
import { mail, ROLE_NAMES } from '../../core/mail.js';
let hoverT = null;
// lägg till förhämtning vid första beröring utan att ta bort svephanteringen
function withPrefetch(h, m) {
  const pd = h.onPointerDown, ts = h.onTouchStart;
  const pre = () => mail.prefetch(m._thread || [m]);
  return { ...h, onPointerDown: (e) => { pre(); if (pd) return pd(e); }, ...(ts ? { onTouchStart: (e) => { pre(); return ts(e); } } : {}) };
}
import { platform } from '../../core/platform.js';
import { fmtDate, fmtSize, colorFor, modKey } from '../util.js';
import { Avatar, Hl } from './common.jsx';
import { sidebarMode, setSidebarMode } from './sidebar.jsx';
import { replyDraft, openComposer, draftFromExisting } from '../compose.js';

export function rowHeight(style, s) {
  const base = { compact: 0.82, normal: 1, roomy: 1.22 }[s.density] || 1;
  const fs = s.sizeList || baseTextPx(s, app.mobile);
  if (style === 'table') return Math.round((fs * 1.55 + 6) * base);
  if (style === 'mobile') { const f = s.sizeList || baseTextPx(s, true); return Math.round((f * 1.38 * (2 + Math.max(1, s.snippetLines || 1)) + 30) * base); }
  if (style === 'twoline') return Math.round((fs * 3.1 + 14) * base);
  const lines = s.snippetLines || 0;
  return Math.round((fs * (2.75 + lines * 1.33) + 20) * base);
}

// Visa textutdrag runt första sökträffen i stället för brevets början
function snippetAround(m) {
  return m._excerpt || m.snippet || '';
}

export function moveMenuItems(msgs, copy = false) {
  const accs = getAccounts().filter((a) => a.enabled);
  const single = new Set(msgs.map((m) => m.accountId)).size === 1 ? msgs[0].accountId : null;
  const ordered = single ? [getAccount(single), ...accs.filter((a) => a.id !== single)] : accs;
  const items = [];
  for (const a of ordered) {
    if (!a) continue;
    items.push({ header: a.name || a.email });
    for (const f of mail.getFolders(a.id)) {
      if (f.noselect || (a.hiddenFolders || []).includes(f.path)) continue;
      items.push({ label: (f.role ? ROLE_NAMES[f.role] : f.path), icon: 'folder', action: () => (copy ? actions.copyTo(msgs, a.id, f.path) : actions.moveTo(msgs, a.id, f.path)) });
    }
  }
  return items;
}

export function messageMenu(e, m) {
  if (!app.selected.has(m.key)) selectRow(m.key, {});
  const msgs = selectedMessages();
  const one = msgs.length === 1 ? msgs[0] : null;
  const allRead = msgs.every((x) => x.flags.includes('\\Seen'));
  const allFlag = msgs.every((x) => x.flags.includes('\\Flagged'));
  const acc = getAccount(m.accountId);
  const fobj = mail.getFolders(m.accountId).find((f) => f.path === m.folder);
  openMenu(e, [
    one && fobj && fobj.role === 'drafts' && { label: 'Redigera utkast', icon: 'compose', action: () => draftFromExisting(one).then(openComposer).catch(errToast) },
    one && platform.window && platform.window.openWindow && { label: 'Öppna i nytt fönster', icon: 'window', action: () => platform.window.openWindow({ message: one.key }, { width: 900, height: 700 }) },
    one && '-',
    one && { label: 'Svara', icon: 'reply', kb: 'Ctrl+R', action: () => replyDraft(one, 'reply').then(openComposer) },
    one && { label: 'Svara alla', icon: 'replyAll', kb: 'Ctrl+Shift+R', action: () => replyDraft(one, 'all').then(openComposer) },
    one && { label: 'Vidarebefordra', icon: 'forward', kb: 'Ctrl+L', action: () => replyDraft(one, 'forward').then(openComposer) },
    '-',
    { label: allRead ? 'Markera som oläst' : 'Markera som läst', icon: allRead ? 'unreadIc' : 'read', action: () => actions.setRead(msgs, !allRead) },
    { label: allFlag ? 'Ta bort flagga' : 'Flagga', icon: 'flag', action: () => actions.toggleFlag(msgs) },
    { label: 'Flytta till', icon: 'move', sub: () => moveMenuItems(msgs) },
    { label: 'Kopiera till', icon: 'folder', sub: () => moveMenuItems(msgs, true) },
    acc && isGmail(acc) && { label: 'Etiketter', icon: 'tag', sub: () => mail.getFolders(acc.id).filter((f) => !f.role && !f.noselect && f.path !== 'INBOX').map((f) => ({ label: f.path, check: msgs.every((x) => (x.labels || []).includes(f.path)), action: () => { const on = msgs.every((x) => (x.labels || []).includes(f.path)); mail.setLabels(msgs, on ? [] : [f.path], on ? [f.path] : []).then(refreshList).catch(errToast); } })) },
    '-',
    { label: 'Arkivera', icon: 'archive', action: () => actions.archive(msgs) },
    { label: 'Skräppost', icon: 'junk', action: () => actions.junk(msgs) },
    { label: 'Ta bort', icon: 'trash', kb: 'Del', action: () => actions.deleteSel(msgs) },
    { label: 'Radera för gott', action: () => actions.deleteSel(msgs, true) },
    one && '-',
    one && { label: 'Spara som .eml…', icon: 'save', action: async () => { const { raw } = await mail.openMessage(one); platform.saveFile((one.subject || 'brev').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80) + '.eml', raw, 'message/rfc822'); } },
    one && { label: 'Visa källkod', icon: 'code', action: async () => { const { raw } = await mail.openMessage(one); app.dialog = { type: 'source', raw }; bump(); } },
  ]);
}

function Columns({ cols, s }) {
  const widths = colWidthsFor(s.colWidths);
  const sortClick = (id) => {
    const by = { from: 'from', to: 'to', subject: 'subject', date: 'date', size: 'size', account: 'account', folder: 'folder', flag: 'flag', unread: 'unread', att: 'att' }[id];
    if (!by) return;
    setSettings({ sortBy: by, sortDir: s.sortBy === by && s.sortDir === 'desc' ? 'asc' : 'desc' });
    refreshList();
  };
  const resize = (e, id) => {
    e.preventDefault(); e.stopPropagation();
    const sx = e.clientX, w0 = widths[id] || 100;
    const mv = (ev) => { setSettings({ colWidths: { ...getSettings().colWidths, [id]: Math.max(24, w0 + ev.clientX - sx) } }, { silent: true }); bump(); };
    const up = () => { document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); setSettings({}); };
    document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up);
  };
  const colMenu = (e) => openMenu(e, COLUMNS.map((c) => ({ label: c.label, check: cols.includes(c.id), action: () => { const nc = cols.includes(c.id) ? cols.filter((x) => x !== c.id) : [...cols, c.id]; setSettings({ columns: COLUMNS.map((x) => x.id).filter((x) => nc.includes(x)) }); bump(); } })));
  return (
    <div class="colhead" onContextMenu={colMenu}>
      {cols.map((id) => {
        const c = COLUMNS.find((x) => x.id === id);
        if (!c) return null;
        const w = id === 'subject' ? null : widths[id];
        const arrow = s.sortBy === id ? (s.sortDir === 'asc' ? ' ▲' : ' ▼') : '';
        const label = id === 'flag' ? <Icon name="flag" size={13} /> : id === 'unread' ? '●' : id === 'att' ? <Icon name="attach" size={13} /> : c.label;
        return (
          <div key={id} style={w ? { width: w + 'px', flex: 'none' } : { flex: 1 }} onClick={() => sortClick(id)} title={c.label}>
            {label}{arrow}
            {!c.fixed && id !== 'subject' ? <span class="rs" onPointerDown={(e) => resize(e, id)} onClick={(e) => e.stopPropagation()} /> : null}
          </div>
        );
      })}
    </div>
  );
}

function TableRow({ m, cols, s, widths, hl }) {
  const acc = getAccount(m.accountId);
  const flagged = m.flags.includes('\\Flagged');
  return cols.map((id) => {
    const w = id === 'subject' ? null : widths[id];
    const st = w ? { width: w + 'px' } : null;
    switch (id) {
      case 'flag': return <div class={'c fx flagbtn' + (flagged ? ' on' : '')} style={st} onClick={(e) => { e.stopPropagation(); actions.toggleFlag(m._thread || [m]); }}><Icon name={flagged ? 'flagFill' : 'flag'} size={14} /></div>;
      case 'unread': return <div class="c fx" style={st} onClick={(e) => { e.stopPropagation(); actions.setRead(m._thread || [m], !m.flags.includes('\\Seen')); }}><div class="dotbtn" /></div>;
      case 'att': return <div class="c fx muted" style={st}>{m.hasAtt ? <Icon name="attach" size={14} /> : null}</div>;
      case 'from': return <div class="c from" style={st}><Hl text={m.fromName || m.fromAddr} terms={app.hl} /></div>;
      case 'to': return <div class="c" style={st}>{(m.to || []).map((a) => a.name || a.address).join(', ')}</div>;
      case 'subject': return <div class="c subject subj"><Hl text={m.subject || '(inget ämne)'} terms={app.hl} />{m._thread ? <span class="tcount">{m._thread.length}</span> : null}{s.showLabels && m.labels && m.labels.length ? <span style={{ marginLeft: '6px' }}>{m.labels.slice(0, 3).map((l) => <span class="chip" style={{ background: colorFor(l) + '33' }}>{l}</span>)}</span> : null}</div>;
      case 'date': return <div class="c muted" style={st}>{fmtDate(m.date)}</div>;
      case 'size': return <div class="c muted" style={{ ...st, textAlign: 'right' }}>{fmtSize(m.size)}</div>;
      case 'account': return <div class="c muted" style={st}>{acc ? acc.name || acc.email : ''}</div>;
      case 'folder': { const f = mail.getFolders(m.accountId).find((x) => x.path === m.folder); return <div class="c muted" style={st}>{f ? (f.role ? ROLE_NAMES[f.role] : f.name) : m.folder}</div>; }
      case 'labels': return <div class="c" style={st}>{(m.labels || []).map((l) => <span class="chip">{l}</span>)}</div>;
      default: return null;
    }
  });
}

function CardRow({ m, s, style }) {
  const acc = getAccount(m.accountId);
  const unread = m._thread ? m._unreadInThread : !m.flags.includes('\\Seen');
  const flagged = m.flags.includes('\\Flagged');
  const multiAcc = getAccounts().length > 1 && app.view.kind !== 'folder';
  const isSent = (() => { const f = mail.getFolders(m.accountId).find((x) => x.path === m.folder); return f && (f.role === 'sent' || f.role === 'drafts'); })();
  const who = isSent ? 'Till: ' + ((m.to || []).map((a) => a.name || a.address).join(', ') || '–') : m.fromName || m.fromAddr || '(okänd)';
  return (
    <>
      {s.showAccountColor && multiAcc && acc ? <div class="accbar" style={{ background: acc.color || colorFor(acc.email) }} /> : null}
      {style === 'cards' ? <div class={'unreaddot' + (unread ? '' : ' off')} /> : null}
      {s.showAvatars && style === 'cards' ? <Avatar name={isSent ? (m.to && m.to[0] && m.to[0].name) : m.fromName} addr={isSent ? (m.to && m.to[0] && m.to[0].address) : m.fromAddr} /> : null}
      <div class="mcard">
        <div class="l1">
          {style === 'twoline' && unread ? <span class="unreaddot" style={{ marginTop: 0 }} /> : null}
          <span class="from"><Hl text={who} terms={app.hl} /></span>
          {m._thread ? <span class="tcount">{m._thread.length}</span> : null}
          <span class="icons">
            {m.hasAtt ? <Icon name="attach" size={13} /> : null}
            {m.priority === 'high' ? <span style={{ color: 'var(--flag)', fontWeight: 800 }}>!</span> : null}
            {m.flags.includes('\\Answered') ? <Icon name="reply" size={13} /> : null}
            <span class={'flagbtn' + (flagged ? ' on' : '')} onClick={(e) => { e.stopPropagation(); actions.toggleFlag(m._thread || [m]); }} style={{ opacity: flagged ? 1 : undefined }}><Icon name={flagged ? 'flagFill' : 'flag'} size={13} /></span>
          </span>
          <span class="dt">{fmtDate(m.date)}</span>
        </div>
        <div class="subj"><Hl text={m.subject || '(inget ämne)'} terms={app.hl} />{s.showLabels && m.labels && m.labels.length ? <span style={{ marginLeft: '6px' }}>{m.labels.slice(0, 3).map((l) => <span class="chip">{l}</span>)}</span> : null}</div>
        {style === 'cards' && s.snippetLines > 0 ? <div class="snip" style={{ WebkitLineClamp: s.snippetLines }}><Hl text={app.hl ? snippetAround(m) : m.snippet || (m.bodyState ? '' : ' ')} terms={app.hl} /></div> : null}
      </div>
    </>
  );
}

// Ritar bara om en rad när något som syns i den har ändrats (inte när man bara skrollar)
class Memo extends Component {
  shouldComponentUpdate(n) {
    const o = this.props;
    return n.v !== o.v || n.m !== o.m || n.k !== o.k || n.s !== o.s || n.style !== o.style || n.cols !== o.cols || n.widths !== o.widths;
  }
  render({ render: R, ...p }) { return <R {...p} />; }
}
const rowSig = (m, sel) => m.flags.join(',') + '|' + (m._unreadInThread || 0) + '|' + (sel ? 1 : 0) + '|' + (m.snippet ? m.snippet.length : 0);

let widthMemo = { src: undefined, w: null };
function colWidthsFor(cw) {
  if (widthMemo.w && widthMemo.src === cw) return widthMemo.w;
  widthMemo = { src: cw, w: { ...Object.fromEntries(COLUMNS.map((c) => [c.id, c.width])), ...cw } };
  return widthMemo.w;
}
let unreadMemo = { arr: null, v: -1, n: 0 };
function unreadCount(arr, v) {
  if (unreadMemo.arr === arr && unreadMemo.v === v) return unreadMemo.n;
  let n = 0;
  for (let i = 0; i < arr.length; i++) if (!arr[i].flags.includes('\\Seen')) n++;
  unreadMemo = { arr, v, n };
  return n;
}

export function MessageList({ style: paneStyle, listStyle, showHead = true }) {
  const s = getSettings();
  const scroller = useRef();
  const [scroll, setScrollState] = useState({ top: 0, h: 600, a: 0, b: 40 });
  // Listan ritas bara om när fönstret av synliga rader flyttas en bit (i block om 8 rader),
  // inte för varje pixel man skrollar. Raderna däremellan flyttas av webbläsaren själv.
  const setScroll = ({ top, h }) => {
    const rhNow = rowHeight(listStyle || (app.eff && app.eff.listStyle) || 'cards', getSettings());
    const CH = 8;
    const a = Math.max(0, Math.floor(top / rhNow / CH) * CH - CH);
    const b = Math.ceil((top + h) / rhNow / CH) * CH + CH;
    setScrollState((o) => (o.a === a && o.b === b && o.h === h ? o : { top, h, a, b }));
  };
  const style = listStyle || (app.eff && app.eff.listStyle) || 'cards';
  const rh = rowHeight(style, s);
  const rows = app.rows;
  const widths = { ...Object.fromEntries(COLUMNS.map((c) => [c.id, c.width])), ...s.colWidths };
  const cols = s.columns;

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setScroll({ top: el.scrollTop, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // mobil: dra nedåt överst i listan för att hämta post
  const ptr = useRef();
  const rafPending = useRef(0);
  useEffect(() => {
    const el = scroller.current;
    if (!el || style !== 'mobile') return;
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
      if (dy > 65) {
        busy = true; show(70, true);
        actions.checkMail().finally(() => { busy = false; show(0, false); });
      } else show(0, false);
    };
    el.addEventListener('touchstart', ts, { passive: true });
    el.addEventListener('touchmove', tm, { passive: true });
    el.addEventListener('touchend', te, { passive: true });
    return () => { el.removeEventListener('touchstart', ts); el.removeEventListener('touchmove', tm); el.removeEventListener('touchend', te); };
  }, [style]);
  const lastTop = useRef(0);

  // håll fokuserad rad synlig
  useEffect(() => {
    const el = scroller.current;
    if (!el || !app.focus) return;
    const i = rows.findIndex((m) => m.key === app.focus);
    if (i < 0) return;
    const top = i * rh;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (top + rh > el.scrollTop + el.clientHeight) el.scrollTop = top + rh - el.clientHeight;
  }, [app.focus]);

  const first = Math.min(scroll.a, rows.length);
  const last = Math.min(rows.length, scroll.b);

  const onKey = (e) => {
    if (e.target.tagName === 'INPUT') return;
    if (e.key === 'ArrowDown') { e.preventDefault(); moveFocus(1, e.shiftKey); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveFocus(-1, e.shiftKey); }
    else if (e.key === 'PageDown') { e.preventDefault(); moveFocus(Math.floor(scroll.h / rh), e.shiftKey); }
    else if (e.key === 'PageUp') { e.preventDefault(); moveFocus(-Math.floor(scroll.h / rh), e.shiftKey); }
    else if (e.key === 'Home') { e.preventDefault(); moveFocus(-1e6, e.shiftKey); }
    else if (e.key === 'End') { e.preventDefault(); moveFocus(1e6, e.shiftKey); }
    else if (e.key === 'Enter' && app.focus) {
      const m = app.rows.find((x) => x.key === app.focus);
      if (m && app.eff && app.eff.layout === 'mdi') openMdiMessage(m);
      else if (m && platform.window && platform.window.openWindow && !app.mobile) platform.window.openWindow({ message: m.key }, { width: 900, height: 700 });
      else if (m) openInPane(m.key);
    } else if (e.key === 'a' && modKey(e)) { e.preventDefault(); app.selected = new Set(app.rows.map((m) => m.key)); bump(); }
  };

  const t = viewTitle();
  const title = typeof t === 'string' ? t : t.title;
  const sub = typeof t === 'string' ? '' : t.sub;
  const unread = unreadCount(app.messages, app.v);

  return (
    <div class={'pane listpane list-' + style} style={paneStyle}>
      {showHead ? (
        <div class="list-head">
          {!app.mobile && sidebarMode() === 'hidden' && (!app.eff || ['three', 'classic', 'list'].includes(app.eff.layout)) ? (
            <button class="iconbtn showside" title={'Visa mappfältet (' + (navigator.platform.includes('Mac') ? '⌘' : 'Ctrl+') + 'Shift+B)'} onClick={() => setSidebarMode(getSettings().sidebarAutoHide && app.view.kind === 'unified' ? 'rail' : 'full')}><Icon name="menu" size={18} /></button>
          ) : null}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div class="ttl">{app.query ? 'Sökresultat' : title}</div>
            <div class="sub">{app.query ? `${rows.length} ${rows.length === 1 ? "träff" : "träffar"} för "${app.query}"` : `${app.messages.length} brev${unread ? ', ' + unread + ' olästa' : ''}${sub ? ' · ' + sub : ''}`}</div>
          </div>
          <button class="iconbtn" title="Sortering och trådar" onClick={(e) => openMenu(e, [
            { header: 'Sortera efter' },
            ...[['date', 'Datum'], ['from', 'Avsändare'], ['subject', 'Ämne'], ['size', 'Storlek'], ['unread', 'Olästa först'], ['flag', 'Flaggade först']].map(([k, l]) => ({ label: l, check: s.sortBy === k, action: () => { setSettings({ sortBy: k }); refreshList(); } })),
            '-',
            { label: 'Nyast först', check: s.sortDir === 'desc', action: () => { setSettings({ sortDir: 'desc' }); refreshList(); } },
            { label: 'Äldst först', check: s.sortDir === 'asc', action: () => { setSettings({ sortDir: 'asc' }); refreshList(); } },
            '-',
            { label: 'Gruppera i konversationer', check: s.threads, action: () => { setSettings({ threads: !s.threads }); refreshList(); } },
          ])}><Icon name="filter" size={17} /></button>
        </div>
      ) : null}
      {style === 'table' ? <Columns cols={cols} s={s} /> : null}
      {style === 'mobile' ? <div class="ptr" ref={ptr}><Icon name="refresh" size={22} /></div> : null}
      <div class="vlist" tabIndex={0} ref={scroller} onKeyDown={onKey} onScroll={(e) => {
        const el = e.target, top = el.scrollTop;
        if (!rafPending.current) { rafPending.current = requestAnimationFrame(() => { rafPending.current = 0; setScroll({ top: el.scrollTop, h: el.clientHeight }); }); }
        if (app.hasMore && el.scrollHeight - el.scrollTop - el.clientHeight < 1200) loadMore();
        if (style === 'mobile') {
          const fab = document.querySelector('.mobile .fab');
          if (fab && Math.abs(top - lastTop.current) > 6) fab.classList.toggle('hide', top > lastTop.current && top > 80);
          lastTop.current = top;
          chromeScroll(e.target);
        }
      }}>
        <div class="inner" style={{ height: rows.length * rh + 'px' }}>
          {rows.slice(first, last).map((m, i) => {
            const idx = first + i;
            const sel = app.selected.has(m.key);
            const unread = m._thread ? m._unreadInThread : !m.flags.includes('\\Seen');
            if (style === 'mobile') {
              return (
                <div key={m.key} class={'mrow mob' + (sel && !app.mobile ? ' sel' : '') + (app.multi && sel ? ' msel' : '') + (unread ? ' unread' : '')} style={{ top: idx * rh + 'px', height: rh + 'px' }}
                  {...withPrefetch(swipeHandlers(m), m)}
                  onClick={(e) => { if (Date.now() - lastSwipe < 450) return; if (app.multi) { toggleMulti(m.key); return; } const f = mail.getFolders(m.accountId).find((x) => x.path === m.folder); if (f && f.role === 'drafts') { draftFromExisting(m).then(openComposer).catch(errToast); return; } selectRow(m.key, {}); }}
                  onContextMenu={(e) => { if (app.mobile) { e.preventDefault(); if (!app.multi) { app.multi = true; app.selected = new Set(); } toggleMulti(m.key); if (navigator.vibrate) try { navigator.vibrate(15); } catch (x) {} } else messageMenu(e, m); }}>
                  <SwipeBg />
                  <div class="swipe-fg"><Memo v={app.v} m={m} s={s} k={rowSig(m, sel)} render={MobileRow} /></div>
                </div>
              );
            }
            return (
              <div key={m.key} class={'mrow' + (sel ? ' sel' : '') + (unread ? ' unread' : '') + (idx % 2 ? ' alt' : '')} style={{ top: idx * rh + 'px', height: rh + 'px' }}
                draggable onDragStart={(e) => { if (!app.selected.has(m.key)) selectRow(m.key, {}); e.dataTransfer.setData('noix/keys', JSON.stringify([...app.selected])); e.dataTransfer.effectAllowed = 'copyMove'; }}
                onMouseDown={(e) => { if (e.button === 0) selectRow(m.key, e); }}
                onMouseEnter={() => { clearTimeout(hoverT); hoverT = setTimeout(() => mail.prefetch(m._thread || [m]), 120); }}
                onDblClick={() => {
                  const f = mail.getFolders(m.accountId).find((x) => x.path === m.folder);
                  if (f && f.role === 'drafts') { draftFromExisting(m).then(openComposer).catch(errToast); return; }
                  if (app.eff && app.eff.layout === 'mdi') openMdiMessage(m);
                  else if (platform.window && platform.window.openWindow && !app.mobile) platform.window.openWindow({ message: m.key }, { width: 900, height: 700 });
                  else openInPane(m.key);
                }}
                onContextMenu={(e) => messageMenu(e, m)}>
                {style === 'table' ? <Memo v={app.v} m={m} s={s} k={rowSig(m, sel)} render={TableRow} cols={cols} widths={widths} /> : <Memo v={app.v} m={m} s={s} k={rowSig(m, sel)} render={CardRow} style={style} />}
              </div>
            );
          })}
        </div>
        {!rows.length ? <div class="list-empty">{app.query ? 'Inga träffar här.' : app.loading ? 'Laddar…' : 'Inga brev'}</div> : null}
      </div>
      {app.query ? (
        <div class="list-foot sfoot">
          <span style={{ flex: 1 }}>
            {app.searchInfo ? `${app.searchInfo.total} ${app.searchInfo.total === 1 ? "träff" : "träffar"} · ${app.searchInfo.ms} ms` : ''}
            {app.searching ? <span class="srv"><Icon name="refresh" size={12} className="spin" /> söker på servern…</span> : app.serverHits ? <span class="srv">+ servern ({app.serverHits.length})</span> : null}
            {app.searchInfo && !app.searchInfo.ready ? <span class="srv">· indexet laddas…</span> : null}
          </span>
          <button onClick={() => { app.searchAll = !app.searchAll; refreshList(); }}>{app.searchAll ? 'Bara i den här vyn' : 'Sök överallt'}</button>
          {!app.searching && !app.serverHits ? <button onClick={() => actions.serverSearch()}>Sök på servern</button> : null}
        </div>
      ) : null}
    </div>
  );
}

// ---------- Mobil: rad med svep ----------
export const SWIPE_ACTIONS = {
  read: { label: 'Läst/oläst', icon: 'read', color: '#3e7bfa' },
  flag: { label: 'Stjärna', icon: 'star', color: '#f5a623' },
  archive: { label: 'Arkivera', icon: 'archive', color: '#22a06b' },
  delete: { label: 'Ta bort', icon: 'trash', color: '#e5484d' },
  junk: { label: 'Skräppost', icon: 'junk', color: '#8d6e63' },
  none: null,
};
let swipe = null;
let lastSwipe = 0;

export function toggleMulti(key) {
  const sel = new Set(app.selected);
  sel.has(key) ? sel.delete(key) : sel.add(key);
  app.selected = sel;
  if (!sel.size) app.multi = false;
  bump();
}

function doSwipeAction(kind, m) {
  const msgs = m._thread || [m];
  if (kind === 'read') return actions.setRead(msgs, !msgs.every((x) => x.flags.includes('\\Seen')));
  if (kind === 'flag') return actions.toggleFlag(msgs);
  if (kind === 'archive') return actions.archive(msgs);
  if (kind === 'delete') return actions.deleteSel(msgs);
  if (kind === 'junk') return actions.junk(msgs);
}

function swipeHandlers(m) {
  return {
    onPointerDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      swipe = { key: m.key, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, active: false, el: e.currentTarget };
    },
    onPointerMove(e) {
      const sw = swipe;
      if (!sw || sw.id !== e.pointerId || sw.key !== m.key) return;
      const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
      if (!sw.active) {
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          const s = getSettings();
          const kind = dx > 0 ? s.swipeRight : s.swipeLeft;
          if (!SWIPE_ACTIONS[kind]) { swipe = null; return; }
          sw.active = true;
          sw.kind = kind;
          try { sw.el.setPointerCapture(e.pointerId); } catch (x) {}
          sw.fg = sw.el.querySelector('.swipe-fg');
          sw.fg.style.transition = 'none';
        } else if (Math.abs(dy) > 12) { swipe = null; return; }
      }
      if (!sw.active) return;
      const s = getSettings();
      const kind = dx > 0 ? s.swipeRight : s.swipeLeft;
      const a = SWIPE_ACTIONS[kind];
      sw.kind = kind;
      sw.dx = a ? dx : dx * 0.15;
      sw.el.dataset.dir = dx > 0 ? 'right' : 'left';
      const bg = sw.el.querySelector('.swipe-bg');
      if (a) {
        bg.style.background = a.color;
        bg.dataset.kind = kind;
        bg.querySelector('.sb-label').textContent = kind === 'read' ? (m.flags.includes('\\Seen') ? 'Oläst' : 'Läst') : kind === 'flag' ? (m.flags.includes('\\Flagged') ? 'Ta bort stjärna' : 'Stjärna') : a.label;
        bg.classList.toggle('armed', Math.abs(dx) > Math.max(80, sw.el.clientWidth * 0.28));
      }
      sw.fg.style.transform = `translateX(${sw.dx}px)`;
      e.preventDefault();
    },
    onPointerUp(e) { endSwipe(m, false); },
    onPointerCancel(e) { endSwipe(m, true); },
  };
}

function endSwipe(m, cancelled) {
  const sw = swipe;
  swipe = null;
  if (!sw || !sw.active) return;
  lastSwipe = Date.now();
  const w = sw.el.clientWidth;
  const go = !cancelled && SWIPE_ACTIONS[sw.kind] && Math.abs(sw.dx) > Math.max(80, w * 0.28);
  sw.fg.style.transition = 'transform .22s ease';
  if (go && (sw.kind === 'archive' || sw.kind === 'delete' || sw.kind === 'junk')) {
    sw.fg.style.transform = `translateX(${sw.dx > 0 ? w : -w}px)`;
    setTimeout(() => doSwipeAction(sw.kind, m), 200);
  } else {
    sw.fg.style.transform = 'translateX(0)';
    if (go) { if (navigator.vibrate) try { navigator.vibrate(12); } catch (x) {} doSwipeAction(sw.kind, m); }
  }
  setTimeout(() => { if (sw.el) { delete sw.el.dataset.dir; const bg = sw.el.querySelector('.swipe-bg'); if (bg) bg.classList.remove('armed'); } }, 240);
}

function SwipeBg() {
  return (
    <div class="swipe-bg">
      <span class="sb-in">
        {Object.entries(SWIPE_ACTIONS).filter(([, a]) => a).map(([k, a]) => <span class={'sb-ic sb-' + k}><Icon name={a.icon} size={22} /></span>)}
        <span class="sb-label" />
      </span>
    </div>
  );
}

function MobileRow({ m, s }) {
  const unread = m._thread ? m._unreadInThread : !m.flags.includes('\\Seen');
  const flagged = (m._thread || [m]).some((x) => x.flags.includes('\\Flagged'));
  const acc = getAccount(m.accountId);
  const multiAcc = getAccounts().length > 1 && app.view.kind !== 'folder';
  const f = mail.getFolders(m.accountId).find((x) => x.path === m.folder);
  const isSent = f && (f.role === 'sent' || f.role === 'drafts');
  const who = isSent ? 'Till: ' + ((m.to || []).map((a) => a.name || a.address).join(', ') || '–') : m.fromName || m.fromAddr || '(okänd)';
  const msel = app.multi && app.selected.has(m.key);
  return (
    <>
      {s.showAccountColor && multiAcc && acc ? <div class="accbar" style={{ background: acc.color || colorFor(acc.email) }} /> : null}
      <div class={'mdot' + (unread ? ' on' : '')} />
      {s.showAvatars ? (msel ? <div class="avatar mcheck"><Icon name="check" size={20} /></div> : <Avatar name={isSent ? (m.to && m.to[0] && m.to[0].name) : m.fromName} addr={isSent ? (m.to && m.to[0] && m.to[0].address) : m.fromAddr} size={42} />) : msel ? <div class="avatar mcheck small"><Icon name="check" size={16} /></div> : null}
      <div class="mcard">
        <div class="l1">
          <span class="from"><Hl text={who} terms={app.hl} /></span>
          {m._thread ? <span class="tcount">{m._thread.length}</span> : null}
          {m.flags.includes('\\Answered') ? <Icon name="reply" size={15} className="mi-ic" /> : null}
          {m.hasAtt ? <Icon name="attach" size={16} className="mi-ic" /> : null}
          <span class="dt">{fmtDate(m.date)}</span>
          <span class="chev"><Icon name="chevronRight" size={14} /></span>
        </div>
        <div class="subj">{m.priority === 'high' ? <b style={{ color: 'var(--flag)' }}>! </b> : null}<Hl text={m.subject || '(inget ämne)'} terms={app.hl} /></div>
        <div class="l3">
          <div class="snip" style={{ WebkitLineClamp: Math.max(1, s.snippetLines || 1) }}><Hl text={app.hl ? snippetAround(m) : m.snippet || ' '} terms={app.hl} /></div>
          <button class={'mstar' + (flagged ? ' on' : '')} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); actions.toggleFlag(m._thread || [m]); }}>
            <Icon name={flagged ? 'starFill' : 'star'} size={26} />
          </button>
        </div>
      </div>
    </>
  );
}

export function openMdiMessage(m) {
  const n = app.mdi.filter((w) => w.type === 'message').length;
  const ex = app.mdi.find((w) => w.type === 'message' && w.key === m.key);
  if (ex) { ex.z = Date.now(); bump(); return; }
  app.mdi = [...app.mdi, { id: 'msg-' + m.key, type: 'message', key: m.key, x: 120 + n * 26, y: 60 + n * 26, w: 620, h: 460, z: Date.now() }];
  bump();
}
