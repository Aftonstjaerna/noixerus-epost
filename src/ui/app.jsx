import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Icon } from './icons.jsx';
import { app, bump, useApp, setView, refreshList, search, actions, openDialog, closeDialog, selectedMessages, openMenu, closeMenu, toast, errToast, rowByKey, viewTitle, selectAll, setSetting, promptDlg, setImmersive, closeMessage, clearSelection } from './state.js';
import { getSettings, setSettings, effective, baseTextPx } from './settings.js';
import { THEMES, THEME_GROUPS, themeCss } from './themes.js';
import { mail } from '../core/mail.js';
import { getAccounts, getAccount } from '../core/accounts.js';
import { platform } from '../core/platform.js';
import { Sidebar, FolderTree, SideRail, SyncStatus, sidebarMode, setSidebarMode, cycleSidebar } from './components/sidebar.jsx';
import { MessageList, FilterChips, moveMenuItems, sortMenu, saveEml, showSource } from './components/list.jsx';
import { MessageView, SourceDialog, printMessage } from './components/message.jsx';
import { Composer } from './components/composer.jsx';
import { SettingsDialog } from './components/settings.jsx';
import { AccountDialog } from './components/account.jsx';
import { SyncDialog } from './components/sync.jsx';
import { GlobalMenu, Toasts, Splitter, ConfirmDialog, PromptDialog, InnerWindow } from './components/common.jsx';
import { newDraft, openComposer, replyDraft, closeComposer } from './compose.js';
import { MOD, modKey, debounce, isMac } from './util.js';
import { VERSION } from './version.js';

const seen = (m) => m.flags.includes('\\Seen');
const write = () => openComposer(newDraft());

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
  // Att skriva om stilmallen räknar om hela sidan, så det görs bara när något faktiskt ändrats
  if (el._css === css) return;
  el._css = css;
  el.textContent = `:root{${css}}`;
  document.documentElement.style.colorScheme = t.dark ? 'dark' : 'light';
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.content = /^#/.test(t.vars.title) ? t.vars.title : t.vars.accent;
  if (platform.setThemeColor) platform.setThemeColor(t.vars, !!t.dark);
}

// ---------- Titelrad ----------
const ownFrame = () => platform.window && !platform.isMobile && getSettings().windowFrame !== 'system';
function WindowButtons() {
  const w = platform.window;
  return (
    <div class="wc">
      <button onClick={() => w.minimize()} title="Minimera" aria-label="Minimera"><Icon name="min" size={14} /></button>
      <button onClick={() => w.maximize()} title="Maximera" aria-label="Maximera"><Icon name="max" size={12} /></button>
      <button class="x" onClick={() => w.close()} title="Stäng" aria-label="Stäng"><Icon name="close" size={14} /></button>
    </div>
  );
}
function TitleBar({ e, title }) {
  const [focused, setFocused] = useState(true);
  useEffect(() => {
    const f = () => setFocused(true), b = () => setFocused(false);
    window.addEventListener('focus', f); window.addEventListener('blur', b);
    return () => { window.removeEventListener('focus', f); window.removeEventListener('blur', b); };
  }, []);
  if (!ownFrame()) return null;
  const w = platform.window;
  const native = isMac; // macOS ritar sina egna trafikljus
  return (
    <div class={'titlebar' + (focused ? '' : ' inactive')} onDblClick={() => w.maximize()}>
      {native ? <div class="native-lights-space" /> : <img class="appicon" src="icon.png" alt="" />}
      <div class="ttl">{title}</div>
      {native ? <div class="native-lights-space" /> : <WindowButtons />}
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
      { label: 'Spara som .eml…', icon: 'save', disabled: !one, action: () => saveEml(one) },
      { label: 'Skriv ut…', icon: 'print', kb: MOD + 'P', disabled: !one, action: () => printMessage(one) },
      '-',
      { label: 'Synka konton mellan enheter…', icon: 'sync', action: () => openDialog({ type: 'sync' }) },
      { label: 'Inställningar…', icon: 'settings', kb: MOD + ',', action: () => openDialog({ type: 'settings' }) },
      platform.window && { label: 'Avsluta', icon: 'close', action: () => platform.window.quit ? platform.window.quit() : platform.window.close() },
    ]],
    ['Redigera', [
      { label: 'Markera alla', kb: MOD + 'A', action: selectAll },
      { label: 'Sök', icon: 'search', kb: MOD + 'F', action: focusSearch },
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
      { label: 'Markera alla som lästa', icon: 'read', disabled: !acc, action: () => mail.markFolderRead(acc, v.path).catch(errToast) },
      { label: 'Uppdatera mappen', icon: 'refresh', disabled: !acc, action: () => mail.syncBox(acc, v.path).then(refreshList).catch(errToast) },
    ]],
    ['Meddelande', [
      { label: 'Svara', icon: 'reply', kb: MOD + 'R', disabled: !one, action: () => replyDraft(one, 'reply').then(openComposer) },
      { label: 'Svara alla', icon: 'replyAll', kb: MOD + 'Shift+R', disabled: !one, action: () => replyDraft(one, 'all').then(openComposer) },
      { label: 'Vidarebefordra', icon: 'forward', kb: MOD + 'L', disabled: !one, action: () => replyDraft(one, 'forward').then(openComposer) },
      '-',
      { label: 'Markera som läst', icon: 'read', kb: isMac ? '' : MOD + 'Q', disabled: !msgs.length, action: () => actions.setRead(msgs, true) },
      { label: 'Markera som oläst', icon: 'unreadIc', kb: MOD + 'U', disabled: !msgs.length, action: () => actions.setRead(msgs, false) },
      { label: 'Flagga / ta bort flagga', icon: 'flag', kb: 'Insert', disabled: !msgs.length, action: () => actions.toggleFlag(msgs) },
      { label: 'Flytta till', icon: 'move', disabled: !msgs.length, sub: () => moveMenuItems(msgs) },
      { label: 'Arkivera', icon: 'archive', kb: 'A', disabled: !msgs.length, action: () => actions.archive(msgs) },
      { label: 'Skräppost', icon: 'junk', kb: 'J', disabled: !msgs.length, action: () => actions.junk(msgs) },
      '-',
      { label: 'Visa källkod', icon: 'code', disabled: !one, action: () => showSource(one) },
    ]],
    ['Verktyg', [
      { label: 'Konton…', icon: 'user', action: () => openDialog({ type: 'settings', page: 'konton' }) },
      { label: 'Lägg till konto…', icon: 'plus', action: () => openDialog({ type: 'account' }) },
      { label: 'Synka konton mellan enheter…', icon: 'sync', action: () => openDialog({ type: 'sync' }) },
      '-',
      { label: 'Inställningar…', icon: 'settings', action: () => openDialog({ type: 'settings' }) },
    ]],
    ['Hjälp', [
      { label: 'Söktips', icon: 'search', action: () => openDialog({ type: 'confirm', title: 'Söktips', text: 'från:anna – avsändare\ntill:pelle – mottagare\nämne:"möte imorgon" – ämnesrad (fras med citattecken)\nhar:bilaga – brev med bilagor\nbilaga:pdf – bilagans filnamn\när:oläst / är:läst / är:flaggad\nefter:2026-01-01  före:2026-06-30  datum:idag / igår / vecka / månad\ni:skickat – mapp\nkonto:jobbet – konto\netikett:kvitton – Gmail-etikett\nstörre:5M / mindre:100k – storlek\n-ord – utesluter brev med ordet\n\nAllt kombineras: från:ica har:bilaga efter:2026-11\nKlicka "Sök på servern" för att även söka i äldre brev som inte hämtats.', okText: 'Stäng', resolve: () => {} }) },
      { label: 'Kortkommandon', icon: 'info', action: () => openDialog({ type: 'confirm', title: 'Kortkommandon', text: `${MOD}N  Nytt brev\n${MOD}R  Svara\n${MOD}Shift+R  Svara alla\n${MOD}L  Vidarebefordra\n${MOD}F  Sök\n${MOD}Q / ${MOD}U  Läst / oläst\nInsert eller S  Flagga\nDelete  Ta bort\nA  Arkivera\nJ  Skräppost\nF5  Hämta post\n${MOD}P  Skriv ut\n${MOD},  Inställningar\nPilar, Page Up/Down, Home/End  Flytta i listan\nEnter  Öppna i eget fönster`, okText: 'Stäng', resolve: () => {} }) },
      '-',
      { label: 'Om Noixerus E-post', icon: 'info', action: () => openDialog({ type: 'settings', page: 'om' }) },
    ]],
  ];
}

function MenuBar() {
  useApp('list', 'ui');
  const [open, setOpen] = useState(null);
  const list = menus();
  const show = (i, el) => { const r = el.getBoundingClientRect(); setOpen(i); app.menu = { x: r.left, y: r.bottom, items: list[i][1] }; bump('menu'); };
  useEffect(() => { if (open === null) return; const t = setInterval(() => { if (!app.menu) setOpen(null); }, 100); return () => clearInterval(t); }, [open]);
  return (
    <div class="menubar">
      {list.map(([name], i) => (
        <div class={open === i ? 'open' : ''}
          onMouseDown={(ev) => { if (open === i) { setOpen(null); closeMenu(); } else { const el = ev.currentTarget; setTimeout(() => show(i, el), 0); } }}
          onMouseEnter={(ev) => { if (app.menu && open !== null) show(i, ev.currentTarget); }}>
          {name}
        </div>
      ))}
    </div>
  );
}

// ---------- Sök ----------
export function focusSearch() { const el = document.querySelector('.searchbox input'); if (el) { el.focus(); el.select(); } }

function SearchBox({ placeholder = 'Sök i alla brev', cls = '' }) {
  useApp('ui');
  const [q, setQ] = useState(app.query);
  const inp = useRef();
  useEffect(() => { if (app.query !== q.trim() && document.activeElement !== inp.current) setQ(app.query); }, [app.query]);
  const run = useMemo(() => debounce((v) => { if (v.trim() !== app.query) search(v); }, 180), []);
  const clear = () => { setQ(''); run(''); search(''); };
  return (
    <div class={'searchbox ' + cls}>
      <Icon name="search" size={app.mobile ? 20 : 16} />
      <input ref={inp} type="search" placeholder={placeholder} aria-label="Sök" value={q} title="Till exempel: från:anna har:bilaga"
        onInput={(ev) => { setQ(ev.target.value); run(ev.target.value); }}
        onKeyDown={(ev) => {
          if (ev.key === 'Enter') { if (ev.shiftKey) actions.serverSearch(); else if (app.mobile) ev.target.blur(); }
          if (ev.key === 'Escape') { ev.stopPropagation(); if (q) clear(); else ev.target.blur(); }
          if (ev.key === 'ArrowDown') { ev.preventDefault(); const l = document.querySelector('.vlist'); l && l.focus(); }
        }} />
      {q ? <button class="clr" aria-label="Rensa sökningen" title="Rensa" onMouseDown={(ev) => ev.preventDefault()} onClick={clear}><Icon name="close" size={app.mobile ? 18 : 14} /></button> : null}
    </div>
  );
}

// ---------- Moderna skalets topprad: titelrad, sök och knappar i ett ----------
function TopBar({ e }) {
  const frame = ownFrame();
  const hidden = sidebarMode() === 'hidden';
  return (
    <header class={'topbar' + (frame ? ' drag' : '')} onDblClick={(ev) => { if (frame && ev.target.classList.contains('dz')) platform.window.maximize(); }}>
      <div class="tb-l dz">
        {frame && isMac ? <div class="native-lights-space" /> : null}
        <button class="iconbtn" title={`Mappar: visa, bara ikoner eller dölj (${MOD}Shift+B)`} aria-label="Växla mappfältet" onClick={cycleSidebar}><Icon name="menu" size={18} /></button>
        <img class="appicon" src="icon.png" alt="" /><span class="appname dz">Noixerus E-post</span>
      </div>
      <SearchBox />
      <div class="tb-r dz">
        {hidden ? <button class="iconbtn" title={`Nytt brev (${MOD}N)`} onClick={write}><Icon name="compose" size={18} /></button> : null}
        {sidebarMode() !== 'full' ? <button class="iconbtn" title="Hämta post (F5)" onClick={() => actions.checkMail()}><Icon name="refresh" size={17} /></button> : null}
        <button class="iconbtn" title="Tema" aria-label="Tema" onClick={(ev) => openMenu(ev, themeMenu())}><Icon name="palette" size={18} /></button>
        <button class="iconbtn" title="Meny" aria-label="Meny" onClick={(ev) => openMenu(ev, menus().filter(([n]) => n !== 'Tema').map(([label, sub]) => ({ label, sub })))}><Icon name="more" size={18} /></button>
        <button class="iconbtn" title={`Inställningar (${MOD},)`} aria-label="Inställningar" onClick={() => openDialog({ type: 'settings' })}><Icon name="settings" size={18} /></button>
        {frame && !isMac ? <WindowButtons /> : null}
      </div>
    </header>
  );
}

// ---------- Verktygsfält (klassiska teman) ----------
function Toolbar({ e }) {
  useApp('list');
  const msgs = selectedMessages();
  const one = msgs.length === 1 ? msgs[0] : null;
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
      <SearchBox cls="search" />
      <button class="tbtn" title="Tema" onClick={(ev) => openMenu(ev, themeMenu())}><Icon name="palette" size={18} /><span>Tema</span></button>
      <button class="tbtn" title="Inställningar" onClick={() => openDialog({ type: 'settings' })}><Icon name="settings" size={18} /><span>Inställn.</span></button>
    </div>
  );
}

function StatusBar() {
  useApp('list', 'folders');
  const accs = getAccounts();
  const syncing = accs.filter((a) => (mail.status.get(a.id) || {}).state === 'sync');
  const errs = accs.filter((a) => (mail.status.get(a.id) || {}).state === 'error');
  const unread = app.messages.filter((m) => !seen(m)).length;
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
  useApp('read');
  const c = app.composers[app.composers.length - 1];
  if (c) return <div class="pane grow" style={style}><Composer key={c.id} draft={c} /></div>;
  if (app.openKey && app.selected.size <= 1) return <MessageView messageKey={app.openKey} onClose={closeMessage} />;
  const n = app.selected.size;
  return (
    <div class="pane readpane grow" style={style}>
      <div class="empty">
        <Icon name={n > 1 ? 'check' : 'mail'} size={52} />
        {!getAccounts().length ? <><div>Välkommen till Noixerus E-post</div><button class="btn primary" onClick={() => openDialog({ type: 'account' })}><Icon name="plus" size={16} />Lägg till ditt första konto</button></>
          : n > 1 ? <><div>{n} brev markerade</div><button class="btn" onClick={clearSelection}>Avmarkera</button></>
          : <div>Välj ett brev för att läsa det</div>}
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
  const [fw, setFw] = useSize('folderWidth', 240);
  const [lw, setLw] = useSize('listWidth', 400);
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
  const [fw, setFw] = useSize('folderWidth', 240);
  const [ph, setPh] = useSize('previewHeight', 55);
  const base = useRef({});
  return (
    <div class="main">
      {!wide ? <SidePane fw={fw} setFw={setFw} base={base} /> : null}
      <div class="right-stack" id="rstack">
        <MessageList style={{ flex: `0 0 ${100 - ph}%`, borderRight: 0 }} showHead={app.eff.shell === 'modern'} />
        <Splitter horizontal onStart={() => (base.current.p = ph)} onDrag={(d) => { const h = document.getElementById('rstack').clientHeight; setPh(Math.max(15, Math.min(85, base.current.p - (d / h) * 100))); }} onEnd={() => setSettings({})} />
        <ReadArea style={{ borderTop: '1px solid var(--border)' }} />
      </div>
    </div>
  );
}

function ListLayout() {
  useApp('read');
  const [fw, setFw] = useSize('folderWidth', 240);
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
  useApp('read');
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
  useApp('list');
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

// ---------- Mobil ----------
function mobileMenu(ev) {
  openMenu(ev, [
    { label: 'Markera flera', icon: 'check', action: () => { app.multi = true; bump(); } },
    { label: 'Sortera och gruppera', icon: 'filter', sub: sortMenu },
    { label: 'Hämta post', icon: 'refresh', action: () => actions.checkMail() },
    '-',
    { label: 'Tema', icon: 'palette', sub: themeMenu },
    { label: 'Synka konton', icon: 'sync', action: () => openDialog({ type: 'sync' }) },
    { label: 'Inställningar', icon: 'settings', action: () => openDialog({ type: 'settings' }) },
  ]);
}

export function mobileScreenName() {
  if (app.mobileScreen === 'compose' && app.composers.length) return 'compose';
  if (app.mobileScreen === 'message' && app.openKey) return 'message';
  return 'list';
}

// En skärm som glider in över listan och glider ut igen innan den tas bort
function Slide({ show, from, children }) {
  const [state, setState] = useState(show ? 'in' : 'gone');
  const kept = useRef(null);
  if (show) kept.current = children;
  useEffect(() => {
    if (show) { setState('in'); return; }
    if (state === 'gone') return;
    setState('out');
    const t = setTimeout(() => { setState('gone'); kept.current = null; }, getSettings().motion === 'off' ? 0 : 220);
    return () => clearTimeout(t);
  }, [show]);
  if (!show && state === 'gone') return null;
  return <div class={`mscreen ${from} ${show ? 'in' : 'out'}`} inert={!show}>{kept.current}</div>;
}

function MobileHead() {
  useApp('list', 'folders');
  if (app.multi) {
    const msgs = selectedMessages();
    const none = !msgs.length;
    const B = ({ icon, label, fn }) => <button class="iconbtn" aria-label={label} disabled={none} onClick={fn}><Icon name={icon} size={22} /></button>;
    return (
      <div class="mbar multi">
        <button class="iconbtn" aria-label="Avsluta markering" onClick={clearSelection}><Icon name="close" size={24} /></button>
        <button class="mttl" onClick={selectAll}><b>{app.selected.size} valda</b><small>Markera alla</small></button>
        <B icon="read" label="Läst eller oläst" fn={() => actions.setRead(msgs, !msgs.every(seen))} />
        <B icon="star" label="Stjärnmärk" fn={() => actions.toggleFlag(msgs)} />
        <B icon="archive" label="Arkivera" fn={() => actions.archive(msgs)} />
        <B icon="move" label="Flytta" fn={(ev) => openMenu(ev, moveMenuItems(msgs), 'Flytta till')} />
        <B icon="trash" label="Ta bort" fn={() => actions.deleteSel(msgs)} />
      </div>
    );
  }
  const t = viewTitle();
  const accs = getAccounts();
  const title = typeof t === 'string' ? t : t.title;
  const busy = app.checking || accs.some((a) => (mail.status.get(a.id) || {}).state === 'sync');
  const sub = typeof t === 'string' ? (accs.length > 1 ? `${accs.length} konton` : accs[0] ? accs[0].name || accs[0].email : '') : t.sub;
  return (
    <div class="mbar">
      <button class="iconbtn" aria-label="Mappar" onClick={openDrawer}><Icon name="menu" size={24} /></button>
      <div class="mttl"><b>{app.query ? 'Sökresultat' : title}</b><small>{app.query ? `${app.rows.length} träffar` : busy ? 'Hämtar post…' : sub}</small></div>
      <button class="iconbtn" aria-label="Mer" onClick={mobileMenu}><Icon name="more" size={24} /></button>
    </div>
  );
}

const openDrawer = () => { app.drawer = true; bump('ui'); };
const closeDrawer = () => { app.drawer = false; bump('ui'); };

function BottomNav() {
  useApp('folders');
  const v = app.view;
  let n = 0;
  for (const a of getAccounts()) { const f = a.unified !== false && mail.folderByRole(a, 'inbox'); if (f) n += f.unseen || 0; }
  const T = ({ icon, label, on, badge, fn }) => <button class={on ? 'on' : ''} aria-current={on ? 'page' : null} onClick={fn}><span class="pill"><Icon name={icon} size={22} />{badge ? <i>{badge > 999 ? '999+' : badge}</i> : null}</span>{label}</button>;
  const u = (role) => v.kind === 'unified' && v.role === role;
  const go = (role) => { if (u(role)) { const l = document.querySelector('.vlist'); l && l.scrollTo({ top: 0, behavior: 'smooth' }); } else setView({ kind: 'unified', role }); };
  return (
    <nav class="bnav">
      <T icon="inbox" label="Inkorg" on={u('inbox')} badge={n} fn={() => go('inbox')} />
      <T icon="mail" label="Olästa" on={u('unread')} fn={() => go('unread')} />
      <T icon="star" label="Stjärnor" on={u('flagged')} fn={() => go('flagged')} />
      <T icon="folder" label="Mappar" on={v.kind !== 'unified'} fn={openDrawer} />
    </nav>
  );
}

function MobileLayout({ e }) {
  useApp('read', 'ui');
  const scr = mobileScreenName();
  useEffect(() => {
    setImmersive(false);
    if (platform.setThemeColor) platform.setThemeColor(e.themeObj.vars, !!e.themeObj.dark, scr);
  }, [scr, e.themeObj.id]);
  const c = app.composers[app.composers.length - 1];
  return (
    <div class="mstack">
      <div class={'mscreen base' + (scr !== 'list' ? ' under' : '')} inert={scr !== 'list'}>
        <MobileHead />
        <MessageList style={{ flex: 1, border: 0 }} showHead={false} listStyle="mobile" top={<div class="mfind"><SearchBox /><FilterChips /></div>} />
        <button class="fab" aria-label="Nytt brev" onClick={write}><Icon name="compose" size={24} /><span>Skriv</span></button>
        <BottomNav />
      </div>
      <Slide show={scr === 'message' || (scr === 'compose' && !!app.openKey)} from="right">{app.openKey ? <MessageView messageKey={app.openKey} swipe={getSettings().swipeReader !== false} onClose={closeMessage} /> : null}</Slide>
      <Slide show={scr === 'compose'} from="up">{c ? <Composer key={c.id} draft={c} /> : null}</Slide>
      <div class={'drawer-bg' + (app.drawer ? ' open' : '')} onClick={closeDrawer} />
      <div class={'drawer sidebar' + (app.drawer ? ' open' : '')} inert={!app.drawer}>
        <div class="drawer-head"><img src="icon.png" alt="" /><b>Noixerus E-post</b><button class="iconbtn" aria-label="Inställningar" onClick={() => { app.drawer = false; openDialog({ type: 'settings' }); }}><Icon name="settings" size={22} /></button></div>
        <div class="side-scroll"><FolderTree /></div>
        <div class="side-foot"><SyncStatus /><button class="btn small" onClick={() => { app.drawer = false; openDialog({ type: 'account' }); }}><Icon name="plus" size={16} />Konto</button></div>
      </div>
    </div>
  );
}

function Dialogs() {
  useApp('ui');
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
      if ((mod && (k === 'f' || k === 'e')) || (!inField && k === '/')) { ev.preventDefault(); focusSearch(); return; }
      if (ev.key === 'F5') { ev.preventDefault(); actions.checkMail(); return; }
      if (mod && ev.shiftKey && k === 'b') { ev.preventDefault(); cycleSidebar(); return; }
      if (mod && (k === '+' || k === '=')) { ev.preventDefault(); setSetting({ zoom: Math.min(200, getSettings().zoom + 10) }); return; }
      if (mod && k === '-') { ev.preventDefault(); setSetting({ zoom: Math.max(60, getSettings().zoom - 10) }); return; }
      if (mod && k === '0') { ev.preventDefault(); setSetting({ zoom: 100 }); return; }
      if (inField || app.dialog || app.menu) return;
      if (mod && k === 'r' && one) { ev.preventDefault(); replyDraft(one, ev.shiftKey ? 'all' : 'reply').then(openComposer); return; }
      if (mod && k === 'l' && one) { ev.preventDefault(); replyDraft(one, 'forward').then(openComposer); return; }
      if (mod && k === 'p' && one) { ev.preventDefault(); printMessage(one); return; }
      // På Mac är Cmd-Q reserverat för att avsluta programmet (menyn sköter det)
      if (mod && k === 'q' && !isMac) { ev.preventDefault(); actions.setRead(msgs, true); return; }
      if (mod && k === 'u') { ev.preventDefault(); actions.setRead(msgs, false); return; }
      if (mod) return;
      if (ev.key === 'Delete' || (ev.key === 'Backspace' && navigator.platform.includes('Mac'))) { ev.preventDefault(); actions.deleteSel(msgs, ev.shiftKey); return; }
      if (ev.key === 'Insert' || k === 's') { actions.toggleFlag(msgs); return; }
      if (k === 'a' && !ev.shiftKey) { actions.archive(msgs); return; }
      if (k === 'j') { actions.junk(msgs); return; }
      if (k === 'r' && one) { replyDraft(one, 'reply').then(openComposer); return; }
      if (k === 'u' && msgs.length) { actions.setRead(msgs, !msgs.every((m) => m.flags.includes('\\Seen'))); return; }
      if (ev.key === 'Escape') { if (app.selected.size > 1) clearSelection(); else if (app.query) search(''); }
    };
    document.addEventListener('keydown', h);
    return () => document.removeEventListener('keydown', h);
  }, []);
}

function rootClass(e, s, extra) {
  const t = e.themeObj;
  return ['app', 'app-frame', 'chrome-' + t.chrome, 'layout-' + e.layout, 'tb-' + e.toolbar, 'density-' + s.density, t.dark ? 'is-dark' : 'is-light', 'motion-' + (s.motion === 'off' ? 'off' : 'full'), s.modernize !== false ? 'modern-touch' : '', t.neon || t.vars.neon ? 'neon' : '', ...extra].filter(Boolean).join(' ');
}
const noMenu = (ev) => { if (!ev.target.closest('input, textarea, [contenteditable], .msg-body')) ev.preventDefault(); };
const isSmall = () => platform.isMobile || window.innerWidth < 720;

export function App() {
  useApp('ui');
  useShortcuts();
  const s = getSettings();
  const [mobile, setMobile] = useState(isSmall);
  useEffect(() => {
    const r = () => { const m = isSmall(); if (m !== app.mobile) { app.mobile = m; if (m) app.mobileScreen = app.openKey ? 'message' : 'list'; setMobile(m); bump(); } };
    window.addEventListener('resize', r);
    return () => window.removeEventListener('resize', r);
  }, []);
  app.mobile = mobile;
  const e = effective(s, mobile);
  app.eff = e;
  applyTheme(s, e);
  app.applyThemeNow = () => { const s2 = getSettings(); applyTheme(s2, effective(s2, app.mobile)); };
  const t = viewTitle();
  const title = `Noixerus E-post ${VERSION} – ${typeof t === 'string' ? t : t.title + ' (' + t.sub + ')'}`;
  const modern = e.shell === 'modern';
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
    <div class={rootClass(e, s, mobile ? ['mobile', 'mstyle-' + (e.themeObj.mobile || 'oneui')] : ['desktop', modern ? 'shell-modern' : 'shell-classic'])} onContextMenu={noMenu}>
      {modern ? <TopBar e={e} /> : <TitleBar e={e} title={title} />}
      {e.showMenubar ? <MenuBar /> : null}
      {!mobile && !modern && e.layout !== 'web' ? <Toolbar e={e} /> : null}
      {body}
      {e.showStatusbar && !mobile ? <StatusBar /> : null}
      <Dialogs />
      <GlobalMenu />
      <Toasts />
    </div>
  );
}

// ---------- Fristående fönster (eget brev- eller skrivfönster på datorn) ----------
function Standalone({ title, children }) {
  useApp('ui', 'read');
  const s = getSettings();
  const e = effective(s, false);
  app.eff = e;
  applyTheme(s, e);
  return (
    <div class={rootClass(e, s, ['desktop', 'standalone', e.shell === 'modern' ? 'shell-modern' : 'shell-classic'])} onContextMenu={noMenu}>
      <TitleBar e={e} title={title} />
      {children}
      <Dialogs /><GlobalMenu /><Toasts />
    </div>
  );
}

export function StandaloneCompose({ draft }) {
  return <Standalone title={draft.subject || 'Nytt brev'}><Composer draft={draft} onDone={() => platform.window.close()} standalone /></Standalone>;
}

export function StandaloneMessage({ messageKey }) {
  useApp('read');
  const c = app.composers[app.composers.length - 1];
  return <Standalone title="Brev"><div class="main">{c ? <Composer key={c.id} draft={c} /> : <MessageView messageKey={messageKey} onClose={() => platform.window.close()} />}</div></Standalone>;
}
