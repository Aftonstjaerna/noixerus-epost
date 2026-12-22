import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import DOMPurify from 'dompurify';
import { Icon } from '../icons.jsx';
import { app, bump, useApp, actions, errToast, toast, openMenu, rowByKey, openInPane, chromeScroll } from '../state.js';
import { getSettings, setSettings } from '../settings.js';
import { mail } from '../../core/mail.js';
import { store } from '../../core/store.js';
import { platform } from '../../core/platform.js';
import { getAccount, getAccounts } from '../../core/accounts.js';
import { fmtFull, fmtSize, esc, colorFor, MOD } from '../util.js';
import { Avatar } from './common.jsx';
import { replyDraft, openComposer, mailtoDraft, draftFromExisting } from '../compose.js';
import { moveMenuItems, saveEml, showSource, popOut } from './list.jsx';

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
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${csp}"><style>html{overflow:hidden}html,body{margin:0;padding:0;height:auto!important;background:#fff;color:#111;${font}${size}line-height:1.45;word-wrap:break-word;overflow-wrap:anywhere}body{padding:2px}img{max-width:100%;height:auto}pre{white-space:pre-wrap}blockquote[type=cite]{margin:0 0 0 4px;padding-left:10px;border-left:3px solid #9ab}table{max-width:100%}</style></head><body>${clean}<i id="noix-end"></i></body></html>`;
}

function hasRemote(html) {
  return /<img[^>]+src\s*=\s*["']?\s*https?:/i.test(html) || /url\(\s*['"]?https?:/i.test(html) || /background\s*=\s*["']?https?:/i.test(html);
}

// Aktuell svephanterare (sätts av MessageView på mobil); iframens pekhändelser skickas hit
export const swipeBus = { h: null };

function HtmlFrame({ html, allowRemote, cid }) {
  const ref = useRef();
  useEffect(() => {
    const f = ref.current;
    if (!f) return;
    let ro = null, timer = null, hooked = null, alive = true;
    const hook = (d) => {
      if (hooked === d) return;
      hooked = d;
      const fit = () => {
        if (!alive || !d.body) return;
        // Breda nyhetsbrev skalas ner så att de ryms, i stället för att man måste skrolla i sidled
        d.body.style.zoom = 1;
        const w = f.clientWidth, full = Math.max(d.body.scrollWidth, d.documentElement.scrollWidth);
        const z = w && full > w + 2 ? Math.max(0.4, w / full) : 1;
        if (z < 1) d.body.style.zoom = z;
        const h = Math.max(40, Math.ceil(d.body.getBoundingClientRect().height));
        if (f._h !== h) { f._h = h; f.style.height = h + 'px'; }
      };
      fit();
      f.classList.add('shown');
      let raf = 0;
      ro = new ResizeObserver(() => { if (!raf) raf = requestAnimationFrame(() => { raf = 0; fit(); }); });
      ro.observe(d.body); ro.observe(f);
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
      const o = { passive: true };
      const se = () => d.scrollingElement || d.documentElement;
      d.addEventListener('touchstart', (e) => swipeBus.h && swipeBus.h.start(e.touches[0].screenX, e.touches[0].screenY, se()), o);
      d.addEventListener('touchmove', (e) => swipeBus.h && swipeBus.h.move(e.touches[0].screenX, e.touches[0].screenY), o);
      d.addEventListener('touchend', () => swipeBus.h && swipeBus.h.end(), o);
      d.addEventListener('touchcancel', () => swipeBus.h && swipeBus.h.end(true), o);
    };
    // Brevet visas så snart texten är tolkad. Bilderna fylls i efter hand.
    const look = () => { const d = f.contentDocument; if (d && d.body && d.getElementById('noix-end')) hook(d); else timer = setTimeout(look, 16); };
    f.srcdoc = buildDoc(html, { allowRemote, cid, s: getSettings() });
    look();
    return () => { alive = false; clearTimeout(timer); ro && ro.disconnect(); };
  }, [html, allowRemote]);
  return <iframe key={String(allowRemote)} ref={ref} sandbox="allow-same-origin allow-popups" title="Brevinnehåll" />;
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
  const { cid, atts } = useMemo(() => {
    const cid = {}, atts = [];
    const low = html ? html.toLowerCase() : '';
    for (const a of parsed.attachments || []) {
      const id = a.contentId && a.contentId.replace(/^<|>$/g, '').toLowerCase();
      if (id && low.includes('cid:' + id)) cid[id] = URL.createObjectURL(new Blob([a.content], { type: a.mimeType }));
      else atts.push(a);
    }
    return { cid, atts };
  }, [parsed]);
  useEffect(() => () => Object.values(cid).forEach((u) => URL.revokeObjectURL(u)), [cid]);
  const usePlain = plain || !html;
  return (
    <>
      {remote ? (
        <div class="banner">
          <Icon name="image" size={16} /><span class="grow">Bilder är dolda så att avsändaren inte kan se att du öppnat brevet.</span>
          <button class="go" onClick={() => setRemoteOk(true)}>Visa bilder</button>
          <button onClick={() => { setSettings({ trustedSenders: [...s.trustedSenders, (m.fromAddr || '').toLowerCase()] }); setRemoteOk(true); }} title={m.fromAddr}>Alltid från avsändaren</button>
        </div>
      ) : null}
      <Attachments list={atts} />
      {showHeaders ? <pre class="logbox" style={{ margin: '10px 18px 0', height: 'auto', maxHeight: '240px' }}>{(parsed.headers || []).map((h) => h.originalKey + ': ' + h.value).join('\n')}</pre> : null}
      <div class="msg-body">
        {usePlain ? <PlainBody text={parsed.text || ''} /> : <HtmlFrame html={html} allowRemote={allowRemote} cid={cid} />}
      </div>
      {!compact ? (
        <div class="msg-links">
          {html && parsed.text ? <a href="#" onClick={(e) => { e.preventDefault(); setPlain(!plain); }}>{plain ? 'Visa som HTML' : 'Visa som ren text'}</a> : null}
          <a href="#" onClick={(e) => { e.preventDefault(); setShowHeaders(!showHeaders); }}>{showHeaders ? 'Dölj rubriker' : 'Visa alla rubriker'}</a>
        </div>
      ) : null}
    </>
  );
}

function Header({ m, onClick, collapsed, parsed, inThread }) {
  const acc = getAccount(m.accountId);
  const [all, setAll] = useState(false);
  const mine = getAccounts().map((a) => a.email.toLowerCase());
  const nm = (a) => (mine.includes((a.address || '').toLowerCase()) ? 'mig' : a.name || a.address);
  const full = (l) => (l || []).map((a) => (a.name ? `${a.name} <${a.address}>` : a.address)).join(', ');
  const bcc = (parsed && parsed.bcc) || [];
  const short = [...(m.to || []), ...(m.cc || [])];
  return (
    <div class="msg-head" onClick={onClick}>
      {!inThread ? <h1 class="subj">{m.subject || '(inget ämne)'}</h1> : null}
      <div class="who">
        {getSettings().showAvatars ? <Avatar name={m.fromName} addr={m.fromAddr} size={collapsed ? 30 : 42} /> : null}
        <div class="meta">
          <div class="fr"><span class="nm">{m.fromName || m.fromAddr}</span>{m.fromName && !collapsed ? <span class="ad">{m.fromAddr}</span> : null}</div>
          {collapsed ? <div class="snip">{m.snippet}</div> : !all ? (
            <button class="rc" title="Visa alla mottagare" onClick={(e) => { e.stopPropagation(); setAll(true); }}>till {short.slice(0, 3).map(nm).join(', ') || 'okänd'}{short.length > 3 ? ` och ${short.length - 3} till` : ''} <Icon name="chevronDown" size={12} /></button>
          ) : (
            <dl class="rcs" onClick={(e) => e.stopPropagation()}>
              <dt>Från</dt><dd>{full([{ name: m.fromName, address: m.fromAddr }])}</dd>
              <dt>Till</dt><dd>{full(m.to) || '–'}</dd>
              {m.cc && m.cc.length ? <><dt>Kopia</dt><dd>{full(m.cc)}</dd></> : null}
              {bcc.length ? <><dt>Dold kopia</dt><dd>{full(bcc)}</dd></> : null}
              <dt>Datum</dt><dd>{fmtFull(m.date)}</dd>
            </dl>
          )}
        </div>
        <div class="side">
          <div class="dt">{fmtFull(m.date)}</div>
          {!collapsed ? <div class="labels-row">{acc && getAccounts().length > 1 ? <span class="chip acc"><i style={{ background: acc.color || colorFor(acc.email) }} />{acc.name || acc.email}</span> : null}{(m.labels || []).map((l) => <span class="chip">{l}</span>)}</div> : null}
        </div>
      </div>
    </div>
  );
}

const isDraft = (m) => { const f = mail.getFolders(m.accountId).find((x) => x.path === m.folder); return !!(f && f.role === 'drafts'); };
const compose = (m, mode) => replyDraft(m, mode).then(openComposer);

function moreMenu(m) {
  const read = m.flags.includes('\\Seen');
  return [
    { label: read ? 'Markera som oläst' : 'Markera som läst', icon: read ? 'unreadIc' : 'read', action: () => actions.setRead([m], !read) },
    app.mobile && { label: 'Flytta till', icon: 'move', sub: () => moveMenuItems([m]) },
    app.mobile && { label: 'Arkivera', icon: 'archive', action: () => actions.archive([m]) },
    { label: 'Skräppost', icon: 'junk', action: () => actions.junk([m]) },
    '-',
    { label: 'Skriv ut', icon: 'print', kb: MOD + 'P', action: () => printMessage(m) },
    { label: 'Spara som .eml…', icon: 'save', action: () => saveEml(m) },
    { label: 'Visa källkod', icon: 'code', action: () => showSource(m) },
    platform.window && platform.window.openWindow && !app.mobile && { label: 'Öppna i nytt fönster', icon: 'window', action: () => popOut(m) },
    m.unsubscribe && { label: 'Avsluta prenumeration', icon: 'close', action: () => { const u = (m.unsubscribe.match(/<(https?:[^>]+)>/) || m.unsubscribe.match(/<(mailto:[^>]+)>/) || [])[1]; if (!u) return; if (u.startsWith('mailto:')) openComposer(mailtoDraft(u)); else platform.openExternal(u); } },
  ];
}

const Act = ({ icon, label, text, fn, on, cls = '' }) => <button class={cls + (on ? ' on' : '')} title={label} aria-label={label} onClick={fn}><Icon name={icon} size={app.mobile ? 22 : 17} />{text ? <span>{text}</span> : null}</button>;

export function MessageActions({ m, onClose, pos }) {
  useApp('list');
  const flagged = m.flags.includes('\\Flagged');
  const draft = isDraft(m);
  if (app.mobile) return (
    <div class="msg-actions">
      <Act icon="back" label="Tillbaka" fn={onClose} />
      <span class="grow pos">{pos}</span>
      <Act icon="archive" label="Arkivera" fn={() => actions.archive([m])} />
      <Act icon="trash" label="Ta bort" fn={() => actions.deleteSel([m])} />
      <Act icon={flagged ? 'starFill' : 'star'} label="Stjärnmärk" on={flagged} fn={() => actions.toggleFlag([m])} />
      <Act icon="more" label="Mer" fn={(e) => openMenu(e, moreMenu(m))} />
    </div>
  );
  return (
    <div class="msg-actions">
      {draft ? <Act cls="pri" icon="compose" label="Redigera utkastet" text="Redigera" fn={() => draftFromExisting(m).then(openComposer).catch(errToast)} /> : null}
      <Act cls={draft ? '' : 'pri'} icon="reply" label={`Svara (${MOD}R)`} text="Svara" fn={() => compose(m, 'reply')} />
      <Act icon="replyAll" label={`Svara alla (${MOD}Shift+R)`} text="Svara alla" fn={() => compose(m, 'all')} />
      <Act icon="forward" label={`Vidarebefordra (${MOD}L)`} text="Vidarebefordra" fn={() => compose(m, 'forward')} />
      <span class="grow" />
      <Act icon="archive" label="Arkivera (A)" fn={() => actions.archive([m])} />
      <Act icon="trash" label="Ta bort (Delete)" fn={() => actions.deleteSel([m])} />
      <Act icon="move" label="Flytta till mapp" fn={(e) => openMenu(e, moveMenuItems([m]))} />
      <Act icon={flagged ? 'flagFill' : 'flag'} label={flagged ? 'Ta bort flagga (S)' : 'Flagga (S)'} on={flagged} fn={() => actions.toggleFlag([m])} />
      <Act icon="more" label="Mer" fn={(e) => openMenu(e, moreMenu(m))} />
    </div>
  );
}

// Mobilens svarsknappar längst ner, inom räckhåll för tummen
function ReplyBar({ m }) {
  if (isDraft(m)) return <div class="replybar"><button class="pri" onClick={() => draftFromExisting(m).then(openComposer).catch(errToast)}><Icon name="compose" size={20} />Redigera utkastet</button></div>;
  return (
    <div class="replybar">
      <button class="pri" onClick={() => compose(m, 'reply')}><Icon name="reply" size={20} />Svara</button>
      <button onClick={() => compose(m, 'all')}><Icon name="replyAll" size={20} />Svara alla</button>
      <button aria-label="Vidarebefordra" onClick={() => compose(m, 'forward')}><Icon name="forward" size={20} /></button>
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
    const ts = (e) => { if (e.target.closest('.msg-actions, .replybar, input, textarea, [contenteditable]')) return; h.start(e.touches[0].screenX, e.touches[0].screenY, null); };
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

export function MessageView({ messageKey, onClose, swipe }) {
  useApp('read');
  const paneRef = useRef();
  const row = rowByKey(messageKey);
  const thread = row && row._thread ? [...row._thread].sort((a, b) => a.date - b.date) : null;
  const isOpen = (x, list) => x.key === messageKey || !x.flags.includes('\\Seen') || x === list[list.length - 1];
  // Redan hämtade brev visas i samma bildruta, utan laddningsskelett
  const fromCache = () => {
    if (!row) return null;
    const list = thread || [row];
    const out = [];
    for (const x of list) {
      let parsed = null;
      if (!thread || isOpen(x, list)) { const c = mail.cachedMessage(x.key); if (!c) return null; parsed = c.parsed; }
      out.push({ m: x, parsed });
    }
    return { items: out, m: row, key: messageKey };
  };
  const [toggled, setToggled] = useState({});
  const [state0, setState] = useState(() => fromCache() || { loading: true, key: messageKey });
  const state = state0.key === messageKey ? state0 : fromCache() || { loading: true, key: messageKey };

  useEffect(() => {
    let alive = true;
    setToggled({});
    const hit = fromCache();
    if (hit) setState(hit);
    else {
      setState({ loading: true, key: messageKey });
      (async () => {
        try {
          const m = row || await store.getMessage(messageKey);
          if (!m) throw new Error('Brevet finns inte längre.');
          const list = thread || [m];
          const items = await Promise.all(list.map(async (x) => ({ m: x, parsed: !thread || isOpen(x, list) ? (await mail.openMessage(x)).parsed : null })));
          if (alive) setState({ items, m, key: messageKey });
        } catch (e) { if (alive) setState({ error: e.message, m: row, key: messageKey }); }
      })();
    }
    const near = [1, -1, 2].map((d) => neighbor(messageKey, d)).filter(Boolean);
    const t = setTimeout(() => mail.prefetch(near), 120);
    return () => { alive = false; clearTimeout(t); };
  }, [messageKey, row && row._thread && row._thread.length]);

  useSwipeNav(paneRef, messageKey, swipe);
  const idx = swipe ? app.rows.findIndex((x) => x.key === messageKey) : -1;
  const main = state.items ? state.items[state.items.length - 1].m : row;
  let body;
  if (state.error) body = <div class="empty"><Icon name="info" size={40} /><div>{state.error}</div>{onClose ? <button class="btn" onClick={onClose}>Tillbaka</button> : null}</div>;
  else if (state.loading) body = (
    <div class="msg-scroll">
      {row ? <Header m={row} /> : null}
      <div class="skel"><i class="m" /><i /><i class="m" /><i class="s" /></div>
    </div>
  );
  else body = (
    <div class="msg-scroll" key={messageKey} onScroll={(ev) => chromeScroll(ev.currentTarget)}>
      {state.items.length === 1 ? <><Header m={state.items[0].m} parsed={state.items[0].parsed} /><MessageBody m={state.items[0].m} parsed={state.items[0].parsed} /></> : (
        <>
          <div class="msg-head thread"><h1 class="subj">{state.m.subject || '(inget ämne)'}</h1><div class="muted">{state.items.length} brev i konversationen</div></div>
          {state.items.map((it) => {
            const open = it.parsed && toggled[it.m.key] !== false;
            return (
              <div class={'thread-item' + (open ? '' : ' collapsed')} key={it.m.key}>
                <Header m={it.m} inThread collapsed={!open} parsed={it.parsed} onClick={async () => {
                  if (!it.parsed) { try { it.parsed = (await mail.openMessage(it.m)).parsed; } catch (e) { return errToast(e); } setToggled((t) => ({ ...t, [it.m.key]: true })); } else setToggled((t) => ({ ...t, [it.m.key]: !open }));
                }} />
                {open ? <MessageBody m={it.m} parsed={it.parsed} compact /> : null}
              </div>
            );
          })}
        </>
      )}
    </div>
  );
  return (
    <div class="pane readpane grow" ref={paneRef}>
      {main ? <MessageActions m={main} onClose={onClose} pos={idx >= 0 ? `${idx + 1} av ${app.rows.length}` : ''} /> : null}
      {body}
      {app.mobile && main ? <ReplyBar m={main} /> : null}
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
