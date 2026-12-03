import { useState } from 'preact/hooks';
import { Icon } from '../icons.jsx';
import { app, bump, closeDialog, openDialog, toast, errToast, refreshList, setView } from '../state.js';
import { getSettings } from '../settings.js';
import { PROVIDERS, providerById, providerForEmail } from '../../core/providers.js';
import { autoconfig } from '../../core/autoconfig.js';
import { oauthLogin } from '../../core/oauth.js';
import { newAccount, saveAccount, getAccount, getSecret, setSecret } from '../../core/accounts.js';
import { mail } from '../../core/mail.js';
import { Switch } from './common.jsx';

const COLORS = ['#3b82f6', '#ef4444', '#10b981', '#f59e0b', '#8b5cf6', '#ec4899', '#14b8a6', '#f97316', '#64748b', '#84cc16'];

function ServerFields({ label, srv, onChange, showUser }) {
  const set = (p) => onChange({ ...srv, ...p });
  return (
    <div class="card" style={{ marginBottom: '10px' }}>
      <b>{label}</b>
      <div class="fieldrow" style={{ marginTop: '8px' }}>
        <div class="field" style={{ flex: 3 }}><label>Server</label><input type="text" value={srv.host} onInput={(e) => set({ host: e.target.value.trim() })} /></div>
        <div class="field" style={{ flex: 1 }}><label>Port</label><input type="number" value={srv.port} onInput={(e) => set({ port: Number(e.target.value) })} /></div>
        <div class="field" style={{ flex: 2 }}><label>Säkerhet</label>
          <select value={srv.security} onChange={(e) => { const sec = e.target.value; set({ security: sec }); }}>
            <option value="tls">SSL/TLS</option><option value="starttls">STARTTLS</option><option value="none">Ingen (osäkert)</option>
          </select></div>
      </div>
      {showUser ? <div class="field"><label>Användarnamn</label><input type="text" value={srv.user} onInput={(e) => set({ user: e.target.value.trim() })} /></div> : null}
    </div>
  );
}

export function AccountDialog({ accountId, back }) {
  const existing = accountId ? getAccount(accountId) : null;
  const [step, setStep] = useState(existing ? 'form' : 'provider');
  const [acc, setAcc] = useState(() => (existing ? JSON.parse(JSON.stringify(existing)) : newAccount({ color: COLORS[Math.floor(Math.random() * COLORS.length)] })));
  const [pass, setPass] = useState(existing ? getSecret(existing.id).pass || '' : '');
  const [smtpPass, setSmtpPass] = useState(existing ? getSecret(existing.id).smtpPass || '' : '');
  const [oauthTokens, setOauthTokens] = useState(null);
  const [adv, setAdv] = useState(!!existing);
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  const prov = providerById(acc.providerId);
  const set = (p) => setAcc((a) => ({ ...a, ...p }));
  const close = () => (back === 'settings' ? openDialog({ type: 'settings', page: 'konton' }) : closeDialog());

  const pickProvider = (p) => {
    const type = p.custom === 'pop3' ? 'pop3' : p.imap ? 'imap' : 'imap';
    set({
      providerId: p.id, type,
      incoming: p.custom ? { host: '', port: type === 'pop3' ? 995 : 993, security: 'tls', user: '' } : { ...p.imap, user: '' },
      smtp: p.custom ? { host: '', port: 465, security: 'tls', user: '', sameAuth: true } : { ...p.smtp, user: '', sameAuth: true },
      auth: p.auth[0].startsWith('oauth') && !getSettings().oauth[p.auth[0] === 'oauth-google' ? 'google' : 'microsoft'].clientId && p.auth.length > 1 ? p.auth[1] : p.auth[0] === 'apppassword' ? 'password' : p.auth[0],
      color: p.color && !p.custom ? p.color : acc.color,
    });
    setAdv(!!p.custom);
    setStep('form');
  };

  const onEmail = async (email) => {
    set({ email });
    if (acc.providerId.startsWith('custom') || !existing) {
      const p = providerForEmail(email);
      if (p && p.id !== acc.providerId && !existing) pickProvider(p);
    }
  };

  const detect = async (force) => {
    if (!acc.email.includes('@')) return;
    setBusy('Letar efter serverinställningar…');
    try {
      const c = await autoconfig(acc.email);
      if (c) {
        let applied = false;
        setAcc((a) => {
          if (!force && a.incoming.host) return a; // användaren har redan fyllt i
          applied = true;
          const inc = a.type === 'pop3' ? c.pop3 : c.imap;
          return {
            ...a,
            incoming: inc ? { host: inc.host, port: inc.port, security: inc.security, user: inc.username || a.email } : a.incoming,
            smtp: c.smtp ? { host: c.smtp.host, port: c.smtp.port, security: c.smtp.security, user: c.smtp.username || a.email, sameAuth: true } : a.smtp,
          };
        });
        setTimeout(() => { if (applied) { toast(c.guess ? 'Hittade inget – gissade servernamn. Kontrollera dem.' : 'Hittade inställningar för ' + c.name); setAdv(true); } }, 0);
      }
    } finally { setBusy(''); }
  };

  const doOauth = async () => {
    const kind = acc.auth === 'oauth-google' ? 'google' : 'microsoft';
    setBusy('Väntar på inloggning i webbläsaren…');
    setErr('');
    try {
      const t = await oauthLogin(kind, getSettings().oauth[kind], acc.email);
      setOauthTokens(t);
      toast('Inloggad!');
    } catch (e) { setErr(e.message); }
    finally { setBusy(''); }
  };

  const finalize = () => {
    const a = { ...acc };
    if (!a.incoming.user) a.incoming = { ...a.incoming, user: a.email };
    if (!a.smtp.user) a.smtp = { ...a.smtp, user: a.incoming.user || a.email };
    if (!a.name) a.name = prov && !prov.custom ? (a.email.split('@')[1] || prov.name) : a.email;
    return a;
  };

  const save = async (skipTest) => {
    setErr('');
    const a = finalize();
    if (!a.email.includes('@')) return setErr('Ange en e-postadress.');
    if (!a.incoming.host || !a.smtp.host) { setAdv(true); return setErr('Ange servrar för inkommande och utgående post.'); }
    const secret = { pass, smtpPass };
    if (a.auth.startsWith('oauth')) {
      if (oauthTokens) Object.assign(secret, oauthTokens);
      else if (!getSecret(a.id).refreshToken) return setErr('Klicka på knappen för att logga in först.');
    }
    if (!skipTest) {
      setBusy('Testar anslutningen…');
      try { await mail.testAccount(a, secret); }
      catch (e) { setBusy(''); return setErr('Det gick inte att ansluta: ' + e.message); }
    }
    setBusy('Sparar…');
    await mail.disconnect(a.id);
    await saveAccount(a, secret);
    setBusy('');
    mail.startTimers();
    toast(existing ? 'Kontot uppdaterades' : 'Kontot lades till – hämtar post…');
    mail.fullSync(a).then(() => refreshList());
    if (!existing) setView({ kind: 'unified', role: 'inbox' });
    close();
  };

  if (step === 'provider') {
    return (
      <div class="overlay"><div class="dialog medium">
        <div class="dhead"><Icon name="user" /><h2>Lägg till e-postkonto</h2><button class="iconbtn" onClick={close}><Icon name="close" size={16} /></button></div>
        <div class="dbody">
          <p class="muted" style={{ marginTop: 0 }}>Välj din e-posttjänst, eller "Annan" för valfri IMAP- eller POP3-server.</p>
          <div class="prov-grid">
            {PROVIDERS.map((p) => <div class="prov" onClick={() => pickProvider(p)}><span class="pd" style={{ background: p.color }} />{p.name}</div>)}
          </div>
          <div class="row" style={{ marginTop: '16px' }}><span class="muted" style={{ flex: 1 }}>Har du redan konton på en annan enhet?</span><button class="btn" onClick={() => openDialog({ type: 'sync' })}><Icon name="sync" size={16} />Hämta konton från annan enhet</button></div>
        </div>
      </div></div>
    );
  }

  const authOpts = prov ? prov.auth : ['password'];
  const usesOauth = acc.auth.startsWith('oauth');
  return (
    <div class="overlay"><div class="dialog medium">
      <div class="dhead">
        {!existing ? <button class="iconbtn" onClick={() => setStep('provider')}><Icon name="back" /></button> : <Icon name="user" />}
        <h2>{existing ? 'Kontoinställningar' : 'Nytt konto – ' + (prov ? prov.name : '')}</h2>
        <button class="iconbtn" onClick={close}><Icon name="close" size={16} /></button>
      </div>
      <div class="dbody">
        {prov && prov.help ? <div class="banner" style={{ margin: '0 0 12px' }}><Icon name="info" size={16} /><span style={{ flex: 1 }}>{prov.help}</span>{prov.helpUrl ? <a href={prov.helpUrl} onClick={(e) => { e.preventDefault(); import('../../core/platform.js').then((m) => m.platform.openExternal(prov.helpUrl)); }}>Öppna</a> : null}</div> : null}
        <div class="fieldrow">
          <div class="field"><label>Ditt namn (visas för mottagare)</label><input type="text" value={acc.fromName} onInput={(e) => set({ fromName: e.target.value })} placeholder="Förnamn Efternamn" /></div>
          <div class="field"><label>E-postadress</label><input type="text" value={acc.email} onInput={(e) => onEmail(e.target.value.trim())} onBlur={() => prov && prov.custom && !acc.incoming.host && detect()} placeholder="namn@exempel.se" /></div>
        </div>
        {authOpts.length > 1 ? (
          <div class="field"><label>Inloggning</label>
            <select value={acc.auth} onChange={(e) => set({ auth: e.target.value })}>
              {authOpts.map((o) => <option value={o === 'apppassword' ? 'password' : o}>{{ apppassword: 'Applösenord', password: 'Lösenord', 'oauth-google': 'Logga in med Google', 'oauth-microsoft': 'Logga in med Microsoft' }[o]}</option>)}
            </select></div>
        ) : null}
        {usesOauth ? (
          <div class="row" style={{ marginBottom: '10px' }}>
            <button class="btn primary" onClick={doOauth} disabled={!!busy}><Icon name="key" size={16} />{acc.auth === 'oauth-google' ? 'Logga in med Google' : 'Logga in med Microsoft'}</button>
            {oauthTokens || (existing && getSecret(existing.id).refreshToken) ? <span style={{ color: '#16a34a' }}>✓ Inloggad</span> : null}
          </div>
        ) : (
          <div class="field"><label>{authOpts.includes('apppassword') ? 'Applösenord' : 'Lösenord'}</label><input type="password" value={pass} onInput={(e) => setPass(e.target.value)} autoComplete="new-password" /></div>
        )}
        <div class="fieldrow">
          <div class="field"><label>Kontonamn (visas i mapplistan)</label><input type="text" value={acc.name} onInput={(e) => set({ name: e.target.value })} placeholder={acc.email || 'T.ex. Jobbet'} /></div>
          <div class="field" style={{ flex: 'none' }}><label>Färg</label><div class="row" style={{ gap: '4px' }}>{COLORS.map((c) => <span onClick={() => set({ color: c })} style={{ width: '20px', height: '20px', borderRadius: '50%', background: c, outline: acc.color === c ? '2px solid var(--fg)' : 'none', outlineOffset: '2px', cursor: 'default' }} />)}</div></div>
        </div>
        <a href="#" onClick={(e) => { e.preventDefault(); setAdv(!adv); }}>{adv ? '▾ Dölj serverinställningar' : '▸ Serverinställningar och mer'}</a>
        {adv ? (
          <div style={{ marginTop: '10px' }}>
            {prov && prov.custom ? (
              <div class="row" style={{ marginBottom: '10px' }}>
                <span>Typ:</span>
                <select value={acc.type} onChange={(e) => set({ type: e.target.value, incoming: { ...acc.incoming, port: e.target.value === 'pop3' ? 995 : 993 } })}><option value="imap">IMAP</option><option value="pop3">POP3</option></select>
                <button class="btn small" onClick={() => detect(true)} disabled={!!busy}>Hitta inställningar automatiskt</button>
              </div>
            ) : null}
            <ServerFields label={`Inkommande (${acc.type.toUpperCase()})`} srv={acc.incoming} onChange={(v) => set({ incoming: v })} showUser />
            <ServerFields label="Utgående (SMTP)" srv={acc.smtp} onChange={(v) => set({ smtp: v })} showUser={!acc.smtp.sameAuth} />
            {!usesOauth ? <div class="srow"><div class="lab">Samma inloggning för utgående post</div><Switch checked={acc.smtp.sameAuth} onChange={(v) => set({ smtp: { ...acc.smtp, sameAuth: v } })} /></div> : null}
            {!acc.smtp.sameAuth && !usesOauth ? <div class="field"><label>Lösenord för SMTP</label><input type="password" value={smtpPass} onInput={(e) => setSmtpPass(e.target.value)} /></div> : null}
            <div class="field" style={{ marginTop: '10px' }}><label>Signatur (text eller HTML)</label><textarea rows="4" value={acc.signature} onInput={(e) => set({ signature: e.target.value })} /></div>
            <div class="srow"><div class="lab">Kontrollera ny post var</div><select value={acc.checkMinutes} onChange={(e) => set({ checkMinutes: Number(e.target.value) })}>{[[0, 'Manuellt'], [1, 'minut'], [2, '2:a minut'], [5, '5:e minut'], [10, '10:e minut'], [15, '15:e minut'], [30, '30:e minut'], [60, 'timme']].map(([v, l]) => <option value={v}>{l}</option>)}</select></div>
            <div class="srow"><div class="lab">Antal brev per mapp att hämta rubriker för</div><input type="number" value={acc.syncCount} min="50" max="20000" step="50" onInput={(e) => set({ syncCount: Number(e.target.value) })} /></div>
            <div class="srow"><div class="lab">Antal brev att ladda ner helt (för sökning)</div><input type="number" value={acc.bodyCount} min="0" max="20000" step="50" onInput={(e) => set({ bodyCount: Number(e.target.value) })} /></div>
            {acc.type === 'pop3' ? <div class="srow"><div class="lab">Lämna kvar brev på servern</div><Switch checked={acc.leaveOnServer} onChange={(v) => set({ leaveOnServer: v })} /></div> : null}
            {acc.type === 'pop3' ? <div class="srow"><div class="lab">Ta bort från servern när de raderas här</div><Switch checked={acc.deleteOnServerWhenDeleted} onChange={(v) => set({ deleteOnServerWhenDeleted: v })} /></div> : null}
            <div class="srow"><div class="lab">Spara kopia av skickade brev</div><Switch checked={acc.saveSent !== false} onChange={(v) => set({ saveSent: v })} /></div>
            <div class="srow"><div class="lab">Kontot är aktivt</div><Switch checked={acc.enabled} onChange={(v) => set({ enabled: v })} /></div>
          </div>
        ) : null}
        {err ? <div class="banner" style={{ margin: '12px 0 0', background: 'color-mix(in srgb, var(--flag) 15%, var(--read))' }}>⚠ {err}</div> : null}
      </div>
      <div class="dfoot">
        {busy ? <span class="muted" style={{ marginRight: 'auto' }}>{busy}</span> : null}
        {err && !busy ? <button class="btn" onClick={() => save(true)} style={{ marginRight: 'auto' }}>Spara ändå</button> : null}
        <button class="btn" onClick={close}>Avbryt</button>
        <button class="btn primary" onClick={() => save(false)} disabled={!!busy}>{existing ? 'Spara' : 'Lägg till'}</button>
      </div>
    </div></div>
  );
}
