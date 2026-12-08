// Uppdateringsrutan: visas när en nyare version finns på GitHub.
import { useEffect, useState } from 'preact/hooks';
import { platform } from '../core/platform.js';
import { isNewer } from '../core/update.js';
import { VERSION } from './version.js';

let info = null, busy = false, msg = '', dismissed = false;
const subs = new Set();
const emit = () => subs.forEach((f) => f());

// Körs en gång vid start. Om det finns en nyare version visas rutan.
export async function checkForUpdates() {
  if (!platform.update) return;
  try {
    const r = await platform.update.check();
    if (r && r.version && isNewer(r.version, VERSION)) { info = r; emit(); }
  } catch (e) { /* ingen uppdatering just nu */ }
}

async function installUpdate() {
  if (busy || !info) return;
  busy = true; msg = info.platform === 'mac' ? '' : 'laddar ner …'; emit();
  try {
    const r = await platform.update.install(info);
    msg = r === 'nedladdning'
      ? 'nedladdningen öppnades i webbläsaren. Ersätt appen när den är klar.'
      : 'installerar, programmet startar om …';
  } catch (e) {
    msg = e && e.message ? e.message : 'uppdateringen misslyckades';
  }
  busy = false; emit();
}

export function UpdateBar() {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set((n) => n + 1); subs.add(f); return () => subs.delete(f); }, []);
  if (!info || dismissed) return null;
  const mac = info.platform === 'mac';
  return (
    <div class="upd-bar" role="status">
      <span>Version {info.version} finns{msg ? ' – ' + msg : ''}</span>
      <button class="upd-go" disabled={busy} onClick={installUpdate}>{mac ? 'Ladda ner' : 'Uppdatera nu'}</button>
      <button class="upd-x" aria-label="Stäng" onClick={() => { dismissed = true; emit(); }}>✕</button>
    </div>
  );
}
