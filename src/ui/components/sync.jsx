import { useEffect, useRef, useState } from 'preact/hooks';
import QRCode from 'qrcode';
import jsQR from 'jsqr';
import { Icon } from '../icons.jsx';
import { closeDialog, toast, errToast, refreshList, bump } from '../state.js';
import { getSettings, setSettings, replaceSettings } from '../settings.js';
import { startSyncHost, connectSync, formatCode } from '../../core/sync.js';
import { exportAccounts, mergeAccounts, getAccounts } from '../../core/accounts.js';
import { mail } from '../../core/mail.js';
import { platform } from '../../core/platform.js';
import { Switch } from './common.jsx';

const LOCAL_ONLY = ['deviceName', 'lastSurprise', 'windowFrame'];

function bundle(opts) {
  const b = { accounts: exportAccounts() };
  if (opts && opts.includeSettings) {
    const s = { ...getSettings() };
    for (const k of LOCAL_ONLY) delete s[k];
    b.settings = s;
  }
  return b;
}

async function apply(b, allowSettings) {
  const r = await mergeAccounts(b.accounts || []);
  if (b.settings && allowSettings) {
    const keep = Object.fromEntries(LOCAL_ONLY.map((k) => [k, getSettings()[k]]));
    replaceSettings({ ...b.settings, ...keep });
    r.settings = true;
  }
  mail.startTimers();
  for (const a of getAccounts()) mail.fullSync(a).catch(() => {});
  setTimeout(refreshList, 1500);
  bump();
  return r;
}

function describe(r) {
  if (!r) return 'inget';
  const p = [];
  if (r.added) p.push(`${r.added} nya konton`);
  if (r.updated) p.push(`${r.updated} uppdaterade`);
  if (r.settings) p.push('inställningar');
  return p.length ? p.join(', ') : 'inga ändringar (allt fanns redan)';
}

function HostView({ onBack }) {
  const [host, setHost] = useState(null);
  const [qr, setQr] = useState('');
  const [log, setLog] = useState([]);
  const [err, setErr] = useState('');
  const [allowSettings, setAllowSettings] = useState(false);
  const allowRef = useRef(false);
  allowRef.current = allowSettings;
  const hostRef = useRef(null);
  useEffect(() => () => { if (hostRef.current) hostRef.current.stop(); }, []);
  const add = (t) => setLog((l) => [...l, new Date().toLocaleTimeString('sv-SE') + '  ' + t]);

  const start = async (ip) => {
    try {
      const h = await startSyncHost({
        getBundle: (o) => bundle(o),
        applyBundle: (b) => apply(b, allowRef.current),
        onEvent: (type, d) => {
          if (type === 'connect') add('En enhet ansluter…');
          else if (type === 'badkey') add('En enhet försökte med fel kod.');
          else if (type === 'received') add(`Utbyte med ${d.device || 'enhet'} klart. Tog emot: ${describe(d.result)}.`);
          else if (type === 'done') add(`${d.device || 'Enheten'} bekräftade: ${describe(d.result)}.`);
          else if (type === 'stopped') add('Servern är stängd.');
          else if (type === 'error') add('Fel: ' + d);
        },
      }, ip);
      setHost(h);
      hostRef.current = h;
      setQr(await QRCode.toDataURL(h.qr, { margin: 1, width: 240, errorCorrectionLevel: 'M' }));
      add(`Tillfällig server startad på ${h.ip}:${h.port}. Stängs automatiskt efter 15 minuter.`);
    } catch (e) { setErr(e.message); }
  };
  useEffect(() => { start(); return () => {}; }, []);
  const stop = () => { if (host) host.stop(); hostRef.current = null; setHost(null); onBack(); };
  return (
    <div class="steps">
      {err ? <div class="banner">⚠ {err}</div> : null}
      {host ? (
        <div class="row" style={{ alignItems: 'flex-start', gap: '20px', flexWrap: 'wrap' }}>
          <div class="qrbox"><img src={qr} width="220" height="220" alt="QR-kod" /></div>
          <div style={{ flex: 1, minWidth: '240px' }}>
            <p style={{ marginTop: 0 }}>På den andra enheten: öppna <b>Synka mellan enheter → Anslut till en annan enhet</b> och skanna QR-koden eller skriv in koden:</p>
            <div class="code-big">{host.pretty}</div>
            <p class="muted" style={{ fontSize: '.88em' }}>Båda enheterna måste vara på samma nätverk. Allt som skickas är krypterat med koden. Windows kan fråga om brandväggen ska släppa igenom Noixerus E-post – svara ja för privata nätverk.</p>
            {host.ips.length > 1 ? <div class="row"><span class="muted">Nätverk:</span><select value={host.ip} onChange={(e) => { host.stop(); start(e.target.value); }}>{host.ips.map((i) => <option>{i}</option>)}</select></div> : null}
            <div class="srow"><div class="lab">Tillåt att inställningar och teman skrivs över från den andra enheten</div><Switch checked={allowSettings} onChange={setAllowSettings} /></div>
          </div>
        </div>
      ) : !err ? <div class="muted">Startar…</div> : null}
      <pre class="logbox" style={{ height: '120px' }}>{log.join('\n')}</pre>
      <div class="row" style={{ justifyContent: 'flex-end' }}><button class="btn primary" onClick={stop}><Icon name="close" size={16} />Stäng servern</button></div>
    </div>
  );
}

function Scanner({ onCode }) {
  const video = useRef();
  const [err, setErr] = useState('');
  useEffect(() => {
    let stream, raf, alive = true;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    (async () => {
      try {
        if (platform.requestCamera) await platform.requestCamera();
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
        video.current.srcObject = stream;
        await video.current.play();
        const tick = () => {
          if (!alive) return;
          const v = video.current;
          if (v && v.videoWidth) {
            // Skanna i lägre upplösning (max 640 px) så att det går snabbt på mobilen
            const k = Math.min(1, 640 / v.videoWidth);
            canvas.width = Math.round(v.videoWidth * k); canvas.height = Math.round(v.videoHeight * k);
            ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const c = jsQR(img.data, img.width, img.height, { inversionAttempts: 'dontInvert' });
            if (c && /^NOIXSYNC:/i.test(c.data)) { onCode(c.data); return; }
          }
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch (e) { setErr('Kunde inte starta kameran: ' + e.message + '. Skriv in koden i stället.'); }
    })();
    return () => { alive = false; cancelAnimationFrame(raf); stream && stream.getTracks().forEach((t) => t.stop()); };
  }, []);
  return err ? <div class="banner">⚠ {err}</div> : <video class="scan" ref={video} playsInline muted />;
}

function ClientView({ onBack }) {
  const [code, setCode] = useState('');
  const [scan, setScan] = useState(false);
  const [mode, setMode] = useState('both');
  const [inclSettings, setInclSettings] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [err, setErr] = useState('');
  const go = async (c = code) => {
    setErr(''); setBusy(true); setScan(false);
    try {
      const r = await connectSync(c, { getBundle: () => bundle({ includeSettings: inclSettings }), applyBundle: (b) => apply(b, inclSettings) }, { mode, includeSettings: inclSettings });
      setResult(r);
    } catch (e) { setErr(e.message); }
    finally { setBusy(false); }
  };
  if (result) {
    return (
      <div class="steps">
        <div class="card"><h3 style={{ marginTop: 0 }}>✓ Klart!</h3>
          {mode !== 'push' ? <p>Tog emot från {result.device || 'den andra enheten'}: <b>{describe(result.received)}</b>.</p> : null}
          {mode !== 'pull' ? <p>Den andra enheten tog emot: <b>{describe(result.sent)}</b>.</p> : null}
          <p class="muted">Du kan nu stänga servern på den andra enheten.</p>
        </div>
        <div class="row" style={{ justifyContent: 'flex-end' }}><button class="btn primary" onClick={closeDialog}>Stäng</button></div>
      </div>
    );
  }
  return (
    <div class="steps">
      {scan ? <Scanner onCode={(c) => { setCode(c.replace(/^NOIXSYNC:/i, '')); go(c); }} /> : null}
      <div class="field"><label>Kod från den andra enheten</label>
        <div class="row"><input type="text" style={{ flex: 1, fontFamily: 'monospace', fontSize: '1.2em', letterSpacing: '.06em', textTransform: 'uppercase' }} value={code} placeholder="XXXX-XXXX-XXXX-XXXX-XXXX-XXX" onInput={(e) => setCode(e.target.value)} />
          <button class="btn" onClick={() => setScan(!scan)}><Icon name="qr" size={16} />{scan ? 'Sluta skanna' : 'Skanna QR-kod'}</button></div></div>
      <div class="field"><label>Vad ska synkas?</label>
        <select value={mode} onChange={(e) => setMode(e.target.value)}>
          <option value="both">Åt båda hållen – båda enheterna får alla konton</option>
          <option value="pull">Hämta konton till den här enheten</option>
          <option value="push">Skicka den här enhetens konton till den andra</option>
        </select></div>
      <div class="srow"><div class="lab">Synka även inställningar och teman<div class="help">Den andra enheten måste tillåta det.</div></div><Switch checked={inclSettings} onChange={setInclSettings} /></div>
      {err ? <div class="banner">⚠ {err}</div> : null}
      <div class="row" style={{ justifyContent: 'flex-end' }}>
        <button class="btn" onClick={onBack}>Tillbaka</button>
        <button class="btn primary" disabled={busy || code.replace(/[^0-9a-z]/gi, '').length < 23} onClick={() => go()}>{busy ? 'Ansluter…' : 'Anslut och synka'}</button>
      </div>
    </div>
  );
}

export function SyncDialog() {
  const [mode, setMode] = useState(null);
  return (
    <div class="overlay"><div class="dialog medium">
      <div class="dhead"><Icon name="sync" /><h2>Synka konton mellan enheter</h2><button class="iconbtn" onClick={closeDialog}><Icon name="close" size={16} /></button></div>
      <div class="dbody">
        {!mode ? (
          <div class="steps">
            <p style={{ marginTop: 0 }}>Kopiera dina konton (med lösenord) mellan Windows, Mac och Android – utan molntjänst. Den ena enheten blir en tillfällig server, den andra ansluter med en kod eller QR-kod. När du stänger servern synkas ingenting förrän nästa gång du väljer det.</p>
            <div class="card row" style={{ cursor: 'default' }} onClick={() => setMode('host')}>
              <Icon name="qr" size={34} /><div style={{ flex: 1 }}><b>Visa kod på den här enheten</b><div class="muted">Starta en tillfällig server. Den andra enheten skannar eller skriver in koden.</div></div><Icon name="chevronRight" />
            </div>
            <div class="card row" style={{ cursor: 'default' }} onClick={() => setMode('client')}>
              <Icon name="sync" size={34} /><div style={{ flex: 1 }}><b>Anslut till en annan enhet</b><div class="muted">Skanna QR-koden eller skriv in koden som visas på den andra enheten.</div></div><Icon name="chevronRight" />
            </div>
            <div class="muted" style={{ fontSize: '.88em' }}>Den här enheten: <b>{platform.deviceName}</b> · {getAccounts().length} konton</div>
          </div>
        ) : mode === 'host' ? <HostView onBack={() => setMode(null)} /> : <ClientView onBack={() => setMode(null)} />}
      </div>
    </div></div>
  );
}
