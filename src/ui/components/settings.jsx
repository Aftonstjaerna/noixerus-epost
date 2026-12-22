import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Icon } from '../icons.jsx';
import { app, bump, closeDialog, openDialog, toast, errToast, confirmDlg, refreshList, setSetting } from '../state.js';
import { getSettings, setSettings, resetSettings, replaceSettings, COLUMNS, DEFAULTS } from '../settings.js';
import { THEMES, THEME_GROUPS, themeById } from '../themes.js';
import { getAccounts, saveAccount, removeAccount, reorderAccounts } from '../../core/accounts.js';
import { mail, ROLE_NAMES } from '../../core/mail.js';
import { store } from '../../core/store.js';
import { indexState } from '../../core/searchclient.js';
import { platform } from '../../core/platform.js';
import { Switch } from './common.jsx';
import { BUNDLED, SYSTEM_FONTS, CAT_NAMES, fontStack, fontLabel } from '../fonts.js';
import { colorFor } from '../util.js';
import { VERSION } from '../version.js';

const PAGES = [
  ['tema', 'Teman', 'palette'], ['utseende', 'Färg och rörelse', 'sparkle'], ['layout', 'Layout & fönster', 'layout'], ['typsnitt', 'Typsnitt & storlek', 'type'],
  ['mappar', 'Mappar & etiketter', 'folder'], ['lista', 'Meddelandelistan', 'columns'], ['lasa', 'Läsa brev', 'eye'],
  ['skriva', 'Skriva brev', 'compose'], ['konton', 'Konton', 'user'], ['synk', 'Synka mellan enheter', 'sync'],
  ['avancerat', 'Avancerat', 'settings'], ['om', 'Om Noixerus E-post', 'info'],
];

function Row({ label, help, children }) {
  return <div class="srow"><div class="lab"><div>{label}</div>{help ? <div class="help">{help}</div> : null}</div>{children}</div>;
}
function Sel({ k, opts, s, onSet }) {
  return <select value={String(s[k])} onChange={(e) => { const v = e.target.value; const o = opts.find(([x]) => String(x) === v); onSet({ [k]: o ? o[0] : v }); }}>{opts.map(([v, l]) => <option value={String(v)}>{l}</option>)}</select>;
}
function Tog({ k, s, onSet }) { return <Switch checked={s[k]} onChange={(v) => onSet({ [k]: v })} />; }
function Num({ k, s, onSet, min, max, step = 1, unit }) {
  return <span class="row"><input type="number" value={s[k]} min={min} max={max} step={step} onChange={(e) => onSet({ [k]: Number(e.target.value) })} />{unit ? <span class="muted">{unit}</span> : null}</span>;
}

export function ThemePreview({ t }) {
  const v = t.vars;
  const bgOk = (x) => x;
  return (
    <div class="prev" style={{ background: bgOk(v.bg), fontFamily: v.font }}>
      <div class="pt" style={{ background: v.title }} />
      <div class="pt" style={{ background: v.tb, height: '9px', borderBottom: `1px solid ${v.border}` }} />
      <div class="pb">
        <div class="ps" style={{ background: v.side, borderRight: `1px solid ${v.border}`, padding: '4px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
          <i style={{ display: 'block', height: '6px', borderRadius: '2px', background: v.sideSel }} />
          <i style={{ display: 'block', height: '6px', width: '70%', borderRadius: '2px', background: v.sideFg || v.fg, opacity: .25 }} />
          <i style={{ display: 'block', height: '6px', width: '80%', borderRadius: '2px', background: v.sideFg || v.fg, opacity: .25 }} />
        </div>
        <div class="pl" style={{ background: v.list, borderRight: `1px solid ${v.border}` }}>
          <i style={{ background: v.sel }} /><i style={{ background: v.listFg || v.fg, opacity: .2 }} /><i style={{ background: v.listFg || v.fg, opacity: .2 }} /><i style={{ background: v.listFg || v.fg, opacity: .2 }} />
        </div>
        <div class="pr" style={{ background: v.read || v.list }}>
          <i style={{ background: v.readFg || v.fg, width: '70%', opacity: .7 }} /><i style={{ background: v.readFg || v.fg }} /><i style={{ background: v.readFg || v.fg }} /><i style={{ background: v.readFg || v.fg, width: '60%' }} />
          <i style={{ background: v.accent, width: '30%', height: '6px', marginTop: 'auto', opacity: 1 }} />
        </div>
      </div>
    </div>
  );
}

function ThemePage({ s, onSet }) {
  const [group, setGroup] = useState('Alla');
  const [q, setQ] = useState('');
  const [n, setN] = useState(24);
  const more = useRef();
  const groups = ['Alla', 'Favoriter', 'Ljusa', 'Mörka', ...THEME_GROUPS];
  const ql = q.trim().toLowerCase();
  const list = useMemo(() => {
    const l = THEMES.filter((t) => (group === 'Alla' || (group === 'Favoriter' ? s.favorites.includes(t.id) : group === 'Ljusa' ? !t.dark : group === 'Mörka' ? t.dark : t.group === group)) && (!ql || (t.name + ' ' + t.group).toLowerCase().includes(ql)));
    // det valda temat först, så att man ser var man är
    const i = l.findIndex((t) => t.id === s.theme);
    if (i > 0 && !ql) l.unshift(l.splice(i, 1)[0]);
    return l;
  }, [group, ql, s.favorites]);
  useEffect(() => setN(24), [group, ql]);
  // Fler teman ritas först när man skrollar dit
  useEffect(() => {
    if (!more.current) return;
    const io = new IntersectionObserver((e) => { if (e[0].isIntersecting) setN((x) => x + 24); }, { rootMargin: '400px' });
    io.observe(more.current);
    return () => io.disconnect();
  }, [list, n]);
  return (
    <>
      <div class="theme-find">
        <input type="search" placeholder={`Sök bland ${THEMES.length} teman`} value={q} onInput={(e) => setQ(e.target.value)} />
        <select value={group} onChange={(e) => setGroup(e.target.value)} aria-label="Temagrupp">{groups.map((g) => <option>{g}</option>)}</select>
        <button class="btn" title="Slumpa ett tema" onClick={() => onSet({ theme: THEMES[Math.floor(Math.random() * THEMES.length)].id })}><Icon name="sparkle" size={16} />{app.mobile ? null : 'Slumpa'}</button>
      </div>
      <div class="theme-grid">
        {list.slice(0, n).map((t) => (
          <div key={t.id} class={'theme-card' + (s.theme === t.id ? ' sel' : '')} onClick={() => onSet({ theme: t.id })} title={t.name}>
            <ThemePreview t={t} />
            <div class="tn"><span>{t.name}</span>
              <button class={'fav' + (s.favorites.includes(t.id) ? ' on' : '')} title="Favorit" onClick={(e) => { e.stopPropagation(); onSet({ favorites: s.favorites.includes(t.id) ? s.favorites.filter((x) => x !== t.id) : [...s.favorites, t.id] }); }}>
                <Icon name={s.favorites.includes(t.id) ? 'starFill' : 'star'} size={15} />
              </button>
            </div>
          </div>
        ))}
      </div>
      {!list.length ? <div class="list-empty">{group === 'Favoriter' && !ql ? 'Inga favoriter än. Klicka på stjärnan på ett tema.' : 'Inget tema matchar.'}</div> : null}
      {n < list.length ? <div ref={more} style={{ height: '1px' }} /> : null}
    </>
  );
}

function LookPage({ s, onSet }) {
  return (
    <>
      <h3>Temat</h3>
      <Row label="Byt till ett slumpvis tema varje gång programmet startar" help={s.lastSurprise ? 'Senast blev det: ' + themeById(s.lastSurprise).name : null}><Tog k="surprise" s={s} onSet={onSet} /></Row>
      {s.surprise ? <Row label="Välj bland"><Sel k="surprisePool" s={s} onSet={onSet} opts={[['alla', 'Alla teman'], ['favoriter', 'Mina favoriter (stjärnmärkta)'], ['retro', 'Bara klassiska (Outlook, Eudora, Pegasus …)'], ['moderna', 'Bara moderna'], ['ljusa', 'Bara ljusa'], ['morka', 'Bara mörka']]} /></Row> : null}
      <Row label="Låt temat bestämma layout, listutseende och verktygsfält" help="Stäng av för att alltid använda dina egna val under Layout & fönster."><Tog k="themeLayout" s={s} onSet={onSet} /></Row>
      <Row label="Mjuka animationer" help="Övergångar när brev öppnas, menyer visas och teman byts."><Sel k="motion" s={s} onSet={onSet} opts={[['full', 'På'], ['off', 'Av']]} /></Row>
      <Row label="Modern finish även på klassiska teman" help="Rundade hörn, mjuka skuggor och smala rullister – färgerna och stilen behålls."><Tog k="modernize" s={s} onSet={onSet} /></Row>
      <Row label="Egen accentfärg" help="Lämna tom för temats färg."><span class="row"><input type="color" value={s.accent || '#2563eb'} onInput={(e) => onSet({ accent: e.target.value })} />{s.accent ? <button class="btn small" onClick={() => onSet({ accent: '' })}>Återställ</button> : null}</span></Row>
    </>
  );
}

function LayoutPage({ s, onSet }) {
  return (
    <>
      {s.themeLayout ? <div class="banner" style={{ margin: '0 0 12px' }}><Icon name="info" size={16} />Temat bestämmer just nu layout, listutseende och verktygsfält. <button onClick={() => onSet({ themeLayout: false })}>Använd mina val</button></div> : null}
      <h3>Fönsterlayout</h3>
      <Row label="Layout"><Sel k="layout" s={s} onSet={onSet} opts={[['three', 'Tre kolumner (Apple Mail, nya Outlook)'], ['classic', 'Klassisk: lista överst, brev nederst'], ['wide', 'Bred: mappar dolda, lista + brev'], ['list', 'Bara lista – brevet öppnas i stället för listan'], ['mdi', 'Fönster i fönster (Eudora, Pegasus)'], ['web', 'Webbmejl (gamla Hotmail)']]} /></Row>
      <Row label="Listans utseende"><Sel k="listStyle" s={s} onSet={onSet} opts={[['cards', 'Kort med förhandsvisning'], ['twoline', 'Två rader'], ['table', 'Tabell med kolumner']]} /></Row>
      <Row label="Verktygsfält"><Sel k="toolbar" s={s} onSet={onSet} opts={[['big', 'Stora knappar med text'], ['small', 'Små ikoner'], ['icons', 'Ikoner'], ['text', 'Bara text'], ['hidden', 'Dolt (bara sökfältet)']]} /></Row>
      <Row label="Menyrad"><Sel k="menubar" s={s} onSet={onSet} opts={[['auto', 'Enligt tema'], ['on', 'Visa alltid'], ['off', 'Dölj']]} /></Row>
      <Row label="Statusrad"><Sel k="statusbar" s={s} onSet={onSet} opts={[['auto', 'Enligt tema'], ['on', 'Visa alltid'], ['off', 'Dölj']]} /></Row>
      {platform.window && platform.window.setFrame ? <Row label="Fönsterram" help="Egen ram gör att temat även styr titelraden. Kräver omstart."><Sel k="windowFrame" s={s} onSet={(p) => { onSet(p); platform.window.setFrame(p.windowFrame); }} opts={[['custom', 'Temats egen ram'], ['system', 'Operativsystemets ram']]} /></Row> : null}
      {!platform.isMobile ? (
        <>
          <Row label="Mappfältet till vänster" help={'Bara ikoner: en smal list med Alla inkorgar och ett märke per konto (klicka för kontots mappar). Växla snabbt med ' + (navigator.platform.includes('Mac') ? '⌘' : 'Ctrl+') + 'Shift+B.'}>
            <select value={s.sidebarMode || 'full'} onChange={(ev) => onSet({ sidebarMode: ev.target.value })}>
              <option value="full">Hela, med alla mappar</option>
              <option value="rail">Bara ikoner</option>
              <option value="hidden">Dolt</option>
            </select>
          </Row>
          <Row label="Dölj mappfältet i Alla inkorgar"><Switch checked={!!s.sidebarAutoHide} onChange={(v) => onSet({ sidebarAutoHide: v })} /></Row>
        </>
      ) : null}
      {platform.setFullscreen ? (
        <>
          <Row label="Statusraden (klockan överst)" help="Automatiskt: statusraden försvinner när du skrollar nedåt i listan eller i ett brev, så att innehållet går ända upp, och kommer tillbaka när du skrollar uppåt.">
            <select value={s.barMode || 'auto'} onChange={(ev) => { const v = ev.target.value; onSet({ barMode: v }); platform.setFullscreen(v === 'hidden', { mode: v }); }}>
              <option value="auto">Automatiskt – döljs när jag skrollar</option>
              <option value="hidden">Alltid dold (hela skärmen)</option>
              <option value="visible">Alltid synlig</option>
            </select>
          </Row>
          <Row label="Använd ytan bakom kamerahålet" help="Av: knappar och rubriker hamnar alltid nedanför kameran. På: appen ritas ända upp till kanten när statusraden är dold, även där kameran sitter.">
            <Switch checked={!!s.underCutout} onChange={(v) => { onSet({ underCutout: v }); platform.setFullscreen((s.barMode || 'auto') === 'hidden', { under: v }); }} />
          </Row>
        </>
      ) : null}
      <h3>Storlekar</h3>
      <Row label="Mappanelens bredd"><Num k="folderWidth" s={s} onSet={onSet} min={120} max={600} unit="px" /></Row>
      <Row label="Listans bredd (tre kolumner)"><Num k="listWidth" s={s} onSet={onSet} min={200} max={1200} unit="px" /></Row>
      <Row label="Brevrutans höjd (klassisk layout)"><Num k="previewHeight" s={s} onSet={onSet} min={15} max={85} unit="%" /></Row>
      <Row label="Zoom för hela programmet"><span class="row"><input type="range" min="70" max="160" step="5" value={s.zoom} onInput={(e) => onSet({ zoom: Number(e.target.value) })} /><span style={{ width: '44px' }}>{s.zoom}%</span></span></Row>
      <Row label="Täthet"><Sel k="density" s={s} onSet={onSet} opts={[['compact', 'Kompakt'], ['normal', 'Normal'], ['roomy', 'Luftig']]} /></Row>
      <Row label="Rader med förhandsvisning (kortlista)"><Sel k="snippetLines" s={s} onSet={onSet} opts={[[0, 'Ingen'], [1, '1 rad'], [2, '2 rader'], [3, '3 rader'], [4, '4 rader']]} /></Row>
      <Row label="Visa profilbilder (initialer)"><Tog k="showAvatars" s={s} onSet={onSet} /></Row>
      <Row label="Visa kontofärg"><Tog k="showAccountColor" s={s} onSet={onSet} /></Row>
      <Row label="Öppna brev" help="Dubbelklick öppnar alltid i eget fönster på datorn."><Sel k="openIn" s={s} onSet={onSet} opts={[['pane', 'I läsrutan'], ['window', 'I eget fönster']]} /></Row>
    </>
  );
}

// ---------- Typsnittsväljare (fungerar likadant på dator och mobil) ----------
function FontPicker({ value, onChange, mono }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [installed, setInstalled] = useState(null);
  const plat = platform.isMobile ? 'android' : navigator.platform.includes('Mac') ? 'mac' : 'windows';
  const groups = [];
  const bundled = BUNDLED.filter((f) => !mono || f.cat === 'mono');
  for (const cat of Object.keys(CAT_NAMES)) {
    const list = bundled.filter((f) => f.cat === cat).map((f) => ({ label: f.name, value: fontStack(f) }));
    if (list.length) groups.push([CAT_NAMES[cat] + ' (följer med appen)', list]);
  }
  groups.push(['Systemets typsnitt', SYSTEM_FONTS[plat].map((n) => ({ label: n.replace(/^-apple-system$/, 'San Francisco (system)'), value: /^[a-z-]+$/.test(n) ? n : `"${n}", sans-serif` }))]);
  if (installed) groups.push(['Installerade på datorn', installed.map((n) => ({ label: n, value: `"${n}", sans-serif` }))]);
  const ql = q.trim().toLowerCase();
  const loadInstalled = async () => {
    try { const l = await window.queryLocalFonts(); setInstalled([...new Set(l.map((f) => f.family))].sort((a, b) => a.localeCompare(b))); }
    catch (e) { toast('Kunde inte läsa installerade typsnitt.'); }
  };
  const pick = (v) => { onChange(v); setOpen(false); setQ(''); };
  return (
    <>
      <button class="fontbtn" onClick={() => setOpen(true)} style={{ fontFamily: value || undefined }}>
        <span>{fontLabel(value)}</span><Icon name="chevronDown" size={16} />
      </button>
      {open ? (
        <div class="sheet-bg" onClick={(e) => { if (e.target.classList.contains('sheet-bg')) setOpen(false); }}>
          <div class="sheet">
            <div class="sheet-head">
              <b>Välj typsnitt</b>
              <button class="iconbtn" onClick={() => setOpen(false)}><Icon name="close" size={18} /></button>
            </div>
            <input type="search" class="sheet-search" placeholder="Sök typsnitt" value={q} onInput={(e) => setQ(e.target.value)} />
            <div class="sheet-list">
              <div class={'fontopt' + (!value ? ' on' : '')} onClick={() => pick('')}><span class="fn">Temats typsnitt</span><span class="fx">Standard för det valda temat</span></div>
              {groups.map(([title, list]) => {
                const l = list.filter((f) => !ql || f.label.toLowerCase().includes(ql));
                if (!l.length) return null;
                return (
                  <>
                    <div class="sheet-group">{title}</div>
                    {l.map((f) => (
                      <div class={'fontopt' + (value === f.value ? ' on' : '')} onClick={() => pick(f.value)} style={{ fontFamily: f.value }}>
                        <span class="fn">{f.label}</span><span class="fx">Räksmörgås på fredag – 0123</span>
                      </div>
                    ))}
                  </>
                );
              })}
              {!installed && window.queryLocalFonts ? <div style={{ padding: '12px' }}><button class="btn" onClick={loadInstalled}>Visa typsnitt installerade på datorn</button></div> : null}
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}

function SizeSlider({ value, onChange, min = 10, max = 28 }) {
  return (
    <div class="sizeslider">
      <input type="range" min={min - 1} max={max} value={value || min - 1} onInput={(e) => { const v = Number(e.target.value); onChange(v < min ? 0 : v); }} />
      <span class="sv">{value ? value + ' px' : 'Tema'}</span>
    </div>
  );
}

function FontPage({ s, onSet }) {
  const F = ({ k, sk, label, mono }) => (
    <div class="fontrow">
      <div class="fl">{label}</div>
      <div class="fc">
        <FontPicker value={s[k]} mono={mono} onChange={(v) => onSet({ [k]: v })} />
        {sk ? <SizeSlider value={s[sk]} onChange={(v) => onSet({ [sk]: v })} /> : null}
      </div>
    </div>
  );
  return (
    <>
      <h3>Textstorlek</h3>
      <Row label="Storlek på all text" help="Gäller alla teman. Standard är lite större än temats ursprungliga storlek.">
        <div class="sizeslider"><input type="range" min="85" max="150" step="5" value={s.textScale || (platform.isMobile ? 115 : 108)} onInput={(e) => onSet({ textScale: Number(e.target.value) })} /><span class="sv">{s.textScale || (platform.isMobile ? 115 : 108)} %</span></div>
      </Row>
      <h3>Typsnitt</h3>
      <div class="muted" style={{ fontSize: '.9em', marginBottom: '6px' }}>Tryck på ett typsnitt för att välja. Dra reglaget längst åt vänster för temats storlek.</div>
      <F k="fontUi" sk="sizeUi" label="Menyer, mappar och knappar" />
      <F k="fontList" sk="sizeList" label="Meddelandelistan" />
      <F k="fontMsg" sk="sizeMsg" label="Läsa brev" />
      <F k="fontCompose" sk="sizeCompose" label="Skriva brev" />
      <F k="fontMono" label="Ren text och källkod (fast bredd)" mono />
      <div class="card" style={{ marginTop: '16px' }}>
        <div style={{ fontFamily: s.fontUi || undefined, fontSize: s.sizeUi ? s.sizeUi + 'px' : undefined }}>Exempel menyer: Inkorg · Skickat · Papperskorg</div>
        <div style={{ fontFamily: s.fontList || undefined, fontSize: s.sizeList ? s.sizeList + 'px' : undefined, marginTop: '6px' }}><b>Kalle Anka</b> — Möte om budgeten på fredag</div>
        <div style={{ fontFamily: s.fontMsg || undefined, fontSize: s.sizeMsg ? s.sizeMsg + 'px' : undefined, marginTop: '6px' }}>Hej! Räksmörgåsar och kaffe står framme klockan nio. Hälsningar, Åsa</div>
      </div>
    </>
  );
}

function FolderPage({ s, onSet }) {
  const accs = getAccounts();
  const sf = s.smartFolders;
  return (
    <>
      <h3>Enad inkorg</h3>
      <Row label="Visa översikten (alla konton samlat)" help="Stäng av för att bara se varje konto för sig."><Tog k="unifiedInbox" s={s} onSet={onSet} /></Row>
      {s.unifiedInbox ? [['inbox', 'Alla inkorgar'], ['unread', 'Olästa'], ['flagged', 'Flaggade'], ['drafts', 'Alla utkast'], ['sent', 'Alla skickade'], ['all', 'Alla brev']].map(([k, l]) => (
        <Row label={'  ' + l}><Switch checked={sf[k]} onChange={(v) => onSet({ smartFolders: { ...sf, [k]: v } })} /></Row>
      )) : null}
      {s.unifiedInbox ? <Row label="Konton som ingår i översikten">{null}</Row> : null}
      {s.unifiedInbox ? accs.map((a) => <Row label={'  ' + (a.name || a.email)}><Switch checked={a.unified !== false} onChange={async (v) => { a.unified = v; await saveAccount(a); bump(); refreshList(); }} /></Row>) : null}
      <h3>Visning</h3>
      <Row label="Antal vid mapparna"><Sel k="showCounts" s={s} onSet={onSet} opts={[['unread', 'Olästa'], ['total', 'Totalt'], ['both', 'Olästa/totalt'], ['none', 'Inget']]} /></Row>
      <Row label="Visa etiketter (Gmail) på breven"><Tog k="showLabels" s={s} onSet={onSet} /></Row>
      <h3>Vilka mappar och etiketter ska synas?</h3>
      <div class="muted" style={{ marginBottom: '8px' }}>I Gmail är etiketter mappar – bocka ur de du inte vill se.</div>
      {accs.map((a) => {
        const fs = mail.getFolders(a.id).filter((f) => !f.noselect);
        return (
          <div class="card" style={{ marginBottom: '10px' }}>
            <div class="row" style={{ marginBottom: '6px' }}><span class="acc-dot" style={{ width: '10px', height: '10px', borderRadius: '50%', background: a.color || colorFor(a.email) }} /><b>{a.name || a.email}</b></div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill,minmax(200px,1fr))', gap: '4px' }}>
              {fs.map((f) => (
                <label class="row" style={{ gap: '6px' }}>
                  <input type="checkbox" checked={!(a.hiddenFolders || []).includes(f.path)} onChange={async (e) => { a.hiddenFolders = e.target.checked ? (a.hiddenFolders || []).filter((p) => p !== f.path) : [...(a.hiddenFolders || []), f.path]; await saveAccount(a); bump(); }} />
                  <span class="ellipsis">{f.role ? ROLE_NAMES[f.role] + ' (' + f.path + ')' : f.path}</span>
                </label>
              ))}
              {!fs.length ? <span class="muted">Inga mappar hämtade ännu.</span> : null}
            </div>
          </div>
        );
      })}
    </>
  );
}

const SWIPE_OPTS = [['read', 'Markera läst/oläst'], ['flag', 'Stjärnmärk'], ['archive', 'Arkivera'], ['delete', 'Ta bort'], ['junk', 'Skräppost'], ['none', 'Ingenting']];

function ListPage({ s, onSet }) {
  const cols = s.columns;
  const move = (id, d) => { const i = cols.indexOf(id); const j = i + d; if (j < 0 || j >= cols.length) return; const c = [...cols]; [c[i], c[j]] = [c[j], c[i]]; onSet({ columns: c }); };
  return (
    <>
      <h3>Kolumner (tabellvy)</h3>
      <table class="coltbl">
        {[...cols, ...COLUMNS.map((c) => c.id).filter((id) => !cols.includes(id))].map((id) => {
          const c = COLUMNS.find((x) => x.id === id);
          const on = cols.includes(id);
          return (
            <tr>
              <td style={{ width: '30px' }}><input type="checkbox" checked={on} onChange={() => onSet({ columns: on ? cols.filter((x) => x !== id) : [...cols, id] })} /></td>
              <td>{c.label}</td>
              <td style={{ width: '90px', textAlign: 'right' }}>{on ? <><button class="iconbtn" style={{ display: 'inline-grid' }} onClick={() => move(id, -1)}>▲</button><button class="iconbtn" style={{ display: 'inline-grid' }} onClick={() => move(id, 1)}>▼</button></> : null}</td>
            </tr>
          );
        })}
      </table>
      <div class="muted" style={{ fontSize: '.88em', marginTop: '4px' }}>Tips: dra i kolumnrubrikernas kanter för att ändra bredd, klicka för att sortera, högerklicka för att visa/dölja.</div>
      <h3>Övrigt</h3>
      <Row label="Datumformat"><Sel k="dateFormat" s={s} onSet={(p) => { onSet(p); refreshList(); }} opts={[['smart', 'Smart (14:32, igår, 3 dec)'], ['relative', 'Relativt (5 min sedan)'], ['short', 'Kort (2026-12-03)'], ['iso', 'ISO med tid'], ['long', 'Långt (tors 3 dec 2026 14:32)']]} /></Row>
      <Row label="Gruppera i konversationer (trådar)"><Tog k="threads" s={s} onSet={(p) => { onSet(p); refreshList(); }} /></Row>
      <Row label="Markera som läst efter"><Sel k="markReadDelay" s={s} onSet={onSet} opts={[[0, 'Direkt'], [1, '1 sekund'], [2, '2 sekunder'], [5, '5 sekunder'], [-1, 'Aldrig automatiskt']]} /></Row>
      <Row label="Efter borttagning, visa"><Sel k="afterDelete" s={s} onSet={onSet} opts={[['next', 'Nästa brev'], ['prev', 'Föregående brev'], ['list', 'Ingenting (tillbaka till listan)']]} /></Row>
      <Row label="Fråga innan brev tas bort"><Tog k="confirmDelete" s={s} onSet={onSet} /></Row>
      <h3>Svep (mobil och pekskärm)</h3>
      <Row label="Svep åt höger på ett brev i listan"><Sel k="swipeRight" s={s} onSet={onSet} opts={SWIPE_OPTS} /></Row>
      <Row label="Svep åt vänster på ett brev i listan"><Sel k="swipeLeft" s={s} onSet={onSet} opts={SWIPE_OPTS} /></Row>
      <Row label="Svep åt sidan i ett öppet brev för att läsa nästa/föregående"><Tog k="swipeReader" s={s} onSet={onSet} /></Row>
      <div class="muted" style={{ fontSize: '.86em' }}>Håll fingret på ett brev för att markera flera.</div>
    </>
  );
}

function ReadPage({ s, onSet }) {
  return (
    <>
      <Row label="Bilder från internet" help="Bilder från internet kan avslöja för avsändaren att du öppnat brevet."><Sel k="remoteImages" s={s} onSet={onSet} opts={[['ask', 'Blockera och fråga'], ['always', 'Visa alltid'], ['never', 'Visa aldrig']]} /></Row>
      <Row label="Visa ren text i stället för HTML när det går"><Tog k="preferPlain" s={s} onSet={onSet} /></Row>
      <Row label="Visa alla rubrikrader"><Tog k="showAllHeaders" s={s} onSet={onSet} /></Row>
      <h3>Betrodda avsändare ({s.trustedSenders.length})</h3>
      {s.trustedSenders.map((a) => <div class="srow"><span class="lab">{a}</span><button class="btn small" onClick={() => onSet({ trustedSenders: s.trustedSenders.filter((x) => x !== a) })}>Ta bort</button></div>)}
      {!s.trustedSenders.length ? <div class="muted">Inga ännu. Klicka "Alltid från …" på ett brev med bilder.</div> : null}
    </>
  );
}

function WritePage({ s, onSet }) {
  return (
    <>
      <Row label="Format för nya brev"><Sel k="composeFormat" s={s} onSet={onSet} opts={[['html', 'Formaterad text (HTML)'], ['text', 'Ren text']]} /></Row>
      <Row label="Skriv brev i"><Sel k="composeIn" s={s} onSet={onSet} opts={[['auto', 'Automatiskt'], ['window', 'Eget fönster'], ['inline', 'Huvudfönstret']]} /></Row>
      <Row label="Svarets placering"><Sel k="replyPosition" s={s} onSet={onSet} opts={[['top', 'Ovanför citatet'], ['bottom', 'Under citatet']]} /></Row>
      <Row label="Citatrubrik" help="{datum}, {namn} och {adress} byts ut."><input type="text" value={s.quoteHeader} onChange={(e) => onSet({ quoteHeader: e.target.value })} /></Row>
      <Row label="Spara utkast automatiskt"><Sel k="autosaveSeconds" s={s} onSet={onSet} opts={[[0, 'Av'], [15, 'Var 15:e sekund'], [30, 'Var 30:e sekund'], [60, 'Varje minut'], [300, 'Var 5:e minut']]} /></Row>
      <Row label="Varna om ämne saknas"><Tog k="confirmNoSubject" s={s} onSet={onSet} /></Row>
      <Row label="Ctrl+Enter (⌘+Enter) skickar"><Tog k="ctrlEnterSends" s={s} onSet={onSet} /></Row>
      <Row label="Stavningskontroll"><Tog k="spellcheck" s={s} onSet={onSet} /></Row>
      <div class="muted" style={{ marginTop: '10px' }}>Signaturer ställs in per konto under Konton.</div>
    </>
  );
}

function AccountsPage() {
  const accs = getAccounts();
  const up = async (i, d) => { const ids = accs.map((a) => a.id); const j = i + d; if (j < 0 || j >= ids.length) return; [ids[i], ids[j]] = [ids[j], ids[i]]; await reorderAccounts(ids); bump(); };
  return (
    <>
      <div class="row" style={{ marginBottom: '12px' }}><span style={{ flex: 1 }} class="muted">{accs.length} konton</span><button class="btn primary" onClick={() => openDialog({ type: 'account', back: 'settings' })}><Icon name="plus" size={16} />Lägg till konto</button></div>
      {accs.map((a, i) => {
        const st = mail.status.get(a.id) || {};
        return (
          <div class="srow">
            <span class="acc-dot" style={{ width: '12px', height: '12px', borderRadius: '50%', background: a.color || colorFor(a.email), flex: 'none' }} />
            <div class="lab"><div><b>{a.name || a.email}</b> <span class="muted">{a.type.toUpperCase()}</span>{!a.enabled ? <span class="muted"> (avstängt)</span> : null}</div><div class="help">{a.email} · {a.incoming.host}{st.error ? <span style={{ color: 'var(--flag)' }}> · {st.error}</span> : null}{a.secretError ? <span style={{ color: 'var(--flag)' }}> · lösenordet behöver anges igen</span> : null}</div></div>
            <button class="iconbtn" title="Upp" onClick={() => up(i, -1)}>▲</button>
            <button class="iconbtn" title="Ner" onClick={() => up(i, 1)}>▼</button>
            <button class="btn small" onClick={() => openDialog({ type: 'account', accountId: a.id, back: 'settings' })}>Redigera</button>
            <button class="btn small" onClick={async () => { if (await confirmDlg(`Ta bort kontot ${a.email} från Noixerus E-post? Breven på servern påverkas inte.`, 'Ta bort')) { await mail.disconnect(a.id); await store.clearAccount(a.id); await removeAccount(a.id); mail.startTimers(); refreshList(); openDialog({ type: 'settings', page: 'konton' }); } else openDialog({ type: 'settings', page: 'konton' }); }}>Ta bort</button>
          </div>
        );
      })}
    </>
  );
}

function AdvancedPage({ s, onSet }) {
  const [log, setLog] = useState(false);
  const exportSettings = () => platform.saveFile('noixerus-installningar.json', new TextEncoder().encode(JSON.stringify(s, null, 2)), 'application/json');
  const importSettings = (e) => { const f = e.target.files[0]; if (!f) return; f.text().then((t) => { replaceSettings(JSON.parse(t)); toast('Inställningarna lästes in'); bump(); }).catch(errToast); };
  return (
    <>
      <h3>Hämta post</h3>
      <Row label="Hämta post när programmet startar"><Tog k="checkOnStart" s={s} onSet={onSet} /></Row>
      <Row label="Avisera om nya brev"><Tog k="notify" s={s} onSet={onSet} /></Row>
      <Row label="Spela ljud vid ny post"><Tog k="sound" s={s} onSet={onSet} /></Row>
      <Row label="Ladda ner hela brev upp till" help="Hela brevet sparas lokalt för snabb visning och fritextsökning."><Num k="maxBodyKB" s={s} onSet={onSet} min={50} max={20000} step={50} unit="kB" /></Row>
      <h3>Sökning</h3>
      <Row label="Ladda ner alla brev för snabb sökning" help="Hämtar rubriker och text för varje brev i alla mappar i bakgrunden, så att sökningen går blixtsnabbt och hittar allt. Tar plats, men bilagor sparas inte."><Tog k="indexAll" s={s} onSet={(p) => { onSet(p); if (p.indexAll) for (const a of getAccounts()) mail.indexAccount(a); }} /></Row>
      <Row label="Sök automatiskt även på servern" help="Tills allt är nedladdat frågas servern också när du söker."><Tog k="autoServerSearch" s={s} onSet={onSet} /></Row>
      <div class="card" style={{ marginBottom: '10px' }}>
        <div class="muted" style={{ marginBottom: '6px' }}>Sökindex: {indexState.ready ? `${indexState.n.toLocaleString('sv-SE')} brev klara att söka i (${indexState.mode})` : `laddas… ${indexState.n.toLocaleString('sv-SE')}`}</div>
        {getAccounts().filter((a) => a.type !== 'pop3').map((a) => {
          const st = mail.indexStatus.get(a.id) || {};
          const txt = st.phase === 'rubriker' ? `hämtar rubriker… ${st.headers || 0} nya${st.total ? ' av ' + st.total.toLocaleString('sv-SE') : ''}` : st.phase === 'text' ? `hämtar text… ${(st.texts || 0).toLocaleString('sv-SE')} brev` : st.complete ? `klart ${st.finished ? new Date(st.finished).toLocaleString('sv-SE') : ''}` : st.phase === 'fel' ? 'avbröts: ' + st.error : st.phase === 'av' ? 'avstängt' : 'väntar';
          return <div class="row" style={{ padding: '3px 0' }}><span class="ellipsis" style={{ flex: 1 }}><b>{a.name || a.email}</b> – {txt}</span><button class="btn small" onClick={() => { mail.indexStatus.delete(a.id); mail.indexAccount(a); bump(); }}>Indexera om</button></div>;
        })}
      </div>
      <h3>Inloggning med OAuth</h3>
      <div class="muted" style={{ fontSize: '.88em', marginBottom: '6px' }}>För att logga in med Google- eller Microsoft-knappen behövs ett eget klient-ID (gratis) – se instruktionerna i README-filen. Gmail fungerar även med applösenord utan detta.</div>
      <div class="fieldrow">
        <div class="field"><label>Google klient-ID</label><input type="text" value={s.oauth.google.clientId} onChange={(e) => onSet({ oauth: { ...s.oauth, google: { ...s.oauth.google, clientId: e.target.value.trim() } } })} /></div>
        <div class="field"><label>Google klienthemlighet</label><input type="text" value={s.oauth.google.clientSecret} onChange={(e) => onSet({ oauth: { ...s.oauth, google: { ...s.oauth.google, clientSecret: e.target.value.trim() } } })} /></div>
      </div>
      <div class="field"><label>Microsoft klient-ID (program-ID)</label><input type="text" value={s.oauth.microsoft.clientId} onChange={(e) => onSet({ oauth: { ...s.oauth, microsoft: { clientId: e.target.value.trim() } } })} /></div>
      <h3>Säkerhetskopia av inställningar</h3>
      <div class="row"><button class="btn" onClick={exportSettings}><Icon name="download" size={16} />Exportera</button><label class="btn"><Icon name="open" size={16} />Importera<input type="file" accept=".json" style={{ display: 'none' }} onChange={importSettings} /></label></div>
      <h3>Felsökning</h3>
      <div class="row" style={{ flexWrap: 'wrap' }}>
        <button class="btn" onClick={() => setLog(!log)}>{log ? 'Dölj logg' : 'Visa anslutningslogg'}</button>
        <button class="btn" onClick={async () => { if (await confirmDlg('Rensa alla lokalt sparade brev? De hämtas igen från servern.', 'Rensa')) { for (const a of getAccounts()) if (a.type !== 'pop3') await store.clearAccount(a.id); toast('Cachen rensad'); mail.syncAll(); } openDialog({ type: 'settings', page: 'avancerat' }); }}>Rensa brevcache</button>
        <button class="btn danger" onClick={async () => { if (await confirmDlg('Återställ alla inställningar och teman till standard? Konton påverkas inte.', 'Återställ')) { resetSettings(); bump(); } openDialog({ type: 'settings', page: 'avancerat' }); }}>Återställ inställningar</button>
      </div>
      {log ? <pre class="logbox" style={{ marginTop: '10px' }}>{mail.logs.slice(-300).join('\n')}</pre> : null}
    </>
  );
}

function AboutPage() {
  return (
    <div style={{ textAlign: 'center', paddingTop: '20px' }}>
      <img src="icon.png" width="96" height="96" alt="" />
      <h2 style={{ margin: '10px 0 0' }}>Noixerus E-post</h2>
      <div class="muted">Version {VERSION} · {platform.name}</div>
      <p style={{ maxWidth: '460px', margin: '20px auto', lineHeight: 1.6 }}>Ett e-postprogram – bara e-post, inget annat. IMAP, POP3 och SMTP, enad inkorg, snabb sökning och {THEMES.length} teman från Apple Mail och Outlook till Eudora, Pegasus Mail, Thunderbird och Claws Mail.</p>
      <div class="muted" style={{ fontSize: '.85em' }}>Sökning: skriv t.ex. <code>från:anna faktura</code>, <code>har:bilaga efter:2026-01-01</code>, <code>är:oläst</code>, <code>ämne:"möte imorgon"</code> eller <code>-nyhetsbrev</code>.</div>
    </div>
  );
}

export function SettingsDialog({ page: initial }) {
  const [page, setPage] = useState(initial || (app.mobile ? null : 'tema'));
  const s = getSettings();
  const onSet = (p) => setSetting(p);
  // bakåtknappen på Android går tillbaka till listan med sidor
  if (app.dialog) app.dialog.back = app.mobile && page && !initial ? () => setPage(null) : null;
  const P = { tema: ThemePage, utseende: LookPage, layout: LayoutPage, typsnitt: FontPage, mappar: FolderPage, lista: ListPage, lasa: ReadPage, skriva: WritePage, konton: AccountsPage, avancerat: AdvancedPage, om: AboutPage }[page];
  return (
    <div class="overlay"><div class="dialog">
      <div class="dhead">
        {app.mobile && page ? <button class="iconbtn" onClick={() => setPage(null)}><Icon name="back" /></button> : <Icon name="settings" />}
        <h2>{page ? PAGES.find((x) => x[0] === page)[1] : 'Inställningar'}</h2>
        <button class="iconbtn" onClick={closeDialog} title="Stäng"><Icon name="close" size={16} /></button>
      </div>
      <div class={'settings' + (page ? ' has-page' : '')} style={{ flex: 1, minHeight: 0 }}>
        <nav>{PAGES.map(([id, label, icon]) => <div class={page === id ? 'sel' : ''} onClick={() => (id === 'synk' ? openDialog({ type: 'sync' }) : setPage(id))}><Icon name={icon} size={17} />{label}</div>)}</nav>
        <div class="spage" key={page}>{P ? <P s={s} onSet={onSet} /> : null}</div>
      </div>
    </div></div>
  );
}
