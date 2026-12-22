import { getSettings } from './settings.js';

const MON = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const DAYS = ['sön', 'mån', 'tis', 'ons', 'tors', 'fre', 'lör'];
const p2 = (n) => String(n).padStart(2, '0');

export function fmtDate(ts, mode) {
  if (!ts) return '';
  const d = new Date(ts);
  const now = new Date();
  mode = mode || getSettings().dateFormat;
  const hm = `${p2(d.getHours())}:${p2(d.getMinutes())}`;
  const sameDay = d.toDateString() === now.toDateString();
  switch (mode) {
    case 'iso': return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())} ${hm}`;
    case 'long': return `${DAYS[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()} ${hm}`;
    case 'short': return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    case 'relative': {
      const s = (now - d) / 1000;
      if (s < 60) return 'nyss';
      if (s < 3600) return Math.floor(s / 60) + ' min sedan';
      if (s < 86400 && sameDay) return Math.floor(s / 3600) + ' tim sedan';
      if (s < 7 * 86400) return Math.max(1, Math.round(s / 86400)) + ' d sedan';
      return `${d.getDate()} ${MON[d.getMonth()]}${d.getFullYear() !== now.getFullYear() ? ' ' + d.getFullYear() : ''}`;
    }
    default: {
      if (sameDay) return hm;
      const y = new Date(now); y.setDate(now.getDate() - 1);
      if (d.toDateString() === y.toDateString()) return 'igår';
      if (now - d < 6 * 864e5) return DAYS[d.getDay()] + ' ' + hm;
      if (d.getFullYear() === now.getFullYear()) return `${d.getDate()} ${MON[d.getMonth()]}`;
      return `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
    }
  }
}

export function fmtFull(ts) {
  const d = new Date(ts);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()} kl. ${p2(d.getHours())}:${p2(d.getMinutes())}`;
}

export function fmtSize(n) {
  if (!n && n !== 0) return '';
  if (n < 1024) return n + ' B';
  if (n < 1048576) return Math.round(n / 1024) + ' kB';
  return (n / 1048576).toFixed(1).replace('.', ',') + ' MB';
}

export function initials(name, addr) {
  const s = (name || addr || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim();
  const parts = s.split(/\s+/).filter(Boolean);
  if (!parts.length) return '?';
  return ((parts[0][0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase();
}

export function colorFor(s) {
  let h = 0;
  for (const c of String(s || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `hsl(${h % 360} 55% 48%)`;
}

export function esc(s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function debounce(fn, ms) {
  let t;
  return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); };
}

export function addrStr(a) { return a ? (a.name ? `${a.name} <${a.address}>` : a.address) : ''; }
export function addrShort(a) { return a ? a.name || a.address : ''; }

export const isMac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);
export const modKey = (e) => (isMac ? e.metaKey : e.ctrlKey);
export const MOD = isMac ? '⌘' : 'Ctrl+';

export function normSubject(s) {
  return String(s || '').replace(/^(\s*(re|sv|vb|fw|fwd|vs|aw|wg|tr|antw)(\[\d+\])?\s*:\s*)+/i, '').trim().toLowerCase();
}

// Grupperar meddelanden i konversationer
export function threadify(msgs) {
  const parent = new Map();
  const find = (x) => { while (parent.get(x) !== x) { parent.set(x, parent.get(parent.get(x))); x = parent.get(x); } return x; };
  const union = (a, b) => { if (!parent.has(a)) parent.set(a, a); if (!parent.has(b)) parent.set(b, b); const ra = find(a), rb = find(b); if (ra !== rb) parent.set(ra, rb); };
  for (const m of msgs) {
    const id = m.thrid ? 'g:' + m.accountId + m.thrid : m.msgId ? 'm:' + m.msgId : 'k:' + m.key;
    if (!parent.has(id)) parent.set(id, id);
    m._tid = id;
    if (!m.thrid) {
      const refs = String(m.references || '').match(/<[^>]+>/g) || [];
      if (m.inReplyTo) refs.push(m.inReplyTo);
      for (const r of refs) union(id, 'm:' + r);
    }
  }
  const groups = new Map();
  for (const m of msgs) {
    const r = find(m._tid);
    if (!groups.has(r)) groups.set(r, []);
    groups.get(r).push(m);
  }
  return [...groups.values()];
}

// Rubrik för datumgruppen ett brev hör till i listan
export function dayGroup(ts, now = new Date()) {
  const d = new Date(ts);
  const day0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  if (ts >= day0) return 'Idag';
  if (ts >= day0 - 864e5) return 'Igår';
  const monday = day0 - ((now.getDay() + 6) % 7) * 864e5;
  if (ts >= monday) return 'Tidigare i veckan';
  if (ts >= monday - 7 * 864e5) return 'Förra veckan';
  if (d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth()) return 'Tidigare i månaden';
  const L = ['Januari', 'Februari', 'Mars', 'April', 'Maj', 'Juni', 'Juli', 'Augusti', 'September', 'Oktober', 'November', 'December'];
  return L[d.getMonth()] + (d.getFullYear() === now.getFullYear() ? '' : ' ' + d.getFullYear());
}
