import { useEffect, useState, useRef, useMemo } from 'preact/hooks';
import { Icon } from './icons.jsx';
import { app, bump, useApp, setView, refreshList, actions, openDialog, closeDialog, selectedMessages, openMenu, closeMenu, toast, errToast, rowByKey, viewTitle, selectAll, setSetting, promptDlg, setImmersive } from './state.js';
import { getSettings, setSettings, effective, baseTextPx } from './settings.js';
import { THEMES, THEME_GROUPS, themeById, themeCss } from './themes.js';
import { mail } from '../core/mail.js';
import { getAccounts, getAccount } from '../core/accounts.js';
import { platform } from '../core/platform.js';
import { Sidebar, FolderTree, SideRail, sidebarMode, setSidebarMode, cycleSidebar } from './components/sidebar.jsx';
import { MessageList, messageMenu, moveMenuItems, openMdiMessage } from './components/list.jsx';
import { MessageView, SourceDialog, printMessage } from './components/message.jsx';
import { Composer } from './components/composer.jsx';
import { SettingsDialog } from './components/settings.jsx';
import { AccountDialog } from './components/account.jsx';
import { SyncDialog } from './components/sync.jsx';
import { GlobalMenu, Toasts, Splitter, ConfirmDialog, PromptDialog, InnerWindow, saveMdi } from './components/common.jsx';
import { newDraft, openComposer, replyDraft, closeComposer, draftFromExisting } from './compose.js';
import { MOD, modKey, debounce } from './util.js';
import { VERSION } from './version.js';

// ---------- CSS-variabler från tema och inställningar ----------
export function applyTheme(s, e) {
  const t = e.themeObj;
  let css = themeCss(t);
  if (s.accent) css += `--accent:${s.accent};--sel:${s.accent};--link:${s.accent};`;
  if (s.fontUi) css += `--font-ui:${s.fontUi};`;
  if (s.sizeUi) css += `--size-ui:${s.sizeUi}px;`;
  if (s.fontList) css += `--font-list-u:${s.fontList};`;
  if (s.sizeList) css += `--size-list:${s.sizeList}px;`;
  if (s.fontMsg) css += `--font-msg-u:${s.fontMsg};`;
  if (s.sizeMsg) css += `--size-msg:${s.sizeMsg}px;`;
  if (s.fontCompose) css += `--font-compose:${s.fontCompose};`;
  if (s.sizeCompose) css += `--size-compose:${s.sizeCompose}px;`;
  if (s.fontMono) css += `--font-mono-u:${s.fontMono};`;
  css += `--zoom:${(s.zoom || 100) / 100};`;
  css += `--size:${baseTextPx(s, app.mobile)}px;`;
  let el = document.getElementById('noix-theme');
  if (!el) { el = document.createElement('style'); el.id = 'noix-theme'; document.head.appendChild(el); }
  el.textContent = `:root{${css}}`;
  document.documentElement.style.colorScheme = t.dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = /^#/.test(t.vars.title) ? t.vars.title : t.vars.accent;
  if (platform.setThemeColor) platform.setThemeColor(t.vars, !!t.dark);
}

// ---------- Titelrad ----------
function TitleBar({ e, title }) {
  const [focused, setFocused] = useState(true);
  useEffect(() => {
    const f = () => setFocused(true), b = () => setFocused(false);
    window.addEventListener('focus', f); window.addEventListener('blur', b);
    return () => { window.removeEventListener('focus', f); window.removeEventListener('blur', b); };
  }, []);
  if (!platform.window || getSettings().windowFrame === 'system' || platform.isMobile) return null;
  const w = platform.window;
  const mac = ['macmodern', 'yosemite', 'aqua', 'metal'].includes(e.themeObj.chrome);
  const ctrls = mac ? null : (
    <div class="wc">
      <button onClick={() => w.minimize()} title="Minimera"><Icon name="min" size={14} /></button>
      <button onClick={() => w.maximize()} title="Maximera"><Icon name="max" size={12} /></button>
      <button class="x" onClick={() => w.close()} title="Stäng"><Icon name="close" size={14} /></button>
    </div>
  );
  return (
    <div class={'titlebar' + (focused ? '' : ' inactive')} onDblClick={() => w.maximize()}>
      {mac ? (
        <div class="lights"><button class="l1" onClick={() => w.close()} title="Stäng" /><button class="l2" onClick={() => w.minimize()} title="Minimera" /><button class="l3" onClick={() => w.maximize()} title="Zooma" /></div>
      ) : <img class="appicon" src="icon.png" alt="" />}
      <div class="ttl">{title}</div>
      {ctrls || <div style={{ width: '60px' }} />}
    </div>
  );
}

// ---------- Menyrad ----------
function themeMenu() {
  const s = getSettings();
  return [
    { label: 'Överraska mig vid start', check: s.surprise, action: () => setSetting({ surprise: !s.surprise }) },
    { label: 'Slumpa ett tema nu', icon: 'sparkle', action: () => { const t = THEMES[Math.floor(Math.random() * THEMES.length)]; setSetting({ theme: t.id }); toast('Tema: ' + t.name); } },
    { label: 'Fler temainställningar…', icon: 'palette', action: () => openDialog({ type: 'settings', page: 'tema' }) },
    '-',
    ...THEME_GROUPS.map((g) => ({ label: g, sub: THEMES.filter((t) => t.group === g).map((t) => ({ label: t.name, check: s.theme === t.id, action: () => setSetting({ theme: t.id }) })) })),
  ];
}

function layoutMenu() {
  const s = getSettings();
  const e = effective(s);
  const L = (k, v, label) => ({ label, check: e[k] === v, action: () => setSetting({ [k]: v, themeLayout: false }) });
  return [
    { header: 'Layout' }, L('layout', 'three', 'Tre kolumner'), L('layout', 'classic', 'Klassisk'), L('layout', 'wide', 'Bred'), L('layout', 'list', 'Bara lista'), L('layout', 'mdi', 'Fönster i fönster'), L('layout', 'web', 'Webbmejl'),
    { header: 'Lista' }, L('listStyle', 'cards', 'Kort'), L('listStyle', 'twoline', 'Två rader'), L('listStyle', 'table', 'Tabell'),
    { header: 'Verktygsfält' }, L('toolbar', 'big', 'Stora knappar'), L('toolbar', 'small', 'Små ikoner'), L('toolbar', 'icons', 'Ikoner'), L('toolbar', 'text', 'Text'), L('toolbar', 'hidden', 'Dolt'),
    '-',
    { label: 'Låt temat bestämma', check: s.themeLayout, action: () => setSetting({ themeLayout: !s.themeLayout }) },
  ];
}

export function menus() {
  const s = getSettings();
  const e = effective(s);
  const msgs = selectedMessages();
  const one = msgs.length === 1 ? msgs[0] : null;
  const v = app.view;
  const acc = v.accountId ? getAccount(v.accountId) : null;
  return [
    ['Arkiv', [
      { label: 'Nytt brev', icon: 'compose', kb: MOD + 'N', action: () => openComposer(newDraft()) },
      { label: 'Hämta post', icon: 'getMail', kb: 'F5', action: () => actions.checkMail() },
      '-',
      { label: 'Spara som .eml…', icon: 'save', disabled: !one, action: async () => { const { raw } = await mail.openMessage(one); platform.saveFile((one.subject || 'brev').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 80) + '.eml', raw, 'message/rfc822'); } },
      { label: 'Skriv ut…', icon: 'print', kb: MOD + 'P', disabled: !one, action: () => printMessage(one) },
      '-',
      { label: 'Synka konton mellan enheter…', icon: 'sync', action: () => openDialog({ type: 'sync' }) },
      { label: 'Inställningar…', icon: 'settings', kb: MOD + ',', action: () => openDialog({ type: 'settings' }) },
      platform.window && { label: 'Avsluta', icon: 'close', action: () => platform.window.quit ? platform.window.quit() : platform.window.close() },
    ]],
    ['Redigera', [
      { label: 'Markera alla', kb: MOD + 'A', action: selectAll },
      { label: 'Sök', icon: 'search', kb: MOD + 'F', action: () => { const el = document.querySelector('.search input, .msearch input'); el && el.focus(); } },
      '-',
      { label: 'Ta bort', icon: 'trash', kb: 'Del', disabled: !msgs.length, action: () => actions.deleteSel() },
    ]],
    ['Visa', [
      ...layoutMenu(),
      '-',
      { label: 'Mappfältet', sub: [
        { label: 'Hela', check: (getSettings().sidebarMode || 'full') === 'full', action: () => setSidebarMode('full') },
        { label: 'Bara ikoner', check: getSettings().sidebarMode === 'rail', action: () => setSidebarMode('rail') },
        { label: 'Dolt', check: getSettings().sidebarMode === 'hidden', action: () => setSidebarMode('hidden') },
        '-',
        { label: 'Dölj i Alla inkorgar', check: !!getSettings().sidebarAutoHide, action: () => { setSettings({ sidebarAutoHide: !getSettings().sidebarAutoHide }); bump(); } },
      ], kb: MOD + 'Shift+B' },
      { label: 'Menyrad', check: e.showMenubar, action: () => setSetting({ menubar: e.showMenubar ? 'off' : 'on' }) },
      { label: 'Statusrad', check: e.showStatusbar, action: () => setSetting({ statusbar: e.showStatusbar ? 'off' : 'on' }) },
      { label: 'Konversationer', check: s.threads, action: () => { setSettings({ threads: !s.threads }); refreshList(); } },
      '-',
      { label: 'Zooma in', kb: MOD + '+', action: () => setSetting({ zoom: Math.min(200, s.zoom + 10) }) },
      { label: 'Zooma ut', kb: MOD + '-', action: () => setSetting({ zoom: Math.max(60, s.zoom - 10) }) },
      { label: 'Normal storlek', kb: MOD + '0', action: () => setSetting({ zoom: 100 }) },
    ]],
    ['Tema', themeMenu()],
    ['Mapp', [
      { label: 'Ny mapp…', icon: 'plus', disabled: !acc || acc.type === 'pop3', action: async () => { const n = await promptDlg('Namn på ny mapp:'); if (n) mail.createFolder(acc, n).catch(errToast); } },
      { label: 'Markera alla som lästa', icon: 'read', disabled: !acc, action: () => mail.markFolderRead(acc, v.path).then(refreshList) },
      { label: 'Uppdatera mappen', icon: 'refresh', disabled: !acc, action: () => mail.syncBox(acc, v.path).then(refreshList).catch(errToast) },
    ]],
    ['Meddelande', [
      { label: 'Svara', icon: 'reply', kb: MOD + 'R', disabled: !one, action: () => replyDraft(one, 'reply').then(openComposer) },
      { label: 'Svara alla', icon: 'replyAll', kb: MOD + 'Shift+R', disabled: !one, action: () => replyDraft(one, 'all').then(openComposer) },
      { label: 'Vidarebefordra', icon: 'forward', kb: MOD + 'L', disabled: !one, action: () => replyDraft(one, 'forward').then(openComposer) },
      '-',
      { label: 'Markera som läst', icon: 'read', kb: MOD + 'Q', disabled: !msgs.length, action: () => actions.setRead(msgs, true) },
      { label: 'Markera som oläst', icon: 'unreadIc', kb: MOD + 'U', disabled: !msgs.length, action: () => actions.setRead(msgs, false) },
      { label: 'Flagga / ta bort flagga', icon: 'flag', kb: 'Insert', disabled: !msgs.length, action: () => actions.toggleFlag(msgs) },
      { label: 'Flytta till', icon: 'move', disabled: !msgs.length, sub: () => moveMenuItems(msgs) },
      { label: 'Arkivera', icon: 'archive', kb: 'A', disabled: !msgs.length, action: () => actions.archive(msgs) },
      { label: 'Skräppost', icon: 'junk', kb: 'J', disabled: !msgs.length, action: () => actions.junk(msgs) },
      '-',
      { label: 'Visa källkod', icon: 'code', disabled: !one, action: async () => { const { raw } = await mail.openMessage(one); openDialog({ type: 'source', raw }); } },
    ]],
    ['Verktyg', [
      { label: 'Konton…', icon: 'user', action: () => openDialog({ type: 'settings', page: 'konton' }) },
      { label: 'Lägg till konto…', icon: 'plus', action: () => openDialog({ type: 'account' }) },
      { label: 'Synka konton mellan enheter…', icon: 'sync', action: () => openDialog({ type: 'sync' }) },
      '-',
      { label: 'Inställningar…', icon: 'settings', action: () => openDialog({ type: 'settings' }) },
    ]],
    ['Hjälp', [
      { label: 'Söktips', icon: 'search', action: () => openDialog({ type: 'confirm', text: 'Söktips:\n\nfrån:anna – avsändare\ntill:pelle – mottagare\nämne:"möte imorgon" – ämnesrad (fras med citattecken)\nhar:bilaga – brev med bilagor\nbilaga:pdf – bilagans filnamn\när:oläst / är:läst / är:flaggad\nefter:2026-01-01  före:2026-06-30  datum:idag / igår / vecka / månad\ni:skickat – mapp\nkonto:jobbet – konto\netikett:kvitton – Gmail-etikett\nstörre:5M / mindre:100k – storlek\n-ord – utesluter brev med ordet\n\nAllt kombineras: från:ica har:bilaga efter:2026-11\nKlicka "Sök på servern" för att även söka i äldre brev som inte hämtats.', okText: 'Stäng', resolve: () => {} }) },
      { label: 'Kortkommandon', icon: 'info', action: () => openDialog({ type: 'confirm', text: `${MOD}N  Nytt brev\n${MOD}R  Svara\n${MOD}Shift+R  Svara alla\n${MOD}L  Vidarebefordra\n${MOD}F  Sök\n${MOD}Q / ${MOD}U  Läst / oläst\nInsert eller S  Flagga\nDelete  Ta bort\nA  Arkivera\nJ  Skräppost\nF5  Hämta post\n${MOD}P  Skriv ut\n${MOD},  Inställningar\nPilar, Page Up/Down, Home/End  Flytta i listan\nEnter  Öppna i eget fönster`, okText: 'Stäng', resolve: () => {} }) },
      '-',
      { label: 'Om Noixerus E-post', icon: 'info', action: () => openDialog({ type: 'settings', page: 'om' }) },
    ]],
  ];
}

function MenuBar() {
  const [open, setOpen] = useState(null);
  const list = menus();
  return (
    <div class="menubar" onMouseLeave={() => {}}>
      {list.map(([name, items], i) => (
        <div class={open && open.i === i ? 'open' : ''}
          onMouseDown={(ev) => { const r = ev.currentTarget.getBoundingClientRect(); if (open && open.i === i) { setOpen(null); closeMenu(); return; } setOpen({ i }); app.menu = { x: r.left, y: r.bottom, items, onClose: () => setOpen(null) }; bump(); }}
          onMouseEnter={(ev) => { if (app.menu && open) { const r = ev.currentTarget.getBoundingClientRect(); setOpen({ i }); app.menu = { x: r.left, y: r.bottom, items }; bump(); } }}>
          {name}
        </div>
      ))}
      {open && !app.menu ? (setTimeout(() => setOpen(null), 0), null) : null}
    </div>
  );
}

// ---------- Verktygsfält ----------
function Toolbar({ e }) {
  const msgs = selectedMessages();
  const one = msgs.length === 1 ? msgs[0] : null;
  const [q, setQ] = useState(app.query);
  useEffect(() => setQ(app.query), [app.query]);
  const run = useMemo(() => debounce((val) => { app.query = val.trim(); app.serverHits = null; refreshList(); }, 220), []);
  const B = ({ icon, label, onClick, disabled, kb }) => <button class="tbtn" disabled={disabled} onClick={onClick} title={label + (kb ? ` (${kb})` : '')}><Icon name={icon} size={18} /><span>{label}</span></button>;
  return (
    <div class="toolbar">
      <B icon="getMail" label="Hämta" onClick={() => actions.checkMail()} kb="F5" />
      <B icon="newMail" label="Nytt brev" onClick={() => openComposer(newDraft())} kb={MOD + 'N'} />
      <div class="tsep" />
      <B icon="reply" label="Svara" disabled={!one} onClick={() => replyDraft(one, 'reply').then(openComposer)} />
      <B icon="replyAll" label="Svara alla" disabled={!one} onClick={() => replyDraft(one, 'all').then(openComposer)} />
      <B icon="forward" label="Vidarebef." disabled={!one} onClick={() => replyDraft(one, 'forward').then(openComposer)} />
      <div class="tsep" />
      <B icon="archive" label="Arkivera" disabled={!msgs.length} onClick={() => actions.archive()} />
      <B icon="junk" label="Skräp" disabled={!msgs.length} onClick={() => actions.junk()} />
      <B icon="trash" label="Ta bort" disabled={!msgs.length} onClick={() => actions.deleteSel()} kb="Del" />
      <B icon="move" label="Flytta" disabled={!msgs.length} onClick={(ev) => openMenu(ev, moveMenuItems(msgs))} />
      <B icon="flag" label="Flagga" disabled={!msgs.length} onClick={() => actions.toggleFlag()} />
      {e.toolbar === 'big' ? <B icon="print" label="Skriv ut" disabled={!one} onClick={() => printMessage(one)} /> : null}
      <div class="search">
        <Icon name="search" size={16} />
        <input type="search" placeholder="Sök (t.ex. från:anna har:bilaga)" value={q} onInput={(ev) => { setQ(ev.target.value); run(ev.target.value); }}
          onKeyDown={(ev) => { if (ev.key === 'Enter' && ev.shiftKey) actions.serverSearch(); if (ev.key === 'Escape') { setQ(''); app.query = ''; app.serverHits = null; refreshList(); } }} />
        {q ? <button class="clr" onClick={() => { setQ(''); app.query = ''; app.serverHits = null; refreshList(); }}><Icon name="close" size={14} /></button> : null}
      </div>
      <button class="tbtn" title="Tema" onClick={(ev) => openMenu(ev, themeMenu())}><Icon name="palette" size={18} /><span>Tema</span></button>
      <button class="tbtn" title="Inställningar" onClick={() => openDialog({ type: 'settings' })}><Icon name="settings" size={18} /><span>Inställn.</span></button>
    </div>
  );
}

function StatusBar() {
  const accs = getAccounts();
  const syncing = accs.filter((a) => (mail.status.get(a.id) || {}).state === 'sync');
  const errs = accs.filter((a) => (mail.status.get(a.id) || {}).state === 'error');
  const unread = app.messages.filter((m) => !m.flags.includes('\\Seen')).length;
  return (
    <div class="statusbar">
      <span>{app.selected.size > 1 ? `${app.selected.size} markerade · ` : ''}{app.messages.length} brev, {unread} olästa</span>
      {syncing.length ? <span><Icon name="refresh" size={12} className="spin" /> Hämtar {syncing.map((a) => a.name || a.email).join(', ')}…</span> : <span>{accs.length ? 'Klar' : 'Inga konton'}</span>}
      {errs.length ? <span class="err" title={errs.map((a) => a.email + ': ' + mail.status.get(a.id).error).join('\n')}>⚠ {errs.length} konto{errs.length > 1 ? 'n' : ''} med fel</span> : null}
    </div>
  );
}

// ---------- Läsruta / skrivruta ----------
function ReadArea({ style }) {
  const c = app.composers[app.composers.length - 1];
  if (c) return <div class="pane grow" style={style}><Composer key={c.id} draft={c} /></div>;
  if (app.openKey && app.selected.size <= 1) return <MessageView messageKey={app.openKey} onClose={() => { app.openKey = null; app.mobileScreen = 'list'; bump(); }} />;
  return (
    <div class="pane readpane grow" style={style}>
      <div class="empty">
        <div class="big"><Icon name="mail" size={64} /></div>
        {app.selected.size > 1 ? <div>{app.selected.size} brev markerade</div> : <div>Inget brev valt</div>}
        {!getAccounts().length ? <div style={{ marginTop: '14px' }}><button class="btn primary" onClick={() => openDialog({ type: 'account' })}><Icon name="plus" size={16} />Lägg till ditt första konto</button></div> : null}
      </div>
    </div>
  );
}

function useSize(key, def) {
  const s = getSettings();
  return [s[key] || def, (v) => { setSettings({ [key]: Math.round(v) }, { silent: true }); bump(); }];
}

// Mappfältet till vänster: hela trädet med dragbar kant, en smal ikonlist eller inget alls
function SidePane({ fw, setFw, base }) {
  const mode = sidebarMode();
  if (mode === 'hidden') return null;
  if (mode === 'rail') return <SideRail />;
  return <><Sidebar style={{ width: fw + 'px', flex: 'none' }} /><Splitter onStart={() => (base.current.f = fw)} onDrag={(d) => setFw(Math.max(140, Math.min(600, base.current.f + d)))} onEnd={() => setSettings({})} /></>;
}

function ThreeLayout({ wide }) {
  const [fw, setFw] = useSize('folderWidth', 230);
  const [lw, setLw] = useSize('listWidth', 380);
  const base = useRef({});
  return (
    <div class="main">
      {!wide ? <SidePane fw={fw} setFw={setFw} base={base} /> : null}
      <MessageList style={{ width: lw + 'px', flex: 'none' }} />
      <Splitter onStart={() => (base.current.l = lw)} onDrag={(d) => setLw(Math.max(220, Math.min(1400, base.current.l + d)))} onEnd={() => setSettings({})} />
      <ReadArea />
    </div>
  );
}

function ClassicLayout({ wide }) {
  const [fw, setFw] = useSize('folderWidth', 230);
  const [ph, setPh] = useSize('previewHeight', 55);
  const base = useRef({});
  return (
    <div class="main">
      {!wide ? <SidePane fw={fw} setFw={setFw} base={base} /> : null}
      <div class="right-stack" id="rstack">
        <MessageList style={{ flex: `0 0 ${100 - ph}%`, borderRight: 0 }} showHead={false} />
        <Splitter horizontal onStart={() => (base.current.p = ph)} onDrag={(d) => { const h = document.getElementById('rstack').clientHeight; setPh(Math.max(15, Math.min(85, base.current.p - (d / h) * 100))); }} onEnd={() => setSettings({})} />
        <ReadArea style={{ borderTop: '1px solid var(--border)' }} />
      </div>
    </div>
  );
}

function ListLayout() {
  const [fw, setFw] = useSize('folderWidth', 230);
  const base = useRef({});
  const showRead = app.composers.length || app.openKey;
  return (
    <div class="main">
      <SidePane fw={fw} setFw={setFw} base={base} />
      {showRead ? (
        <div class="right-stack">
          {!app.composers.length ? <div class="list-foot" style={{ borderTop: 0, borderBottom: '1px solid var(--border)' }}><button onClick={() => { app.openKey = null; bump(); }}>← Tillbaka till listan</button></div> : null}
          <ReadArea />
        </div>
      ) : <MessageList style={{ flex: 1, borderRight: 0 }} />}
    </div>
  );
}

function WebLayout({ e }) {
  const accs = getAccounts();
  const showRead = app.composers.length || app.openKey;
  const a = accs[0];
  return (
    <>
      <div class="webbanner"><span class="logo">noixerus<span style={{ fontWeight: 400 }}>mail</span></span><span class="who">{a ? a.email : ''} · <a href="#" style={{ color: 'inherit' }} onClick={(ev) => { ev.preventDefault(); openDialog({ type: 'settings' }); }}>Alternativ</a></span></div>
      <div class="webtabs">
        <div class={!showRead ? 'sel' : ''} onClick={() => { app.openKey = null; app.composers = []; bump(); }}>Inkorg</div>
        <div class={app.composers.length ? 'sel' : ''} onClick={() => openComposer(newDraft())}>Skriv</div>
        <div onClick={() => openDialog({ type: 'settings', page: 'mappar' })}>Mappar</div>
        <div onClick={() => openDialog({ type: 'settings' })}>Alternativ</div>
      </div>
      <Toolbar e={e} />
      <div class="main">
        <Sidebar style={{ width: '190px', flex: 'none' }} />
        {showRead ? <div class="right-stack"><ReadArea /></div> : <MessageList style={{ flex: 1, borderRight: 0 }} />}
      </div>
    </>
  );
}

function MdiLayout({ e }) {
  // standardfönster: mappar + brevlåda
  if (!app.mdi.find((w) => w.type === 'folders')) {
    let saved = [];
    try { saved = JSON.parse(localStorage.getItem('noix.mdi') || '[]'); } catch (err) {}
    const f = saved.find((w) => w.type === 'folders') || { x: 8, y: 8, w: 240, h: 420 };
    const m = saved.find((w) => w.type === 'mailbox') || { x: 260, y: 8, w: 640, h: 420 };
    app.mdi = [{ id: 'folders', type: 'folders', ...f, z: 1 }, { id: 'mailbox', type: 'mailbox', ...m, z: 2 }, ...app.mdi.filter((w) => w.type !== 'folders' && w.type !== 'mailbox')];
  }
  const top = app.mdi.reduce((a, b) => (b.z > (a ? a.z : -1) ? b : a), null);
  const focus = (w) => { if (w !== top) { w.z = Date.now(); bump(); } };
  const t = viewTitle();
  const panel = e.themeObj.buttonPanel;
  return (
    <div class="main">
      {panel ? (
        <div class="buttonpanel">
          <button title="Nytt brev" onClick={() => openComposer(newDraft())}><Icon name="compose" size={20} /></button>
          <button title="Hämta post" onClick={() => actions.checkMail()}><Icon name="getMail" size={20} /></button>
          <button title="Inkorg" onClick={() => setView({ kind: 'unified', role: 'inbox' })}><Icon name="inbox" size={20} /></button>
          <button title="Mappar" onClick={() => { const w = app.mdi.find((x) => x.type === 'folders'); w.z = Date.now(); bump(); }}><Icon name="folder" size={20} /></button>
          <button title="Inställningar" onClick={() => openDialog({ type: 'settings' })}><Icon name="settings" size={20} /></button>
        </div>
      ) : null}
      <div class="mdi">
        {app.mdi.map((w) => {
          if (w.type === 'folders') return <InnerWindow key={w.id} win={w} title="Mappar" icon="folder" active={w === top} onFocus={() => focus(w)}><div class="sidebar pane" style={{ flex: 1, border: 0 }}><FolderTree /></div></InnerWindow>;
          if (w.type === 'mailbox') return <InnerWindow key={w.id} win={w} title={typeof t === 'string' ? t : `${t.title} – ${t.sub}`} icon="inbox" active={w === top} onFocus={() => focus(w)}><MessageList style={{ flex: 1, border: 0 }} listStyle={e.listStyle} showHead={false} /></InnerWindow>;
          if (w.type === 'message') {
            const m = rowByKey(w.key);
            return <InnerWindow key={w.id} win={w} title={m ? m.subject || '(inget ämne)' : 'Brev'} icon="mail" active={w === top} onFocus={() => focus(w)} onClose={() => { app.mdi = app.mdi.filter((x) => x !== w); bump(); }}><MessageView messageKey={w.key} /></InnerWindow>;
          }
          if (w.type === 'compose') return <InnerWindow key={w.id} win={w} title={'Nytt brev'} icon="compose" active={w === top} onFocus={() => focus(w)} onClose={() => closeComposer(w.id)}><Composer draft={w.draft} onDone={() => closeComposer(w.id)} /></InnerWindow>;
          return null;
        })}
      </div>
    </div>
  );
}

function closeDrawer() {
  if (app.drawerClosing) return;
  app.drawerClosing = true; bump();
  setTimeout(() => { app.drawer = false; app.drawerClosing = false; bump(); }, 200);
}

function mobileMenu(ev) {
  openMenu(ev, [
    { label: 'Markera alla', action: selectAll },
    app.selected.size && { label: 'Markera som läst', action: () => actions.setRead(selectedMessages(), true) },
    app.selected.size && { label: 'Ta bort markerade', action: () => actions.deleteSel() },
    { label: 'Hämta post', icon: 'refresh', action: () => actions.checkMail() },
    '-',
    ...themeMenu().slice(0, 3),
    { label: 'Synka konton', icon: 'sync', action: () => openDialog({ type: 'sync' }) },
    { label: 'Inställningar', icon: 'settings', action: () => openDialog({ type: 'settings' }) },
  ]);
}

export function mobileScreenName() {
  if (app.mobileScreen === 'compose' && app.composers.length) return 'compose';
  if (app.mobileScreen === 'message' && app.openKey) return 'message';
  return 'list';
}

function MobileLayout({ e }) {
  const scr = mobileScreenName();
  useEffect(() => {
    setImmersive(false);
    if (platform.setThemeColor) platform.setThemeColor(e.themeObj.vars, !!e.themeObj.dark, scr);
  }, [scr, e.themeObj.id]);
  const t = viewTitle();
  const style = e.themeObj.mobile || 'oneui';
  const [q, setQ] = useState(app.query);
  const [searching, setSearching] = useState(!!app.query);
  const run = useMemo(() => debounce((val) => { app.query = val.trim(); app.serverHits = null; refreshList(); }, 250), []);
  if (app.mobileScreen === 'compose' && app.composers.length) {
    const c = app.composers[app.composers.length - 1];
    return <div class="main"><Composer key={c.id} draft={c} /></div>;
  }
  if (app.mobileScreen === 'message' && app.openKey) {
    app._fromMessage = true;
    return <div class="main"><MessageView enter messageKey={app.openKey} swipe={getSettings().swipeReader !== false} onClose={() => { app.mobileScreen = 'list'; app.openKey = null; bump(); }} /></div>;
  }
  const title = typeof t === 'string' ? t : t.title;
  const sub = typeof t === 'string' ? (getAccounts().length > 1 ? 'Alla konton' : (getAccounts()[0] ? getAccounts()[0].name || getAccounts()[0].email : '')) : t.sub;
  const openDrawer = () => { app.drawer = true; bump(); };
  const clearSearch = () => { setQ(''); setSearching(false); app.query = ''; app.serverHits = null; refreshList(); };
  // Textfältet med en x-knapp i samma pill som tömmer sökningen med ett tryck
  const searchInput = (ph, autoFocus) => (
    <>
      <input type="search" placeholder={ph} value={q} autoFocus={autoFocus}
        onInput={(ev) => { setQ(ev.target.value); run(ev.target.value); }}
        onKeyDown={(ev) => { if (ev.key === 'Enter') ev.target.blur(); }} />
      {q ? <button class="clr-m" aria-label="Rensa sökningen" onMouseDown={(ev) => ev.preventDefault()} onClick={() => { setQ(''); app.query = ''; app.serverHits = null; refreshList(); }}><Icon name="close" size={16} /></button> : null}
    </>
  );
  let header;
  if (style === 'material') {
    header = (
      <div class="mhead material">
        <div class="mpill">
          <button class="iconbtn" onClick={openDrawer}><Icon name="menu" size={22} /></button>
          {searchInput('Sök i e-post')}
          {q ? null : <button class="iconbtn" onClick={mobileMenu}><Icon name="more" size={22} /></button>}
        </div>
        <div class="msub">{title}{sub ? ' · ' + sub : ''}</div>
      </div>
    );
  } else if (style === 'ios') {
    header = (
      <div class="mhead ios">
        <div class="mrowtop">
          <button class="txtbtn" onClick={openDrawer}><Icon name="back" size={20} />Brevlådor</button>
          <span class="grow" />
          <button class="txtbtn" onClick={mobileMenu}>Redigera</button>
        </div>
        <div class="mbig">{title}</div>
        <div class="mpill"><Icon name="search" size={17} />{searchInput('Sök')}</div>
      </div>
    );
  } else if (style === 'oneui' || style === 'glass') {
    header = (
      <div class={'mhead ' + style}>
        {searching ? (
          <div class="mrowtop">
            <button class="iconbtn" onClick={clearSearch}><Icon name="back" size={24} /></button>
            <div class="mpill grow">{searchInput('Sök i e-post', true)}</div>
          </div>
        ) : (
          <div class="mrowtop">
            <button class="iconbtn" onClick={openDrawer}><Icon name="menu" size={26} /></button>
            <div class="grow mtitles"><div class="mbig">{title}</div>{sub ? <div class="msub">{sub}</div> : null}</div>
            <button class="iconbtn" onClick={() => setSearching(true)}><Icon name="search" size={25} /></button>
            <button class="iconbtn" onClick={mobileMenu}><Icon name="more" size={25} /></button>
          </div>
        )}
      </div>
    );
  } else {
    header = (
      <>
        <div class="mtop">
          <button class="iconbtn" onClick={openDrawer}><Icon name="menu" size={22} /></button>
          <div class="t">{title}</div>
          <button class="iconbtn" onClick={() => actions.checkMail()}><Icon name="refresh" size={20} /></button>
          <button class="iconbtn" onClick={mobileMenu}><Icon name="more" size={22} /></button>
        </div>
        <div class="msearch">{searchInput('Sök i brev')}</div>
      </>
    );
  }
  const syncing = getAccounts().some((a) => (mail.status.get(a.id) || {}).state === 'sync');
  if (app.multi) {
    const msgs = selectedMessages();
    header = (
      <div class={'mhead multi ' + style}>
        <div class="mrowtop">
          <button class="iconbtn" onClick={() => { app.multi = false; app.selected = new Set(); bump(); }}><Icon name="close" size={24} /></button>
          <div class="grow mbig small">{app.selected.size} markerade</div>
          <button class="iconbtn" title="Markera alla" onClick={() => { app.selected = new Set(app.rows.map((m) => m.key)); bump(); }}><Icon name="check" size={22} /></button>
          <button class="iconbtn" title="Läst/oläst" onClick={() => actions.setRead(msgs, !msgs.every((m) => m.flags.includes('\\Seen')))}><Icon name="read" size={22} /></button>
          <button class="iconbtn" title="Stjärna" onClick={() => actions.toggleFlag(msgs)}><Icon name="star" size={22} /></button>
          <button class="iconbtn" title="Flytta" onClick={(ev) => openMenu(ev, moveMenuItems(msgs))}><Icon name="move" size={22} /></button>
          <button class="iconbtn" title="Ta bort" onClick={() => actions.deleteSel(msgs)}><Icon name="trash" size={22} /></button>
        </div>
      </div>
    );
  }
  return (
    <>
      {header}
      <div class={'main mlistwrap' + (app._fromMessage ? ' enter' : '')} ref={() => { app._fromMessage = false; }}><MessageList style={{ flex: 1, border: 0 }} showHead={!!app.query} listStyle="mobile" /></div>
      {style === 'ios' ? (
        <div class="mbottombar">
          <button class="iconbtn" onClick={() => actions.checkMail()}><Icon name="refresh" size={20} /></button>
          <span class="grow">{syncing ? 'Söker efter post…' : 'Uppdaterad ' + new Date().toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })}</span>
          <button class="iconbtn" onClick={() => openComposer(newDraft())}><Icon name="compose" size={22} /></button>
        </div>
      ) : style === 'material' ? (
        <button class="fab ext" onClick={() => openComposer(newDraft())}><Icon name="compose" size={22} /><span>Skriv</span></button>
      ) : (
        <button class="fab" onClick={() => openComposer(newDraft())}><Icon name="compose" size={26} /></button>
      )}
      {app.drawer ? (
        <>
          <div class={'drawer-bg' + (app.drawerClosing ? ' closing' : '')} onClick={closeDrawer} />
          <div class={'drawer sidebar' + (app.drawerClosing ? ' closing' : '')}>
            <div class="mtop" style={{ background: 'transparent', color: 'inherit' }}><div class="t">Noixerus E-post</div><button class="iconbtn" onClick={() => openDialog({ type: 'settings' })}><Icon name="settings" /></button></div>
            <div style={{ overflow: 'auto', flex: 1 }}><FolderTree /></div>
            <div style={{ padding: '10px' }}><button class="btn" style={{ width: '100%' }} onClick={() => { app.drawer = false; openDialog({ type: 'account' }); }}><Icon name="plus" size={16} />Lägg till konto</button></div>
          </div>
        </>
      ) : null}
    </>
  );
}

function Dialogs() {
  const d = app.dialog;
  if (!d) return null;
  switch (d.type) {
    case 'settings': return <SettingsDialog page={d.page} key={'s' + (d.page || '')} />;
    case 'account': return <AccountDialog accountId={d.accountId} back={d.back} key={'a' + (d.accountId || '')} />;
    case 'sync': return <SyncDialog />;
    case 'confirm': return <ConfirmDialog d={d} />;
    case 'prompt': return <PromptDialog d={d} />;
    case 'source': return <SourceDialog raw={d.raw} onClose={closeDialog} />;
    default: return null;
  }
}

// ---------- Kortkommandon ----------
function useShortcuts() {
  useEffect(() => {
    const h = (ev) => {
      const inField = ev.target.closest && ev.target.closest('input, textarea, select, [contenteditable]');
      const mod = modKey(ev);
      const msgs = selectedMessages();
      const one = msgs.length === 1 ? msgs[0] : null;
      const k = ev.key.toLowerCase();
      if (mod && k === 'n') { ev.preventDefault(); openComposer(newDraft()); return; }
      if (mod && k === ',') { ev.preventDefault(); openDialog({ type: 'settings' }); return; }
      if ((mod && (k === 'f' || k === 'e')) || (!inField && k === '/')) { ev.preventDefault(); const el = document.querySelector('.search input, .msearch input'); el && el.focus(); return; }
      if (ev.key === 'F5') { ev.preventDefault(); actions.checkMail(); return; }
      if (mod && ev.shiftKey && k === 'b') { ev.preventDefault(); cycleSidebar(); return; }
      if (mod && (k === '+' || k === '=')) { ev.preventDefault(); setSetting({ zoom: Math.min(200, getSettings().zoom + 10) }); return; }
      if (mod && k === '-') { ev.preventDefault(); setSetting({ zoom: Math.max(60, getSettings().zoom - 10) }); return; }
      if (mod && k === '0') { ev.preventDefault(); setSetting({ zoom: 100 }); return; }
      if (inField || app.dialog) return;
      if (mod && k === 'r' && one) { ev.preventDefault(); replyDraft(one, ev.shiftKey ? 'all' : 'reply').then(openComposer); return; }
      if (mod && k === 'l' && one) { ev.preventDefault(); replyDraft(one, 'forward').then(openComposer); return; }
      if (mod && k === 'p' && one) { ev.preventDefault(); printMessage(one); return; }
      if (mod && k === 'q') { ev.preventDefault(); actions.setRead(msgs, true); return; }
      if (mod && k === 'u') { ev.preventDefault(); actions.setRead(msgs, false); return; }
      if (mod) return;
      if (ev.key === 'Delete' || (ev.key === 'Backspace' && navigator.platform.includes('Mac'))) { ev.preventDefault(); actions.deleteSel(msgs, ev.shiftKey); return; }
      if (ev.key === 'Insert' || k === 's') { actions.toggleFlag(msgs); return; }
      if (k === 'a' && !ev.shiftKey) { actions.archive(msgs); return; }
      if (k === 'j') { actions.junk(msgs); return; }
      if (k === 'r' && one) { replyDraft(one, 'reply').then(openComposer); return; }
      if (k === 'u' && msgs.length) { actions.setRead(msgs, !msgs.every((m) => m.flags.includes('\\Seen'))); return; }
      if (ev.key === 'Escape') { if (app.query) { app.query = ''; refreshList(); } }
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, []);
}

export function App() {
  useApp();
  useShortcuts();
  const s = getSettings();
  const [mobile, setMobile] = useState(platform.isMobile || window.innerWidth < 720);
  useEffect(() => {
    const r = () => { const m = platform.isMobile || window.innerWidth < 720; setMobile(m); app.mobile = m; bump(); };
    window.addEventListener('resize', r);
    return () => window.removeEventListener('resize', r);
  }, []);
  app.mobile = mobile;
  const e = effective(s, mobile);
  app.eff = e;
  applyTheme(s, e);
  useEffect(() => { document.title = 'Noixerus E-post ' + VERSION; }, []);

  const t = viewTitle();
  const title = `Noixerus E-post ${VERSION} – ${typeof t === 'string' ? t : t.title + ' (' + t.sub + ')'}`;
  app.applyThemeNow = () => { const s2 = getSettings(); applyTheme(s2, effective(s2, app.mobile)); };
  const cls = ['app', 'app-frame', 'chrome-' + e.themeObj.chrome, 'layout-' + e.layout, 'tb-' + e.toolbar, 'density-' + s.density, e.themeObj.dark ? 'is-dark' : 'is-light', mobile ? 'mobile mstyle-' + (e.themeObj.mobile || 'oneui') + ' scr-' + mobileScreenName() : 'desktop', 'motion-' + (s.motion === 'off' ? 'off' : 'full'), s.modernize !== false ? 'modern-touch' : '', e.themeObj.neon ? 'neon' : ''].join(' ');
  let body;
  switch (e.layout) {
    case 'mobile': body = <MobileLayout e={e} />; break;
    case 'classic': body = <ClassicLayout />; break;
    case 'wide': body = <ClassicLayout wide />; break;
    case 'list': body = <ListLayout />; break;
    case 'web': body = <WebLayout e={e} />; break;
    case 'mdi': body = <MdiLayout e={e} />; break;
    default: body = <ThreeLayout />;
  }
  return (
    <div class={cls} onContextMenu={(ev) => { if (!ev.target.closest('input, textarea, [contenteditable], .msg-body')) ev.preventDefault(); }}>
      <TitleBar e={e} title={title} />
      {e.showMenubar ? <MenuBar /> : null}
      {!mobile && e.layout !== 'web' ? <Toolbar e={e} /> : null}
      {body}
      {e.showStatusbar && !mobile ? <StatusBar /> : null}
      <Dialogs />
      <GlobalMenu />
      <Toasts />
    </div>
  );
}

// ---------- Fristående fönster (eget brev- eller skrivfönster på datorn) ----------
export function StandaloneCompose({ draft }) {
  useApp();
  const s = getSettings();
  const e = effective(s, false);
  applyTheme(s, e);
  const cls = ['app', 'app-frame', 'chrome-' + e.themeObj.chrome, 'tb-' + e.toolbar, e.themeObj.dark ? 'is-dark' : 'is-light', 'desktop'].join(' ');
  return (
    <div class={cls}>
      <TitleBar e={e} title={'Nytt brev – Noixerus E-post'} />
      <Composer draft={draft} onDone={() => platform.window.close()} standalone />
      <Dialogs /><GlobalMenu /><Toasts />
    </div>
  );
}

export function StandaloneMessage({ messageKey }) {
  useApp();
  const s = getSettings();
  const e = effective(s, false);
  applyTheme(s, e);
  const cls = ['app', 'app-frame', 'chrome-' + e.themeObj.chrome, e.themeObj.dark ? 'is-dark' : 'is-light', 'desktop'].join(' ');
  const c = app.composers[app.composers.length - 1];
  return (
    <div class={cls}>
      <TitleBar e={e} title={'Brev – Noixerus E-post'} />
      <div class="main">{c ? <Composer key={c.id} draft={c} /> : <MessageView messageKey={messageKey} onClose={() => platform.window.close()} standalone />}</div>
      <Dialogs /><GlobalMenu /><Toasts />
    </div>
  );
}
