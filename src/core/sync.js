// Kontosynk mellan enheter utan molntjänst.
// Den ena enheten startar en tillfällig server på det lokala nätverket och visar en kod/QR-kod.
// Koden innehåller IP-adress, port och en hemlig nyckel. Allt som skickas krypteras med AES-GCM.
import { platform } from './platform.js';
import { b32encode, b32decode, randomBytes, b64encode, b64decode, enc, utf8 } from './bytes.js';

const SALT = enc.encode('noixerus-epost-synk-v1');

async function deriveKey(secret) {
  const base = await crypto.subtle.importKey('raw', secret, 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', salt: SALT, iterations: 120000, hash: 'SHA-256' }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

async function seal(key, obj) {
  const iv = randomBytes(12);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(obj))));
  return JSON.stringify({ iv: b64encode(iv), ct: b64encode(ct) }) + '\n';
}
async function open(key, line) {
  const f = JSON.parse(line);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64decode(f.iv) }, key, b64decode(f.ct));
  return JSON.parse(utf8(new Uint8Array(pt)));
}

function lineReader(raw, onLine) {
  let buf = '';
  raw.onData((b) => {
    buf += utf8(b);
    let i;
    while ((i = buf.indexOf('\n')) >= 0) { const l = buf.slice(0, i); buf = buf.slice(i + 1); if (l.trim()) onLine(l); }
  });
}

export function formatCode(c) { return c.replace(/(.{4})(?=.)/g, '$1-'); }

export function encodeCode(ip, port, secret) {
  const b = new Uint8Array(14);
  ip.split('.').forEach((x, i) => (b[i] = Number(x)));
  b[4] = port >> 8; b[5] = port & 255;
  b.set(secret, 6);
  return b32encode(b);
}
export function decodeCode(code) {
  const s = String(code).trim().replace(/^NOIXSYNC:/i, '');
  const b = b32decode(s);
  if (b.length < 14) throw new Error('Koden är för kort – kontrollera att du skrivit av alla tecken.');
  return { ip: [...b.slice(0, 4)].join('.'), port: (b[4] << 8) | b[5], secret: b.slice(6, 14) };
}

// handlers: getBundle(opts) -> {accounts, settings}, applyBundle(bundle, opts) -> {added, updated}, onEvent(type, data)
export async function startSyncHost(handlers, preferredIp) {
  const secret = randomBytes(8);
  const key = await deriveKey(secret);
  let server;
  for (const port of [47811, 47812, 47813, 0]) {
    try { server = await platform.net.listen({ host: '0.0.0.0', port }); break; } catch (e) {}
  }
  if (!server) throw new Error('Kunde inte starta den tillfälliga servern.');
  const ips = (await platform.net.localAddresses()).filter((x) => /^\d+\.\d+\.\d+\.\d+$/.test(x));
  if (!ips.length) { server.close(); throw new Error('Enheten verkar inte vara ansluten till något nätverk.'); }
  const ip = preferredIp && ips.includes(preferredIp) ? preferredIp : ips.find((x) => /^(192\.168|10\.|172\.(1[6-9]|2\d|3[01]))/.test(x)) || ips[0];
  let failures = 0;
  let stopped = false;
  const stop = () => { if (!stopped) { stopped = true; server.close(); handlers.onEvent && handlers.onEvent('stopped'); } };
  const timer = setTimeout(stop, 15 * 60000);
  server.onConnection((raw, remote) => {
    handlers.onEvent && handlers.onEvent('connect', remote);
    lineReader(raw, async (line) => {
      let msg;
      try { msg = await open(key, line); }
      catch (e) {
        failures++;
        handlers.onEvent && handlers.onEvent('badkey', remote);
        raw.close();
        if (failures >= 5) stop();
        return;
      }
      try {
        if (msg.type === 'hello') {
          let result = null;
          if ((msg.mode === 'push' || msg.mode === 'both') && msg.bundle) result = await handlers.applyBundle(msg.bundle, msg);
          const reply = { type: 'bundle', device: platform.deviceName, result };
          if (msg.mode === 'pull' || msg.mode === 'both') reply.bundle = await handlers.getBundle(msg);
          raw.write(enc.encode(await seal(key, reply)));
          handlers.onEvent && handlers.onEvent('received', { device: msg.device, result });
        } else if (msg.type === 'bye') {
          handlers.onEvent && handlers.onEvent('done', { device: msg.device, result: msg.result });
          setTimeout(() => raw.close(), 100);
        }
      } catch (e) {
        handlers.onEvent && handlers.onEvent('error', e.message);
      }
    });
    raw.onClose(() => {});
  });
  const code = encodeCode(ip, server.port, secret);
  return { code, pretty: formatCode(code), qr: 'NOIXSYNC:' + code, ip, ips, port: server.port, stop: () => { clearTimeout(timer); stop(); } };
}

// Ansluter till en annan enhets tillfälliga server. mode: 'both' | 'pull' | 'push'
export async function connectSync(code, handlers, opts = {}) {
  const { ip, port, secret } = decodeCode(code);
  const key = await deriveKey(secret);
  const raw = await platform.net.connect({ host: ip, port, tls: false });
  const mode = opts.mode || 'both';
  return new Promise(async (resolve, reject) => {
    const t = setTimeout(() => { raw.close(); reject(new Error('Den andra enheten svarade inte. Är båda på samma nätverk?')); }, 30000);
    raw.onClose((e) => { clearTimeout(t); reject(new Error('Anslutningen bröts. Kontrollera koden och att servern fortfarande är igång.')); });
    lineReader(raw, async (line) => {
      try {
        const msg = await open(key, line);
        if (msg.type !== 'bundle') return;
        let result = null;
        if (msg.bundle) result = await handlers.applyBundle(msg.bundle, opts);
        raw.write(enc.encode(await seal(key, { type: 'bye', device: platform.deviceName, result })));
        clearTimeout(t);
        setTimeout(() => raw.close(), 300);
        resolve({ sent: msg.result, received: result, device: msg.device });
      } catch (e) { clearTimeout(t); raw.close(); reject(new Error('Fel kod eller trasig överföring.')); }
    });
    const hello = { type: 'hello', device: platform.deviceName, mode, includeSettings: !!opts.includeSettings };
    if (mode === 'push' || mode === 'both') hello.bundle = await handlers.getBundle(opts);
    raw.write(enc.encode(await seal(key, hello)));
  });
}
