import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from '../icons.jsx';
import { app, bump, selectRow, openMenu, actions, viewTitle, refreshList, moveFocus, selectedMessages, openInPane, errToast } from '../state.js';
import { getSettings, setSettings, COLUMNS } from '../settings.js';
import { getAccount, getAccounts, isGmail } from '../../core/accounts.js';
import { mail, ROLE_NAMES } from '../../core/mail.js';
import { platform } from '../../core/platform.js';
import { fmtDate, fmtSize, colorFor, modKey } from '../util.js';
import { Avatar } from './common.jsx';
import { replyDraft, openComposer, draftFromExisting } from '../compose.js';

export function rowHeight(style, s) {
  const base = { compact: 0.82, normal: 1, roomy: 1.22 }[s.density] || 1;
  const fs = s.sizeList || 13;
  if (style === 'table') return Math.round((fs * 1.55 + 6) * base);
  if (style === 'twoline') return Math.round((fs * 3.1 + 14) * base);
  const lines = s.snippetLines || 0;
  return Math.round((fs * (2.75 + lines * 1.33) + 20) * base);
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
  const widths = { ...Object.fromEntries(COLUMNS.map((c) => [c.id, c.width])), ...s.colWidths };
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
      case 'from': return <div class="c from" style={st}>{m.fromName || m.fromAddr}</div>;
      case 'to': return <div class="c" style={st}>{(m.to || []).map((a) => a.name || a.address).join(', ')}</div>;
      case 'subject': return <div class="c subject subj">{m.subject || '(inget ämne)'}{m._thread ? <span class="tcount">{m._thread.length}</span> : null}{s.showLabels && m.labels && m.labels.length ? <span style={{ marginLeft: '6px' }}>{m.labels.slice(0, 3).map((l) => <span class="chip" style={{ background: colorFor(l) + '33' }}>{l}</span>)}</span> : null}</div>;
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
          <span class="from">{who}</span>
          {m._thread ? <span class="tcount">{m._thread.length}</span> : null}
          <span class="icons">
            {m.hasAtt ? <Icon name="attach" size={13} /> : null}
            {m.priority === 'high' ? <span style={{ color: 'var(--flag)', fontWeight: 800 }}>!</span> : null}
            {m.flags.includes('\\Answered') ? <Icon name="reply" size={13} /> : null}
            <span class={'flagbtn' + (flagged ? ' on' : '')} onClick={(e) => { e.stopPropagation(); actions.toggleFlag(m._thread || [m]); }} style={{ opacity: flagged ? 1 : undefined }}><Icon name={flagged ? 'flagFill' : 'flag'} size={13} /></span>
          </span>
          <span class="dt">{fmtDate(m.date)}</span>
        </div>
        <div class="subj">{m.subject || '(inget ämne)'}{s.showLabels && m.labels && m.labels.length ? <span style={{ marginLeft: '6px' }}>{m.labels.slice(0, 3).map((l) => <span class="chip">{l}</span>)}</span> : null}</div>
        {style === 'cards' && s.snippetLines > 0 ? <div class="snip" style={{ WebkitLineClamp: s.snippetLines }}>{m.snippet || (m.bodyState ? '' : ' ')}</div> : null}
      </div>
    </>
  );
}

export function MessageList({ style: paneStyle, listStyle, showHead = true }) {
  const s = getSettings();
  const scroller = useRef();
  const [scroll, setScroll] = useState({ top: 0, h: 600 });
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

  const first = Math.max(0, Math.floor(scroll.top / rh) - 5);
  const last = Math.min(rows.length, Math.ceil((scroll.top + scroll.h) / rh) + 5);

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
  const unread = app.messages.filter((m) => !m.flags.includes('\\Seen')).length;

  return (
    <div class={'pane listpane list-' + style} style={paneStyle}>
      {showHead ? (
        <div class="list-head">
          <div style={{ flex: 1, minWidth: 0 }}>
            <div class="ttl">{app.query ? 'Sökresultat' : title}</div>
            <div class="sub">{app.query ? `${rows.length} träffar för "${app.query}"` : `${app.messages.length} brev${unread ? ', ' + unread + ' olästa' : ''}${sub ? ' · ' + sub : ''}`}</div>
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
      <div class="vlist" tabIndex={0} ref={scroller} onKeyDown={onKey} onScroll={(e) => setScroll({ top: e.target.scrollTop, h: e.target.clientHeight })}>
        <div class="inner" style={{ height: rows.length * rh + 'px' }}>
          {rows.slice(first, last).map((m, i) => {
            const idx = first + i;
            const sel = app.selected.has(m.key);
            const unread = m._thread ? m._unreadInThread : !m.flags.includes('\\Seen');
            return (
              <div key={m.key} class={'mrow' + (sel ? ' sel' : '') + (unread ? ' unread' : '') + (idx % 2 ? ' alt' : '')} style={{ top: idx * rh + 'px', height: rh + 'px' }}
                draggable onDragStart={(e) => { if (!app.selected.has(m.key)) selectRow(m.key, {}); e.dataTransfer.setData('noix/keys', JSON.stringify([...app.selected])); e.dataTransfer.effectAllowed = 'copyMove'; }}
                onMouseDown={(e) => { if (e.button === 0) selectRow(m.key, e); }}
                onDblClick={() => {
                  const f = mail.getFolders(m.accountId).find((x) => x.path === m.folder);
                  if (f && f.role === 'drafts') { draftFromExisting(m).then(openComposer).catch(errToast); return; }
                  if (app.eff && app.eff.layout === 'mdi') openMdiMessage(m);
                  else if (platform.window && platform.window.openWindow && !app.mobile) platform.window.openWindow({ message: m.key }, { width: 900, height: 700 });
                  else openInPane(m.key);
                }}
                onContextMenu={(e) => messageMenu(e, m)}>
                {style === 'table' ? <TableRow m={m} cols={cols} s={s} widths={widths} /> : <CardRow m={m} s={s} style={style} />}
              </div>
            );
          })}
        </div>
        {!rows.length ? <div class="list-empty">{app.query ? 'Inga träffar här.' : app.loading ? 'Laddar…' : 'Inga brev'}</div> : null}
      </div>
      {app.query ? (
        <div class="list-foot">
          <span style={{ flex: 1 }}>{app.searchAll ? 'Söker i alla mappar' : 'Söker i den här vyn'}</span>
          <button onClick={() => { app.searchAll = !app.searchAll; refreshList(); }}>{app.searchAll ? 'Bara den här vyn' : 'Sök i alla mappar'}</button>
          <button disabled={app.searching} onClick={() => actions.serverSearch()}>{app.searching ? 'Söker…' : 'Sök på servern'}</button>
        </div>
      ) : null}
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
