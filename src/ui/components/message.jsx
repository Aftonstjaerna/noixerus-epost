import { useEffect, useRef, useState } from 'preact/hooks';
import DOMPurify from 'dompurify';
import { Icon } from '../icons.jsx';
import { app, bump, actions, errToast, toast, refreshList, openMenu, rowByKey, openInPane } from '../state.js';
import { chromeScroll } from '../state.js';
import { getSettings, setSettings } from '../settings.js';
import { mail } from '../../core/mail.js';
import { store } from '../../core/store.js';
import { platform } from '../../core/platform.js';
import { getAccount } from '../../core/accounts.js';
import { fmtFull, fmtSize, esc, colorFor } from '../util.js';
import { Avatar } from './common.jsx';
import { replyDraft, openComposer, mailtoDraft, draftFromExisting } from '../compose.js';
import { moveMenuItems } from './list.jsx';

// Säker rendering av HTML-brev i en sandlåda utan skript
function buildDoc(html, { allowRemote, cid, s }) {
  DOMPurify.removeAllHooks();
  DOMPurify.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') { node.setAttribute('target', '_blank'); node.setAttribute('rel', 'noopener noreferrer'); }
    if (node.tagName === 'IMG') {
      const src = node.getAttribute('src') || '';
      if (/^cid:/i.test(src)) { const u = cid[src.slice(4).replace(/^<|>$/g, '').toLowerCase()]; if (u) node.setAttribute('src', u); }
    }
  });
  const clean = DOMPurify.sanitize(html, { FORCE_BODY: true, ADD_TAGS: ['style'], FORBID_TAGS: ['script', 'iframe', 'object', 'embed', 'form', 'input', 'button', 'textarea', 'select', 'base', 'meta', 'link', 'frame', 'frameset'], ADD_ATTR: ['target'] });
  DOMPurify.removeAllHooks();
  const remote = allowRemote ? ' https: http:' : '';
  const csp = `default-src 'none'; img-src data: blob:${remote}; style-src 'unsafe-inline'${remote}; font-src data:${remote}; media-src 'none'; frame-src 'none'; script-src 'none'`;
  const font = s.fontMsg ? `font-family:${s.fontMsg};` : '';
  const size = s.sizeMsg ? `font-size:${s.sizeMsg}px;` : 'font-size:14px;';
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><style>html,body{margin:0;padding:0;background:#fff;color:#111;${font}${size}line-height:1.45;word-wrap:break-word;overflow-wrap:anywhere}body{padding:2px}img{max-width:100%;height:auto}pre{white-space:pre-wrap}blockquote[type=cite]{margin:0 0 0 4px;padding-left:10px;border-left:3px solid #9ab}table{max-width:100%}</style></head><body>${clean}</body></html>`;
}

function hasRemote(html) {
  return /<img[^>]+src\s*=\s*["']?\s*https?:/i.test(html) || /url\(\s*['"]?https?:/i.test(html) || /background\s*=\s*["']?https?:/i.test(html);
}

// Aktuell svephanterare (sätts av MessageView på mobil); iframens pekhändelser skickas hit
export const swipeBus = { h: null };

function HtmlFrame({ html, allowRemote, cid }) {
  const ref = useRef();
  const s = getSettings();
  useEffect(() => {
    const f = ref.current;
    if (!f) return;
    const before = f.contentDocument;
    f.srcdoc = buildDoc(html, { allowRemote, cid, s });
    let ro = null;
    let poll = null;
    const sizeTo = (d) => {
      if (ro) return;
      const fit = () => { f.style.height = Math.max(60, d.documentElement.scrollHeight) + 'px'; };
      fit();
      ro = new ResizeObserver(fit);
      ro.observe(d.body);
    };
    // Anpassa höjden så snart brevet är tolkat, inte först när alla fjärrbilder laddats (kan ta flera sekunder)
    poll = setInterval(() => {
      const d = f.contentDocument;
      if (d && d !== before && d.body && d.readyState !== 'loading' && /srcdoc/.test(d.location.href)) {
        clearInterval(poll); poll = null; sizeTo(d);
      }
    }, 30);
    setTimeout(() => { if (poll) { clearInterval(poll); poll = null; } }, 10000);
    const onLoad = () => {
      const d = f.contentDocument;
      if (!d) return;
      if (poll) { clearInterval(poll); poll = null; }
      sizeTo(d);
      d.addEventListener('click', (e) => {
        const a = e.target.closest && e.target.closest('a[href]');
        if (!a) return;
        e.preventDefault();
        const href = a.getAttribute('href');
        if (/^mailto:/i.test(href)) openComposer(mailtoDraft(href));
        else if (/^https?:/i.test(href)) platform.openExternal(href);
        else if (href.startsWith('#')) { const t = d.getElementById(href.slice(1)) || d.getElementsByName(href.slice(1))[0]; t && t.scrollIntoView(); }
      });
      d.addEventListener('keydown', (e) => document.dispatchEvent(new KeyboardEvent('keydown', e)));
      const se = () => d.scrollingElement || d.documentElement;
      d.addEventListener('touchstart', (e) => swipeBus.h && swipeBus.h.start(e.touches[0].screenX, e.touches[0].screenY, se()), { passive: true });
      d.addEventListener('touchmove', (e) => swipeBus.h && swipeBus.h.move(e.touches[0].screenX, e.touches[0].screenY), { passive: true });
      d.addEventListener('touchend', () => swipeBus.h && swipeBus.h.end(), { passive: true });
      d.addEventListener('touchcancel', () => swipeBus.h && swipeBus.h.end(true), { passive: true });
    };
    f.addEventListener('load', onLoad);
    return () => { f.removeEventListener('load', onLoad); if (poll) clearInterval(poll); ro && ro.disconnect(); };
  }, [html, allowRemote]);
  return <iframe ref={ref} sandbox="allow-same-origin allow-popups" title="Brevinnehåll" />;
}

function PlainBody({ text }) {
  const lines = String(text || '').split('\n');
  return (
    <pre class="plain">
      {lines.map((l) => {
        const q = (l.match(/^(>\s?)+/) || [''])[0].replace(/\s/g, '').length;
        const parts = l.split(/(https?:\/\/[^\s<>"]+)/g);
        return <span class={q ? 'q' + Math.min(3, q) : ''}>{parts.map((p, i) => (i % 2 ? <a href={p} onClick={(e) => { e.preventDefault(); platform.openExternal(p); }}>{p}</a> : p))}{'\n'}</span>;
      })}
    </pre>
  );
}

function Attachments({ list }) {
  if (!list.length) return null;
  const save = (a) => platform.saveFile(a.filename || 'bilaga', new Uint8Array(a.content), a.mimeType);
  const open = (a) => (platform.openFile ? platform.openFile(a.filename || 'bilaga', new Uint8Array(a.content)) : save(a));
  return (
    <div class="atts">
      {list.map((a) => (
        <div class="att" title={a.filename} onClick={() => open(a)} onContextMenu={(e) => openMenu(e, [{ label: 'Öppna', icon: 'open', action: () => open(a) }, { label: 'Spara som…', icon: 'download', action: () => save(a) }])}>
          <Icon name={/^image\//.test(a.mimeType) ? 'image' : 'attach'} size={16} />
          <span class="nm">{a.filename || 'bilaga'}</span>
          <span class="sz">{fmtSize(a.content.byteLength)}</span>
          <button class="iconbtn" title="Spara" onClick={(e) => { e.stopPropagation(); save(a); }}><Icon name="download" size={14} /></button>
        </div>
      ))}
    </div>
  );
}

// Ett enskilt brev (används både i läsrutan, trådvy och eget fönster)
export function MessageBody({ m, parsed, compact }) {
  const s = getSettings();
  const [remoteOk, setRemoteOk] = useState(false);
  const [showHeaders, setShowHeaders] = useState(s.showAllHeaders);
  const [plain, setPlain] = useState(s.preferPlain);
  const trusted = s.trustedSenders.includes((m.fromAddr || '').toLowerCase());
  const allowRemote = s.remoteImages === 'always' || remoteOk || trusted;
  const html = parsed.html;
  const remote = html && !allowRemote && s.remoteImages !== 'never' && hasRemote(html);
  const cid = {};
  const atts = [];
  for (const a of parsed.attachments || []) {
    if (a.contentId && html && html.toLowerCase().includes('cid:' + a.contentId.replace(/^<|>$/g, '').toLowerCase())) {
      cid[a.contentId.replace(/^<|>$/g, '').toLowerCase()] = URL.createObjectURL(new Blob([a.content], { type: a.mimeType }));
    } else atts.push(a);
  }
  const usePlain = plain || !html;
  return (
    <>
      {remote ? (
        <div class="banner">
          <Icon name="image" size={16} /><span style={{ flex: 1 }}>Bilder från internet är blockerade för att skydda dig mot spårning.</span>
          <button onClick={() => setRemoteOk(true)}>Visa bilder</button>
          <button onClick={() => { setSettings({ trustedSenders: [...s.trustedSenders, (m.fromAddr || '').toLowerCase()] }); setRemoteOk(true); }}>Alltid från {m.fromAddr}</button>
        </div>
      ) : null}
      {m.unsubscribe && !compact ? null : null}
      <Attachments list={atts} />
      {showHeaders ? <pre class="logbox" style={{ margin: '10px 18px 0', height: 'auto', maxHeight: '240px' }}>{(parsed.headers || []).map((h) => h.originalKey + ': ' + h.value).join('\n')}</pre> : null}
      <div class="msg-body">
        {usePlain ? <PlainBody text={parsed.text || ''} /> : <HtmlFrame html={html} allowRemote={allowRemote} cid={cid} />}
      </div>
      {!compact ? (
        <div style={{ padding: '0 18px 18px', display: 'flex', gap: '12px', fontSize: '.85em' }} class="muted">
          {html && parsed.text ? <a href="#" onClick={(e) => { e.preventDefault(); setPlain(!plain); }}>{plain ? 'Visa som HTML' : 'Visa som ren text'}</a> : null}
          <a href="#" onClick={(e) => { e.preventDefault(); setShowHeaders(!showHeaders); }}>{showHeaders ? 'Dölj rubriker' : 'Visa alla rubriker'}</a>
        </div>
      ) : null}
    </>
  );
}

function Header({ m, onClick, collapsed, parsed }) {
  const acc = getAccount(m.accountId);
  const rc = (l) => (l || []).map((a) => a.name ? `${a.name} <${a.address}>` : a.address).join(', ');
  return (
    <div class="msg-head" onClick={onClick}>
      {!collapsed ? <div class="subj">{m.subject || '(inget ämne)'}</div> : null}
      <div class="who">
        {getSettings().showAvatars ? <Avatar name={m.fromName} addr={m.fromAddr} size={collapsed ? 30 : 40} /> : null}
        <div class="meta">
          <div><span class="nm">{m.fromName || m.fromAddr}</span> {m.fromName ? <span class="ad">&lt;{m.fromAddr}&gt;</span> : null}</div>
          {collapsed ? <div class="snip">{m.snippet}</div> : (
            <>
              {m.to && m.to.length ? <div class="rc">Till: {rc(m.to)}</div> : null}
              {m.cc && m.cc.length ? <div class="rc">Kopia: {rc(m.cc)}</div> : null}
              {parsed && parsed.bcc && parsed.bcc.length ? <div class="rc">Dold kopia: {rc(parsed.bcc)}</div> : null}
              {(m.labels && m.labels.length) || (acc && getSettings().showAccountColor) ? (
                <div class="labels-row">
                  {acc ? <span class="chip" style={{ background: (acc.color || colorFor(acc.email)) + '33' }}>{acc.name || acc.email}</span> : null}
                  {(m.labels || []).map((l) => <span class="chip">{l}</span>)}
                </div>
              ) : null}
            </>
          )}
        </div>
        <div class="dt">{fmtFull(m.date)}</div>
      </div>
    </div>
  );
}

export function MessageActions({ m, onClose }) {
  const flagged = m.flags.includes('\\Flagged');
  const read = m.flags.includes('\\Seen');
  const f = mail.getFolders(m.accountId).find((x) => x.path === m.folder);
  const isDraft = f && f.role === 'drafts';
  return (
    <div class="msg-actions">
      {app.mobile ? <button onClick={onClose}><Icon name="back" /></button> : null}
      {isDraft ? <button onClick={() => draftFromExisting(m).then(openComposer).catch(errToast)}><Icon name="compose" size={16} /><span>Redigera</span></button> : null}
      <button onClick={() => replyDraft(m, 'reply').then(openComposer)} title="Svara"><Icon name="reply" size={16} /><span>Svara</span></button>
      <button onClick={() => replyDraft(m, 'all').then(openComposer)} title="Svara alla"><Icon name="replyAll" size={16} /><span>Svara alla</span></button>
      <button onClick={() => replyDraft(m, 'forward').then(openComposer)} title="Vidarebefordra"><Icon name="forward" size={16} /><span>Vidarebefordra</span></button>
      <span style={{ flex: 1 }} />
      <button onClick={() => actions.archive([m])} title="Arkivera"><Icon name="archive" size={16} /></button>
      <button onClick={(e) => openMenu(e, moveMenuItems([m]))} title="Flytta"><Icon name="move" size={16} /></button>
      <button class={flagged ? 'on' : ''} onClick={() => actions.toggleFlag([m]).then(bump)} title="Flagga"><Icon name={flagged ? 'flagFill' : 'flag'} size={16} /></button>
      <button onClick={() => actions.setRead([m], !read)} title={read ? 'Markera som oläst' : 'Markera som läst'}><Icon name={read ? 'unreadIc' : 'read'} size={16} /></button>
      <button onClick={() => actions.deleteSel([m])} title="Ta bort"><Icon name="trash" size={16} /></button>
      <button onClick={(e) => openMenu(e, [
        { label: 'Skräppost', icon: 'junk', action: () => actions.junk([m]) },
        { label: 'Skriv ut', icon: 'print', kb: 'Ctrl+P', action: () => printMessage(m) },
        { label: 'Spara som .eml…', icon: 'save', action: async () => { const { raw } = await mail.openMessage(m); platform.saveFile((m.subject || 'brev').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80) + '.eml', raw, 'message/rfc822'); } },
        { label: 'Visa källkod', icon: 'code', action: async () => { const { raw } = await mail.openMessage(m); app.dialog = { type: 'source', raw }; bump(); } },
        platform.window && platform.window.openWindow && !app.mobile && { label: 'Öppna i nytt fönster', icon: 'window', action: () => platform.window.openWindow({ message: m.key }, { width: 900, height: 700 }) },
        m.unsubscribe && { label: 'Avsluta prenumeration', icon: 'close', action: () => { const u = (m.unsubscribe.match(/<(https?:[^>]+)>/) || m.unsubscribe.match(/<(mailto:[^>]+)>/) || [])[1]; if (!u) return; if (u.startsWith('mailto:')) openComposer(mailtoDraft(u)); else platform.openExternal(u); } },
      ])} title="Mer"><Icon name="more" size={16} /></button>
    </div>
  );
}

export async function printMessage(m) {
  try {
    const { parsed } = await mail.openMessage(m);
    const body = parsed.html ? DOMPurify.sanitize(parsed.html, { FORCE_BODY: true, ADD_TAGS: ['style'] }) : '<pre style="white-space:pre-wrap;font-family:inherit">' + esc(parsed.text || '') + '</pre>';
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(m.subject)}</title><style>body{font-family:Arial,sans-serif;font-size:12pt;margin:20mm} .h{border-bottom:1px solid #999;margin-bottom:12px;padding-bottom:8px} .h b{display:inline-block;width:70px}</style></head><body><div class="h"><div><b>Från:</b> ${esc(m.fromName)} &lt;${esc(m.fromAddr)}&gt;</div><div><b>Till:</b> ${esc((m.to || []).map((a) => a.address).join(', '))}</div><div><b>Datum:</b> ${esc(fmtFull(m.date))}</div><div><b>Ämne:</b> ${esc(m.subject)}</div></div>${body}</body></html>`;
    if (platform.print) return platform.print(html);
    const f = document.createElement('iframe');
    f.style.position = 'fixed'; f.style.right = '0'; f.style.bottom = '0'; f.style.width = '0'; f.style.height = '0'; f.style.border = '0';
    document.body.appendChild(f);
    f.contentDocument.open(); f.contentDocument.write(html); f.contentDocument.close();
    setTimeout(() => { f.contentWindow.print(); setTimeout(() => f.remove(), 2000); }, 300);
  } catch (e) { errToast(e); }
}

function neighbor(key, dir) {
  const i = app.rows.findIndex((m) => m.key === key);
  if (i < 0) return null;
  return app.rows[i + dir] || null;
}

function useSwipeNav(paneRef, messageKey, enabled) {
  useEffect(() => {
    const pane = paneRef.current;
    if (!enabled || !pane) return;
    pane.style.transition = 'transform .2s ease, opacity .2s ease';
    pane.style.transform = 'translateX(0)';
    pane.style.opacity = '1';
    let st = null;
    const h = {
      start(x, y, scrollEl) { st = { x, y, dx: 0, active: false, scrollEl }; },
      move(x, y) {
        if (!st) return;
        const dx = x - st.x, dy = y - st.y;
        if (!st.active) {
          if (Math.abs(dx) > 16 && Math.abs(dx) > Math.abs(dy) * 1.7) {
            const se = st.scrollEl;
            if (se && se.scrollWidth > se.clientWidth + 4) {
              if (dx < 0 && se.scrollLeft + se.clientWidth < se.scrollWidth - 2) { st = null; return; }
              if (dx > 0 && se.scrollLeft > 2) { st = null; return; }
            }
            st.active = true;
            pane.style.transition = 'none';
          } else if (Math.abs(dy) > 16) { st = null; return; }
        }
        if (!st.active) return;
        const has = neighbor(messageKey, dx < 0 ? 1 : -1);
        st.dx = has ? dx : dx * 0.25;
        pane.style.transform = `translateX(${st.dx}px)`;
        pane.style.opacity = String(1 - Math.min(0.45, Math.abs(st.dx) / 700));
      },
      end(cancel) {
        const s0 = st; st = null;
        if (!s0 || !s0.active) return;
        const dir = s0.dx < 0 ? 1 : -1;
        const next = neighbor(messageKey, dir);
        pane.style.transition = 'transform .2s ease, opacity .2s ease';
        if (!cancel && next && Math.abs(s0.dx) > Math.min(110, pane.clientWidth * 0.25)) {
          pane.style.transform = `translateX(${dir > 0 ? -pane.clientWidth : pane.clientWidth}px)`;
          pane.style.opacity = '0';
          setTimeout(() => {
            pane.style.transition = 'none';
            pane.style.transform = `translateX(${dir > 0 ? pane.clientWidth * 0.4 : -pane.clientWidth * 0.4}px)`;
            app.selected = new Set([next.key]); app.focus = next.key; app.anchor = next.key;
            openInPane(next.key);
          }, 190);
        } else {
          pane.style.transform = 'translateX(0)';
          pane.style.opacity = '1';
          if (!next && Math.abs(s0.dx) > 40) toast(dir > 0 ? 'Det här är det sista brevet' : 'Det här är det första brevet', { ms: 1500 });
        }
      },
    };
    swipeBus.h = h;
    const ts = (e) => { if (e.target.closest('.msg-actions, input, textarea, [contenteditable]')) return; h.start(e.touches[0].screenX, e.touches[0].screenY, null); };
    const tm = (e) => h.move(e.touches[0].screenX, e.touches[0].screenY);
    const te = () => h.end();
    const tc = () => h.end(true);
    pane.addEventListener('touchstart', ts, { passive: true });
    pane.addEventListener('touchmove', tm, { passive: true });
    pane.addEventListener('touchend', te, { passive: true });
    pane.addEventListener('touchcancel', tc, { passive: true });
    return () => {
      if (swipeBus.h === h) swipeBus.h = null;
      pane.removeEventListener('touchstart', ts); pane.removeEventListener('touchmove', tm);
      pane.removeEventListener('touchend', te); pane.removeEventListener('touchcancel', tc);
    };
  });
}

export function MessageView({ messageKey, onClose, standalone, swipe, enter }) {
  const paneRef = useRef();
  const row = rowByKey(messageKey);
  const thread = row && row._thread ? [...row._thread].sort((a, b) => a.date - b.date) : null;
  const [expanded, setExpanded] = useState({});
  // Synkront från minnescachen: redan förhämtade brev visas i samma bildruta, utan laddningsskelett
  const fromCache = () => {
    const m = row;
    if (!m) return null;
    const list = thread || [m];
    const out = [];
    for (const x of list) {
      const exp = x.key === messageKey || !x.flags.includes('\\Seen') || x === list[list.length - 1];
      let parsed = null;
      if (exp || !thread) { const c = mail.cachedMessage(x.key); if (!c) return null; parsed = c.parsed; }
      out.push({ m: x, parsed });
    }
    return { items: out, m, key: messageKey };
  };
  const [state0, setState] = useState(() => fromCache() || { loading: true, key: messageKey });
  // Byte av brev: använd cachen direkt i renderingen i stället för att vänta på effekten
  let state = state0;
  if (state0.key !== messageKey) state = fromCache() || { loading: true, key: messageKey };

  useEffect(() => {
    let alive = true;
    const hit = fromCache();
    if (hit) setState(hit);
    else {
      setState({ loading: true, key: messageKey });
      (async () => {
        try {
          const m = row ? row : await store.getMessage(messageKey);
          if (!m) throw new Error('Brevet finns inte längre.');
          const list = thread || [m];
          const out = await Promise.all(list.map(async (x) => {
            const exp = x.key === messageKey || !x.flags.includes('\\Seen') || x === list[list.length - 1];
            return { m: x, parsed: exp || !thread ? (await mail.openMessage(x)).parsed : null };
          }));
          if (alive) setState({ items: out, m, key: messageKey });
        } catch (e) { if (alive) setState({ error: e.message, key: messageKey }); }
      })();
    }
    // förhämta grannarna så att svep/pil till nästa brev blir direkt
    const near = [];
    for (const d of [1, -1, 2, -2, 3]) { const n = neighbor(messageKey, d); if (n) near.push(...(n._thread || [n])); }
    const t = setTimeout(() => mail.prefetch(near), 30);
    return () => { alive = false; clearTimeout(t); };
  }, [messageKey, row && row._thread && row._thread.length]);

  useSwipeNav(paneRef, messageKey, swipe && !state.loading);
  const cls = 'pane readpane grow' + (enter ? ' enter' : '');
  if (state.loading) return (
    <div class={cls} ref={paneRef}>
      <div class="skel"><i class="h" /><div class="row"><i class="circ" /><div style={{ flex: 1 }}><i class="s" /><i class="m" /></div></div><i /><i class="m" /><i /><i class="s" /><i class="m" /></div>
    </div>
  );
  if (state.error) return <div class={cls} ref={paneRef}><div class="empty"><div class="big">⚠</div>{state.error}</div></div>;
  const main = state.items[state.items.length - 1].m;
  const m = state.m;
  const idx = app.rows.findIndex((x) => x.key === messageKey);
  return (
    <div class={cls} ref={paneRef}>
      {swipe && idx >= 0 ? <div class="mpos">{idx + 1} av {app.rows.length}</div> : null}
      <MessageActions m={thread ? main : m} onClose={onClose} />
      <div class="msg-scroll" onScroll={(ev) => chromeScroll(ev.currentTarget)}><div class="msg-anim" key={messageKey}>
        {state.items.length === 1 ? (
          <>
            <Header m={state.items[0].m} parsed={state.items[0].parsed} />
            <MessageBody m={state.items[0].m} parsed={state.items[0].parsed} />
          </>
        ) : (
          <>
            <div class="msg-head" style={{ borderBottom: 0, paddingBottom: 0 }}><div class="subj">{m.subject}</div><div class="muted" style={{ marginBottom: '8px' }}>{state.items.length} brev i konversationen</div></div>
            {state.items.map((it, i) => {
              const open = it.parsed && expanded[it.m.key] !== false;
              return (
                <div class={'thread-item' + (open ? '' : ' collapsed')}>
                  <Header m={it.m} collapsed={!open} parsed={it.parsed} onClick={async () => {
                    if (!it.parsed) { it.parsed = (await mail.openMessage(it.m)).parsed; setExpanded({ ...expanded, [it.m.key]: true }); }
                    else setExpanded({ ...expanded, [it.m.key]: !open });
                  }} />
                  {open ? <MessageBody m={it.m} parsed={it.parsed} compact /> : null}
                </div>
              );
            })}
          </>
        )}
      </div></div>
    </div>
  );
}

export function SourceDialog({ raw, onClose }) {
  const text = new TextDecoder('utf-8').decode(raw);
  return (
    <div class="overlay"><div class="dialog">
      <div class="dhead"><Icon name="code" /><h2>Källkod</h2><button class="iconbtn" onClick={onClose}><Icon name="close" size={16} /></button></div>
      <div class="dbody"><pre class="logbox" style={{ height: '100%', margin: 0 }}>{text.length > 500000 ? text.slice(0, 500000) + '\n…' : text}</pre></div>
    </div></div>
  );
}
