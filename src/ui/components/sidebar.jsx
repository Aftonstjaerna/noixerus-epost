import { Icon, ROLE_ICON } from '../icons.jsx';
import { app, bump, setView, openMenu, actions, promptDlg, confirmDlg, toast, errToast, refreshList, openDialog } from '../state.js';
import { mail, ROLE_NAMES } from '../../core/mail.js';
import { getAccounts, saveAccount, isGmail } from '../../core/accounts.js';
import { getSettings, setSettings } from '../settings.js';
import { colorFor } from '../util.js';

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
      const msgs = keys.map((k) => app.rows.find((m) => m.key === k) || app.messages.find((m) => m.key === k)).filter(Boolean).flatMap((m) => m._thread || [m]);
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

export function FolderTree({ compact }) {
  const s = getSettings();
  const v = app.view;
  const accounts = getAccounts();
  const toggle = (k) => { setSettings({ collapsed: { ...s.collapsed, [k]: !s.collapsed[k] } }); bump(); };
  const isSel = (x) => JSON.stringify(x) === JSON.stringify(v);
  const out = [];

  // Smarta mappar
  if (s.unifiedInbox && accounts.length) {
    const smart = [['inbox', 'Alla inkorgar', 'inbox'], ['unread', 'Olästa', 'mail'], ['flagged', 'Flaggade', 'star'], ['drafts', 'Alla utkast', 'drafts'], ['sent', 'Alla skickade', 'sent'], ['all', 'Alla brev', 'all']].filter(([r]) => s.smartFolders[r]);
    if (smart.length) {
      out.push(<div class={'sect' + (s.collapsed.__smart ? ' closed' : '')} onClick={() => toggle('__smart')}><Icon name="chevronDown" size={12} className="tw" />Översikt</div>);
      if (!s.collapsed.__smart) for (const [role, name, icon] of smart) {
        const view = { kind: 'unified', role };
        let unseen = 0;
        if (role === 'inbox') for (const a of accounts) { const f = mail.folderByRole(a, 'inbox'); if (f && a.unified !== false) unseen += f.unseen || 0; }
        out.push(
          <div class={'fitem' + (isSel(view) ? ' sel' : '') + (unseen ? ' unread' : '')} onClick={() => setView(view)}>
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
      <div class={'sect' + (closed ? ' closed' : '')} onClick={() => toggle(acc.id)} onContextMenu={(e) => openMenu(e, [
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
        {st.state === 'sync' ? <Icon name="refresh" size={12} className="spin" /> : st.state === 'error' ? <span class="err" title={st.error}>⚠</span> : null}
      </div>,
    );
    if (closed) continue;
    if (!fs.length) out.push(<div class="fitem noselect" style={{ '--d': 0 }}><span class="nm muted">{st.state === 'error' ? 'Kunde inte ansluta' : 'Hämtar mappar…'}</span></div>);
    for (const f of fs) {
      const view = { kind: 'folder', accountId: acc.id, path: f.path };
      const cnt = folderCount(f, s);
      const nm = f.role && f.depth === 0 ? ROLE_NAMES[f.role] : f.role && isGmail(acc) ? ROLE_NAMES[f.role] : f.name;
      out.push(
        <div class={'fitem' + (isSel(view) ? ' sel' : '') + (f.unseen ? ' unread' : '') + (f.noselect ? ' noselect' : '')} style={{ '--d': f.depth }} title={f.path}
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
        out.push(<div class={'fitem' + (isSel(view) ? ' sel' : '')} style={{ '--d': 0 }} onClick={() => setView(view)}><span class="label-chip" style={{ background: colorFor(l) }} /><span class="nm">{l}</span></div>);
      }
    }
  }
  if (!accounts.length) {
    out.push(<div style={{ padding: '20px 16px' }} class="muted">Inga konton ännu.<br /><br /><button class="btn primary" onClick={() => openDialog({ type: 'account' })}><Icon name="plus" size={16} />Lägg till konto</button></div>);
  }
  return <>{out}</>;
}

export function Sidebar({ style }) {
  const e = app.eff;
  return (
    <div class="pane sidebar" style={style}>
      <FolderTree />
      {e && e.themeObj.outlookBar ? (
        <div class="outlookbar" style={{ marginTop: 'auto' }}>
          <button class="sel"><Icon name="mail" />E-post</button>
        </div>
      ) : null}
    </div>
  );
}
