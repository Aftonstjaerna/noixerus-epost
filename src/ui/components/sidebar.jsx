import { Icon, ROLE_ICON } from '../icons.jsx';
import { app, bump, useApp, setView, openMenu, actions, promptDlg, confirmDlg, toast, errToast, refreshList, openDialog, rowByKey } from '../state.js';
import { newDraft, openComposer } from '../compose.js';
import { mail, ROLE_NAMES } from '../../core/mail.js';
import { getAccounts, saveAccount, isGmail } from '../../core/accounts.js';
import { getSettings, setSettings } from '../settings.js';
import { colorFor, MOD } from '../util.js';

const ROLE_ORDER = ['inbox', 'flagged', 'important', 'drafts', 'sent', 'archive', 'all', 'junk', 'trash'];

function sortFolders(fs) {
  return [...fs].sort((a, b) => {
    const ra = a.role ? ROLE_ORDER.indexOf(a.role) : 99, rb = b.role ? ROLE_ORDER.indexOf(b.role) : 99;
    if (a.depth === 0 && b.depth === 0 && ra !== rb) return ra - rb;
    return a.path.localeCompare(b.path, 'sv');
  });
}

// Bygg träd med föräldrar före barn
function treeOrder(fs) {
  const byParent = new Map();
  for (const f of fs) {
    const parts = f.path.split(f.delimiter || '/');
    const parent = parts.length > 1 ? parts.slice(0, -1).join(f.delimiter || '/') : '';
    if (!byParent.has(parent)) byParent.set(parent, []);
    byParent.get(parent).push(f);
  }
  const out = [];
  const paths = new Set(fs.map((f) => f.path));
  const walk = (p, d) => { for (const f of sortFolders(byParent.get(p) || [])) { out.push({ ...f, depth: d }); walk(f.path, d + 1); } };
  walk('', 0);
  // föräldralösa (t.ex. dolda föräldrar)
  for (const [p, list] of byParent) if (p && !paths.has(p)) for (const f of sortFolders(list)) if (!out.find((x) => x.path === f.path)) { out.push({ ...f, depth: 0 }); walk(f.path, 1); }
  return out;
}

export function folderCount(f, s) {
  const u = f.unseen || 0, t = f.total || 0;
  switch (s.showCounts) {
    case 'none': return '';
    case 'total': return t || '';
    case 'both': return t ? (u ? `${u}/${t}` : t) : '';
    default: return u || '';
  }
}

function dropHandlers(acc, path) {
  return {
    onDragOver: (e) => { if (e.dataTransfer.types.includes('noix/keys')) { e.preventDefault(); e.currentTarget.classList.add('drop'); } },
    onDragLeave: (e) => e.currentTarget.classList.remove('drop'),
    onDrop: (e) => {
      e.preventDefault();
      e.currentTarget.classList.remove('drop');
      const keys = JSON.parse(e.dataTransfer.getData('noix/keys') || '[]');
      const msgs = keys.map(rowByKey).filter(Boolean).flatMap((m) => m._thread || [m]);
      if (e.ctrlKey || e.altKey) actions.copyTo(msgs, acc.id, path); else actions.moveTo(msgs, acc.id, path);
    },
  };
}

function folderMenu(e, acc, f) {
  const fs = mail.getFolders(acc.id);
  openMenu(e, [
    { label: 'Uppdatera', icon: 'refresh', action: () => mail.syncBox(acc, f.path).then(refreshList).catch(errToast) },
    { label: 'Markera alla som lästa', icon: 'read', action: () => mail.markFolderRead(acc, f.path).then(refreshList).catch(errToast) },
    '-',
    acc.type !== 'pop3' && { label: 'Ny undermapp…', icon: 'plus', action: async () => { const n = await promptDlg('Namn på ny mapp i ' + f.name + ':'); if (n) mail.createFolder(acc, f.path + (f.delimiter || '/') + n).catch(errToast); } },
    acc.type !== 'pop3' && !f.role && { label: 'Byt namn…', action: async () => { const n = await promptDlg('Nytt namn:', f.name); if (n && n !== f.name) { const parts = f.path.split(f.delimiter || '/'); parts[parts.length - 1] = n; mail.renameFolder(acc, f.path, parts.join(f.delimiter || '/')).catch(errToast); } } },
    acc.type !== 'pop3' && !f.role && f.path !== 'INBOX' && { label: 'Ta bort mapp…', icon: 'trash', action: async () => { if (await confirmDlg(`Ta bort mappen "${f.name}" och alla brev i den?`, 'Ta bort')) mail.deleteFolder(acc, f.path).catch(errToast); } },
    (f.role === 'trash' || f.role === 'junk') && { label: 'Töm ' + ROLE_NAMES[f.role].toLowerCase() + '…', icon: 'trash', action: async () => { if (await confirmDlg(`Radera alla brev i ${ROLE_NAMES[f.role].toLowerCase()} för gott?`, 'Töm')) { const n = await mail.emptyFolder(acc, f.path).catch(errToast); toast(`${n || 0} brev raderade`); refreshList(); } } },
    '-',
    { label: 'Dölj mappen', icon: 'eye', action: async () => { acc.hiddenFolders = [...(acc.hiddenFolders || []), f.path]; await saveAccount(acc); bump(); } },
    { label: 'Använd som…', sub: ['inbox', 'drafts', 'sent', 'archive', 'junk', 'trash'].map((r) => ({ label: ROLE_NAMES[r], check: f.role === r, action: async () => { acc.roleOverrides = { ...(acc.roleOverrides || {}), [r]: f.path }; for (const x of fs) if (x.role === r) x.role = null; f.role = r; await saveAccount(acc); bump(); } })) },
  ]);
}

export function FolderTree() {
  useApp('folders', 'ui');
  const s = getSettings();
  const v = app.view;
  const accounts = getAccounts();
  const toggle = (k) => { setSettings({ collapsed: { ...s.collapsed, [k]: !s.collapsed[k] } }); bump(); };
  const isSel = (x) => x.kind === v.kind && x.role === v.role && x.accountId === v.accountId && x.path === v.path && x.label === v.label;
  const out = [];

  // Smarta mappar
  if (s.unifiedInbox && accounts.length) {
    const smart = [['inbox', 'Alla inkorgar', 'inbox'], ['unread', 'Olästa', 'mail'], ['flagged', 'Flaggade', 'star'], ['drafts', 'Alla utkast', 'drafts'], ['sent', 'Alla skickade', 'sent'], ['all', 'Alla brev', 'all']].filter(([r]) => s.smartFolders[r]);
    if (smart.length) {
      out.push(<div role="button" class={'sect' + (s.collapsed.__smart ? ' closed' : '')} onClick={() => toggle('__smart')}><Icon name="chevronDown" size={12} className="tw" />Översikt</div>);
      if (!s.collapsed.__smart) for (const [role, name, icon] of smart) {
        const view = { kind: 'unified', role };
        let unseen = 0;
        if (role === 'inbox') for (const a of accounts) { const f = mail.folderByRole(a, 'inbox'); if (f && a.unified !== false) unseen += f.unseen || 0; }
        out.push(
          <div role="button" class={'fitem' + (isSel(view) ? ' sel' : '') + (unseen ? ' unread' : '')} onClick={() => setView(view)}>
            <Icon name={icon} size={17} /><span class="nm">{name}</span>{unseen && s.showCounts !== 'none' ? <span class="cnt">{unseen}</span> : null}
          </div>,
        );
      }
    }
  }

  for (const acc of accounts) {
    const st = mail.status.get(acc.id) || {};
    const fs = treeOrder(mail.getFolders(acc.id).filter((f) => !(acc.hiddenFolders || []).includes(f.path)));
    const closed = s.collapsed[acc.id];
    out.push(
      <div role="button" class={'sect' + (closed ? ' closed' : '')} onClick={() => toggle(acc.id)} onContextMenu={(e) => openMenu(e, [
        { label: 'Hämta post', icon: 'getMail', action: () => mail.fullSync(acc).then(refreshList) },
        { label: 'Uppdatera mapplistan', icon: 'refresh', action: () => mail.syncFolderList(acc).then(() => mail.refreshCounts(acc)).catch(errToast) },
        acc.type !== 'pop3' && { label: 'Ny mapp…', icon: 'plus', action: async () => { const n = await promptDlg('Namn på ny mapp:'); if (n) mail.createFolder(acc, n).catch(errToast); } },
        (acc.hiddenFolders || []).length && { label: 'Visa dolda mappar', icon: 'eye', action: async () => { acc.hiddenFolders = []; await saveAccount(acc); bump(); } },
        '-',
        { label: 'Kontoinställningar…', icon: 'settings', action: () => openDialog({ type: 'account', accountId: acc.id }) },
      ])}>
        <Icon name="chevronDown" size={12} className="tw" />
        {s.showAccountColor ? <span class="acc-dot" style={{ background: acc.color || colorFor(acc.email) }} /> : null}
        <span class="ellipsis" style={{ flex: 1 }}>{acc.name || acc.email}</span>
        {st.state === 'error' ? <span class="err" title={st.error}>⚠</span> : st.state === 'sync' ? <Icon name="refresh" size={12} className="spin" /> : null}
      </div>,
    );
    if (closed) continue;
    if (!fs.length) out.push(<div class="fitem noselect" style={{ '--d': 0 }}><span class="nm muted">{st.state === 'error' ? 'Kunde inte ansluta' : 'Hämtar mappar…'}</span></div>);
    for (const f of fs) {
      const view = { kind: 'folder', accountId: acc.id, path: f.path };
      const cnt = folderCount(f, s);
      const nm = f.role && f.depth === 0 ? ROLE_NAMES[f.role] : f.role && isGmail(acc) ? ROLE_NAMES[f.role] : f.name;
      out.push(
        <div role="button" class={'fitem' + (isSel(view) ? ' sel' : '') + (f.unseen ? ' unread' : '') + (f.noselect ? ' noselect' : '')} style={{ '--d': f.depth }} title={f.path}
          onClick={() => !f.noselect && setView(view)} onContextMenu={(e) => !f.noselect && folderMenu(e, acc, f)} {...(f.noselect ? {} : dropHandlers(acc, f.path))}>
          <Icon name={ROLE_ICON[f.role] || (isSel(view) ? 'folderOpen' : 'folder')} size={17} />
          <span class="nm">{nm}</span>
          {cnt !== '' ? <span class="cnt">{cnt}</span> : null}
        </div>,
      );
    }
    // Gmail-etiketter som finns på brev men visas via mappar ändå – här: etiketter från cachen
    if (s.showLabels && isGmail(acc) && acc.labelList && acc.labelList.length) {
      for (const l of acc.labelList) {
        const view = { kind: 'label', accountId: acc.id, label: l };
        out.push(<div role="button" class={'fitem' + (isSel(view) ? ' sel' : '')} style={{ '--d': 0 }} onClick={() => setView(view)}><span class="label-chip" style={{ background: colorFor(l) }} /><span class="nm">{l}</span></div>);
      }
    }
  }
  if (!accounts.length) {
    out.push(<div style={{ padding: '20px 16px' }} class="muted">Inga konton ännu.<br /><br /><button class="btn primary" onClick={() => openDialog({ type: 'account' })}><Icon name="plus" size={16} />Lägg till konto</button></div>);
  }
  return <>{out}</>;
}

// Rad längst ner: när posten hämtades senast, eller vad som är fel
export function SyncStatus() {
  useApp('folders');
  const accs = getAccounts().filter((a) => a.enabled);
  if (!accs.length) return null;
  const st = accs.map((a) => ({ a, ...(mail.status.get(a.id) || {}) }));
  const errs = st.filter((x) => x.state === 'error');
  const busy = app.checking || st.some((x) => x.state === 'sync');
  const last = Math.max(0, ...st.map((x) => x.lastSync || 0));
  const push = st.some((x) => x.push);
  const text = errs.length ? `${errs.length === 1 ? errs[0].a.name || errs[0].a.email : errs.length + ' konton'} har problem` : busy ? 'Hämtar post…' : last ? `Hämtat ${new Date(last).toLocaleTimeString('sv-SE', { hour: '2-digit', minute: '2-digit' })}` : 'Inte hämtat än';
  const tip = errs.length ? errs.map((x) => (x.a.name || x.a.email) + ': ' + x.error).join('\n') : push ? 'Nya brev kommer in direkt när de skickas' : 'Hämta post (F5)';
  return (
    <button class={'syncst' + (errs.length ? ' err' : '')} title={tip} onClick={() => (errs.length ? openMenu({ preventDefault() {}, stopPropagation() {}, clientX: 20, clientY: window.innerHeight - 60 }, [
      ...errs.flatMap((x) => [{ header: x.a.name || x.a.email }, { label: String(x.error || 'Okänt fel').slice(0, 90), icon: 'info', action: () => openDialog({ type: 'account', accountId: x.a.id }) }]),
      '-', { label: 'Försök igen', icon: 'refresh', action: () => actions.checkMail() }], 'Problem med konton') : actions.checkMail())}>
      <Icon name={errs.length ? 'info' : 'refresh'} size={15} className={busy && !errs.length ? 'spin' : ''} /><span>{text}</span>
    </button>
  );
}

export function Sidebar({ style }) {
  const e = app.eff;
  const modern = e && e.shell === 'modern';
  return (
    <div class="pane sidebar" style={style}>
      {modern ? (
        <div class="side-top"><button class="compose" onClick={() => openComposer(newDraft())} title={`Nytt brev (${MOD}N)`}><Icon name="compose" size={18} />Nytt brev</button></div>
      ) : (
        <div class="side-tools">
          <span class="muted">Mappar</span>
          <button class="iconbtn" title="Bara ikoner" onClick={() => setSidebarMode('rail')}><Icon name="chevronRight" size={14} className="flipx" /></button>
          <button class="iconbtn" title="Dölj mappfältet" onClick={() => setSidebarMode('hidden')}><Icon name="close" size={14} /></button>
        </div>
      )}
      <nav class="side-scroll"><FolderTree /></nav>
      {modern ? <div class="side-foot"><SyncStatus /></div> : null}
      {e && e.themeObj.outlookBar ? <div class="outlookbar"><button class="sel"><Icon name="mail" />E-post</button></div> : null}
    </div>
  );
}

// ---------- Mappfältets läge: hela, bara ikoner eller dolt ----------
export function sidebarMode() {
  const s = getSettings();
  if (s.sidebarAutoHide && app.view && app.view.kind === 'unified' && app.view.role === 'inbox') return 'hidden';
  return s.sidebarMode || 'full';
}
export function setSidebarMode(mode) { setSettings({ sidebarMode: mode }); bump(); }
export function cycleSidebar() {
  const m = getSettings().sidebarMode || 'full';
  setSidebarMode(m === 'full' ? 'rail' : m === 'rail' ? 'hidden' : 'full');
}

function accountInitials(acc) {
  const t = (acc.name || acc.email || '?').replace(/@.*/, '').replace(/[^\p{L}\p{N} ._-]/gu, ' ').trim().split(/[\s._-]+/).filter(Boolean);
  return ((t[0] || '?')[0] + (t.length > 1 ? t[t.length - 1][0] : '')).toUpperCase();
}

// Smal list med ikoner: översikten och ett runt märke per konto (klick visar kontots mappar)
export function SideRail() {
  useApp('folders', 'ui');
  const modern = app.eff && app.eff.shell === 'modern';
  const s = getSettings();
  const v = app.view;
  const accounts = getAccounts();
  const isSel = (x) => JSON.stringify(x) === JSON.stringify(v);
  const smart = [['inbox', 'Alla inkorgar', 'inbox'], ['unread', 'Olästa', 'mail'], ['flagged', 'Flaggade', 'star'], ['sent', 'Alla skickade', 'sent']].filter(([r]) => s.unifiedInbox && accounts.length && s.smartFolders[r]);
  let unseenAll = 0;
  for (const a of accounts) { const f = mail.folderByRole(a, 'inbox'); if (f && a.unified !== false) unseenAll += f.unseen || 0; }
  const anySync = accounts.some((a) => (mail.status.get(a.id) || {}).state === 'sync');
  const folderMenuFor = (e, acc) => {
    const fs = treeOrder(mail.getFolders(acc.id).filter((f) => !(acc.hiddenFolders || []).includes(f.path) && !f.noselect));
    openMenu(e, [
      { header: acc.name || acc.email },
      ...fs.map((f) => ({ label: '\u00a0\u00a0'.repeat(f.depth) + (f.role && (f.depth === 0 || isGmail(acc)) ? ROLE_NAMES[f.role] : f.name) + (f.unseen ? `  (${f.unseen})` : ''), icon: ROLE_ICON[f.role] || 'folder', check: isSel({ kind: 'folder', accountId: acc.id, path: f.path }), action: () => setView({ kind: 'folder', accountId: acc.id, path: f.path }) })),
      '-',
      { label: 'Hämta post', icon: 'getMail', action: () => mail.fullSync(acc).then(refreshList).catch(errToast) },
      { label: 'Kontoinställningar…', icon: 'settings', action: () => openDialog({ type: 'account', accountId: acc.id }) },
    ]);
  };
  return (
    <div class="pane siderail">
      {modern ? <button class="rbtn compose" title={`Nytt brev (${MOD}N)`} onClick={() => openComposer(newDraft())}><Icon name="compose" size={18} /></button> : <button class="rbtn" title="Visa mappfältet" onClick={() => setSidebarMode('full')}><Icon name="menu" size={18} /></button>}
      <button class={'rbtn' + (anySync ? ' busy' : '')} title="Hämta post (F5)" onClick={() => actions.checkMail()}><Icon name="refresh" size={18} className={anySync ? 'spin' : ''} /></button>
      <div class="rsep" />
      {smart.map(([role, name, icon]) => {
        const view = { kind: 'unified', role };
        return (
          <button class={'rbtn' + (isSel(view) ? ' sel' : '')} title={name} onClick={() => setView(view)}>
            <Icon name={icon} size={19} />
            {role === 'inbox' && unseenAll ? <span class="rbadge">{unseenAll > 999 ? '999+' : unseenAll}</span> : null}
          </button>
        );
      })}
      {smart.length ? <div class="rsep" /> : null}
      {accounts.map((acc) => {
        const st = mail.status.get(acc.id) || {};
        const inbox = mail.folderByRole(acc, 'inbox');
        const here = v && v.accountId === acc.id;
        const n = inbox ? inbox.unseen || 0 : 0;
        return (
          <button class={'racc' + (here ? ' sel' : '') + (st.state === 'sync' ? ' busy' : '') + (st.state === 'error' ? ' err' : '')} title={(acc.name ? acc.name + ' – ' : '') + acc.email + (st.state === 'error' ? '\n' + (st.error || 'Fel') : '')}
            onClick={(e) => { if (inbox && !(here && v.path === inbox.path)) setView({ kind: 'folder', accountId: acc.id, path: inbox.path }); else folderMenuFor(e, acc); }}
            onContextMenu={(e) => { e.preventDefault(); folderMenuFor(e, acc); }} {...(inbox ? dropHandlers(acc, inbox.path) : {})}>
            <span class="rav" style={{ background: acc.color || colorFor(acc.email) }}>{accountInitials(acc)}</span>
            {n ? <span class="rbadge">{n > 999 ? '999+' : n}</span> : null}
            {st.state === 'error' ? <span class="rerr">!</span> : null}
          </button>
        );
      })}
    </div>
  );
}
