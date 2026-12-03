// Små hjälpfunktioner för bytes/strängar som fungerar både i Node, Electron och Android-WebView.
export const enc = new TextEncoder();
export const dec = new TextDecoder('utf-8');
const latin1 = new TextDecoder('latin1');

export function toBytes(s) {
  return typeof s === 'string' ? enc.encode(s) : s;
}
export function utf8(b) { return dec.decode(b); }
export function latin(b) { return latin1.decode(b); }

export function concat(chunks, total) {
  if (chunks.length === 1) return chunks[0];
  if (total == null) total = chunks.reduce((n, c) => n + c.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const c of chunks) { out.set(c, o); o += c.length; }
  return out;
}

export function b64encode(bytes) {
  bytes = toBytes(bytes);
  let s = '';
  const CH = 0x8000;
  for (let i = 0; i < bytes.length; i += CH) s += String.fromCharCode.apply(null, bytes.subarray(i, i + CH));
  return btoa(s);
}
export function b64decode(str) {
  const s = atob(str.replace(/[^A-Za-z0-9+/=]/g, ''));
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

export function randomBytes(n) {
  const a = new Uint8Array(n);
  crypto.getRandomValues(a);
  return a;
}
export function randomId(n = 12) {
  return Array.from(randomBytes(n), (b) => b.toString(16).padStart(2, '0')).join('');
}

// Crockford base32 – lätt att skriva av för hand (inga I, L, O, U)
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function b32encode(bytes) {
  let bits = 0, val = 0, out = '';
  for (const b of bytes) {
    val = (val << 8) | b; bits += 8;
    while (bits >= 5) { out += B32[(val >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(val << (5 - bits)) & 31];
  return out;
}
export function b32decode(str) {
  const s = str.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  let bits = 0, val = 0;
  const out = [];
  for (const ch of s) {
    const v = B32.indexOf(ch);
    if (v < 0) throw new Error('Ogiltigt tecken i koden: ' + ch);
    val = (val << 5) | v; bits += 5;
    if (bits >= 8) { out.push((val >>> (bits - 8)) & 255); bits -= 8; }
  }
  return new Uint8Array(out);
}

// IMAP:s modifierade UTF-7 (RFC 3501 5.1.3) för mappnamn som "Skräppost"
export function imapUtf7Decode(s) {
  return s.replace(/&([^-]*)-/g, (m, inner) => {
    if (inner === '') return '&';
    const b = atob(inner.replace(/,/g, '/') + '==='.slice((inner.length + 3) % 4));
    let out = '';
    for (let i = 0; i + 1 < b.length; i += 2) out += String.fromCharCode((b.charCodeAt(i) << 8) | b.charCodeAt(i + 1));
    return out;
  });
}
export function imapUtf7Encode(s) {
  let out = '', buf = '';
  const flush = () => {
    if (!buf) return;
    let bin = '';
    for (let i = 0; i < buf.length; i++) {
      const c = buf.charCodeAt(i);
      bin += String.fromCharCode(c >> 8, c & 255);
    }
    out += '&' + btoa(bin).replace(/=+$/, '').replace(/\//g, ',') + '-';
    buf = '';
  };
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c >= 0x20 && c <= 0x7e) {
      flush();
      out += c === 0x26 ? '&-' : s[i];
    } else buf += s[i];
  }
  flush();
  return out;
}

export function sleep(ms) { return new Promise((r) => setTimeout(r, ms)); }
