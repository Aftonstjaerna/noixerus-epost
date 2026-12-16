// Automatisk uppdatering för Windows (installerar tyst) och Mac (öppnar nedladdningen).
const { app, net, shell } = require('electron');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');

const BASE = 'https://github.com/Aftonstjaerna/noixerus-epost/releases/download/senaste/';

function platformKey() {
  if (process.platform === 'win32') return 'windows';
  if (process.platform === 'linux') return 'linux';
  return 'mac';
}

function isNewer(remote, local) {
  const a = String(remote || '').split('.').map((n) => parseInt(n, 10) || 0);
  const b = String(local || '').split('.').map((n) => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] || 0, y = b[i] || 0;
    if (x !== y) return x > y;
  }
  return false;
}

// Hämtar versionsfilen och returnerar uppgifterna om den är nyare, annars null.
async function check() {
  const r = await net.fetch(BASE + 'update-' + platformKey() + '.json', { cache: 'no-store' });
  if (!r.ok) return null;
  const m = await r.json();
  if (!m.version || !isNewer(m.version, app.getVersion())) return null;
  return { version: m.version, url: m.url, sha256: m.sha256, platform: platformKey() };
}

// Laddar ner filen och kontrollerar SHA-256 innan den sparas.
async function download(url, sha256, dest) {
  const r = await net.fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error('Nedladdningen misslyckades (' + r.status + ')');
  const buf = Buffer.from(await r.arrayBuffer());
  const hash = crypto.createHash('sha256').update(buf).digest('hex');
  if (sha256 && hash !== sha256) throw new Error('Filen är inte den som publicerades (kontrollsumman stämmer inte)');
  fs.writeFileSync(dest, buf);
  return dest;
}

// Windows: laddar ner installeraren, kör den tyst och avslutar appen. Mac: öppnar nedladdningen.
async function install(info) {
  if (!info || !info.url) throw new Error('Ingen uppdatering att installera');
  if (process.platform === 'win32') {
    const dest = path.join(app.getPath('temp'), 'Noixerus-E-post-uppdatering.exe');
    await download(info.url, info.sha256, dest);
    spawn(dest, ['/S'], { detached: true, stdio: 'ignore' }).unref();
    setTimeout(() => app.quit(), 300);
    return 'installerar';
  }
  if (process.platform === 'linux' && process.env.APPIMAGE) {
    // AppImage: ersätt filen som kör programmet och starta om. Den gamla filen ligger kvar tills bytet är klart.
    const target = process.env.APPIMAGE;
    const tmp = target + '.uppdatering';
    await download(info.url, info.sha256, tmp);
    fs.chmodSync(tmp, 0o755);
    fs.renameSync(tmp, target);
    setTimeout(() => { app.relaunch(); app.exit(0); }, 300);
    return 'installerar';
  }
  shell.openExternal(info.url);
  return 'nedladdning';
}

module.exports = { check, install };
