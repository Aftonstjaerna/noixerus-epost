// Skapar och tolkar MIME-meddelanden.
import PostalMime from 'postal-mime';
import { addressParser, decodeWords } from 'postal-mime';
import { enc, b64encode, randomId } from './bytes.js';

export { addressParser, decodeWords };

const isAscii = (s) => /^[\x00-\x7f]*$/.test(s);

export function encodeWord(s) {
  if (isAscii(s)) return s;
  // dela upp så att varje kodat ord håller sig under 75 tecken, utan att klyva tecken
  const words = [];
  let cur = '';
  for (const ch of s) {
    const next = cur + ch;
    if (b64encode(enc.encode(next)).length > 45) { words.push(cur); cur = ch; } else cur = next;
  }
  if (cur) words.push(cur);
  return words.map((w) => '=?UTF-8?B?' + b64encode(enc.encode(w)) + '?=').join('\r\n ');
}

export function formatAddress(a) {
  if (!a) return '';
  if (typeof a === 'string') return a;
  if (!a.name) return a.address;
  let name = a.name;
  if (isAscii(name)) {
    if (/[()<>\[\]:;@\\,."]/.test(name)) name = '"' + name.replace(/["\\]/g, '\\$&') + '"';
  } else name = encodeWord(name);
  return `${name} <${a.address}>`;
}

export function formatAddressList(list) { return (list || []).map(formatAddress).join(', '); }

// Tolka "Kalle <k@x.se>, pelle@y.se" till [{name,address}]
export function parseAddresses(str) {
  if (!str || !str.trim()) return [];
  const out = [];
  const walk = (arr) => {
    for (const a of arr) {
      if (a.group) walk(a.group);
      else if (a.address) out.push({ name: decodeWords(a.name || ''), address: a.address.trim() });
    }
  };
  walk(addressParser(str));
  return out;
}

function foldHeader(name, value) {
  const line = `${name}: ${value}`;
  if (line.length <= 78 || /\r\n /.test(value)) return line;
  // vik vid mellanslag
  const out = [];
  let cur = '';
  for (const word of line.split(' ')) {
    if (cur && (cur + ' ' + word).length > 76) { out.push(cur); cur = ' ' + word; }
    else cur = cur ? cur + ' ' + word : word;
  }
  out.push(cur);
  return out.join('\r\n');
}

export function qpEncode(str) {
  const bytes = enc.encode(str.replace(/\r?\n/g, '\n'));
  let out = '';
  let line = '';
  const push = (tok) => {
    if (line.length + tok.length > 75) { out += line + '=\r\n'; line = ''; }
    line += tok;
  };
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if (b === 10) {
      // mellanslag/tab före radslut måste kodas
      if (/[ \t]$/.test(line)) line = line.slice(0, -1) + (line.endsWith(' ') ? '=20' : '=09');
      out += line + '\r\n';
      line = '';
      continue;
    }
    if ((b >= 33 && b <= 126 && b !== 61) || b === 32 || b === 9) {
      // punkt först på raden kodas för säkerhets skull
      if (b === 46 && line.length === 0) push('=2E');
      else push(String.fromCharCode(b));
    } else push('=' + b.toString(16).toUpperCase().padStart(2, '0'));
  }
  if (/[ \t]$/.test(line)) line = line.slice(0, -1) + (line.endsWith(' ') ? '=20' : '=09');
  return out + line;
}

function b64lines(bytes) {
  return b64encode(bytes).replace(/.{76}/g, '$&\r\n');
}

function paramFilename(name) {
  if (isAscii(name)) return `filename="${name.replace(/"/g, '')}"`;
  return `filename*=UTF-8''${encodeURIComponent(name).replace(/['()*]/g, (c) => '%' + c.charCodeAt(0).toString(16).toUpperCase())}`;
}

export function makeMessageId(domain) {
  return `<${randomId(10)}.${Date.now().toString(36)}@${domain || 'noixerus.local'}>`;
}

export function rfc2822Date(d = new Date()) {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const mons = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const p = (n) => String(n).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const ao = Math.abs(off);
  return `${days[d.getDay()]}, ${d.getDate()} ${mons[d.getMonth()]} ${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())} ${sign}${p(Math.floor(ao / 60))}${p(ao % 60)}`;
}

// Bygger ett komplett meddelande. Returnerar {raw: Uint8Array, messageId}
export function buildMessage(m) {
  const domain = (m.from && m.from.address && m.from.address.split('@')[1]) || 'noixerus.local';
  const messageId = m.messageId || makeMessageId(domain);
  const h = [];
  h.push(foldHeader('From', formatAddress(m.from)));
  if (m.to && m.to.length) h.push(foldHeader('To', formatAddressList(m.to)));
  if (m.cc && m.cc.length) h.push(foldHeader('Cc', formatAddressList(m.cc)));
  if (m.includeBcc && m.bcc && m.bcc.length) h.push(foldHeader('Bcc', formatAddressList(m.bcc)));
  if (m.replyTo) h.push(foldHeader('Reply-To', formatAddress(m.replyTo)));
  h.push(foldHeader('Subject', encodeWord(m.subject || '')));
  h.push('Date: ' + rfc2822Date(m.date || new Date()));
  h.push('Message-ID: ' + messageId);
  if (m.inReplyTo) h.push('In-Reply-To: ' + m.inReplyTo);
  if (m.references) h.push(foldHeader('References', m.references));
  if (m.priority === 'high') { h.push('X-Priority: 1 (Highest)'); h.push('Importance: High'); }
  if (m.readReceipt && m.from) h.push('Disposition-Notification-To: ' + formatAddress(m.from));
  h.push('MIME-Version: 1.0');
  h.push('User-Agent: Noixerus E-post 0.10.51');

  const textPart = () => [
    'Content-Type: text/plain; charset=utf-8; format=flowed'.replace('; format=flowed', ''),
    'Content-Transfer-Encoding: quoted-printable',
    '',
    qpEncode(m.text || ''),
  ].join('\r\n');
  const htmlPart = () => [
    'Content-Type: text/html; charset=utf-8',
    'Content-Transfer-Encoding: quoted-printable',
    '',
    qpEncode(m.html),
  ].join('\r\n');

  let body;
  const inline = (m.attachments || []).filter((a) => a.cid);
  const attach = (m.attachments || []).filter((a) => !a.cid);

  if (m.html) {
    const b = 'alt_' + randomId(8);
    body = { type: `multipart/alternative; boundary="${b}"`, content: `--${b}\r\n${textPart()}\r\n--${b}\r\n${htmlPart()}\r\n--${b}--` };
    if (inline.length) {
      const r = 'rel_' + randomId(8);
      let c = `--${r}\r\nContent-Type: ${body.type}\r\n\r\n${body.content}\r\n`;
      for (const a of inline) c += `--${r}\r\n${attPart(a, true)}\r\n`;
      body = { type: `multipart/related; boundary="${r}"`, content: c + `--${r}--` };
    }
  } else {
    const t = textPart().split('\r\n');
    body = { type: t[0].replace('Content-Type: ', ''), cte: 'quoted-printable', content: t.slice(3).join('\r\n') };
  }
  if (attach.length) {
    const mx = 'mix_' + randomId(8);
    let c = `--${mx}\r\nContent-Type: ${body.type}\r\n${body.cte ? 'Content-Transfer-Encoding: ' + body.cte + '\r\n' : ''}\r\n${body.content}\r\n`;
    for (const a of attach) c += `--${mx}\r\n${attPart(a, false)}\r\n`;
    body = { type: `multipart/mixed; boundary="${mx}"`, content: c + `--${mx}--` };
  }
  h.push('Content-Type: ' + body.type);
  if (body.cte) h.push('Content-Transfer-Encoding: ' + body.cte);
  const raw = h.join('\r\n') + '\r\n\r\n' + body.content + '\r\n';
  return { raw: enc.encode(raw), messageId };
}

function attPart(a, inline) {
  const name = a.filename || 'bilaga';
  const type = a.contentType || 'application/octet-stream';
  const nameParam = isAscii(name) ? `name="${name.replace(/"/g, '')}"` : `name="${encodeWord(name).replace(/\r\n /g, ' ')}"`;
  const lines = [
    `Content-Type: ${type}; ${nameParam}`,
    'Content-Transfer-Encoding: base64',
    `Content-Disposition: ${inline ? 'inline' : 'attachment'}; ${paramFilename(name)}`,
  ];
  if (a.cid) lines.push(`Content-ID: <${a.cid}>`);
  return lines.join('\r\n') + '\r\n\r\n' + b64lines(a.content);
}

// ---------- Tolkning ----------
export async function parseMessage(raw) {
  const email = await PostalMime.parse(raw, { attachmentEncoding: 'arraybuffer' });
  return email;
}

// Gör om html till ren text (för sökning och förhandsrader)
export function htmlToText(html) {
  return String(html || '')
    .replace(/<(style|script|head)[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|h\d|li)>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#(\d+);/g, (m, n) => String.fromCharCode(Number(n)))
    .replace(/[ \t\u00a0]+/g, ' ')
    .replace(/\n\s*\n+/g, '\n\n')
    .trim();
}

export function makeSnippet(text, n = 200) {
  return String(text || '')
    .split('\n')
    .filter((l) => !/^\s*>/.test(l))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n);
}

export function textToHtml(text) {
  const esc = String(text || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  return esc
    .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1">$1</a>')
    .replace(/\n/g, '<br>');
}
