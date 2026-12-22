// IMAP4rev1-klient (RFC 3501) med de vanligaste tilläggen: STARTTLS, XOAUTH2, MOVE, UIDPLUS,
// SPECIAL-USE, LITERAL+, ID och Gmails X-GM-LABELS / X-GM-RAW.
import { Conn } from './conn.js';
import { enc, utf8, imapUtf7Decode, imapUtf7Encode, b64encode } from './bytes.js';

// ---------- Tolkning ----------
// parts = [sträng, bytes, sträng, bytes, ..., sträng]  (bytes = literaler)
export function parseTokens(parts) {
  const root = [];
  const stack = [root];
  for (let pi = 0; pi < parts.length; pi++) {
    const p = parts[pi];
    if (typeof p !== 'string') { stack[stack.length - 1].push(p); continue; }
    let i = 0;
    const n = p.length;
    while (i < n) {
      const c = p[i];
      if (c === ' ') { i++; continue; }
      if (c === '(') { const l = []; stack[stack.length - 1].push(l); stack.push(l); i++; continue; }
      if (c === ')') { if (stack.length > 1) stack.pop(); i++; continue; }
      if (c === '"') {
        let s = '';
        i++;
        while (i < n && p[i] !== '"') {
          if (p[i] === '\\' && i + 1 < n) i++;
          s += p[i++];
        }
        i++;
        stack[stack.length - 1].push({ q: s });
        continue;
      }
      // atom, eventuellt med [sektion] och <partiell>
      let s = '';
      let depth = 0;
      while (i < n) {
        const ch = p[i];
        if (depth === 0 && (ch === ' ' || ch === '(' || ch === ')')) break;
        if (ch === '[') depth++;
        else if (ch === ']') depth = Math.max(0, depth - 1);
        s += ch;
        i++;
      }
      stack[stack.length - 1].push(s.toUpperCase() === 'NIL' ? null : s);
    }
  }
  return root;
}

// Gör om token till vanlig sträng
export function tstr(t) {
  if (t == null) return null;
  if (typeof t === 'string') return t;
  if (t instanceof Uint8Array) return utf8(t);
  if (t.q != null) return t.q;
  return String(t);
}

function quote(s) {
  s = String(s);
  if (/[\r\n\x00]/.test(s) || /[^\x20-\x7e]/.test(s) || s.length > 1000) return enc.encode(s);
  return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}
export function mbox(path) { return quote(imapUtf7Encode(path)); }

function parseFetch(list) {
  const out = {};
  for (let i = 0; i + 1 < list.length; i += 2) {
    let k = String(tstr(list[i])).toUpperCase();
    const v = list[i + 1];
    k = k.replace(/<\d+>$/, '');
    if (k.startsWith('BODY[') || k.startsWith('BINARY[')) {
      out.body = out.body || {};
      out.body[k] = v instanceof Uint8Array ? v : v == null ? null : enc.encode(tstr(v));
      if (k === 'BODY[]' || k === 'BINARY[]') out.source = out.body[k];
      else if (k.startsWith('BODY[HEADER')) out.header = out.body[k];
      else if (k === 'BODY[TEXT]') out.text = out.body[k];
      continue;
    }
    switch (k) {
      case 'UID': out.uid = Number(v); break;
      case 'FLAGS': out.flags = (v || []).map(tstr); break;
      case 'RFC822.SIZE': out.size = Number(v); break;
      case 'INTERNALDATE': out.internalDate = tstr(v); break;
      case 'X-GM-LABELS': out.labels = (v || []).map((x) => imapUtf7Decode(tstr(x))); break;
      case 'X-GM-THRID': out.thrid = tstr(v); break;
      case 'X-GM-MSGID': out.gmid = tstr(v); break;
      case 'MODSEQ': out.modseq = Array.isArray(v) ? tstr(v[0]) : tstr(v); break;
      case 'BODYSTRUCTURE': out.bodystructure = v; break;
      default: out[k.toLowerCase()] = v;
    }
  }
  return out;
}

// Har ett BODYSTRUCTURE bifogade filer?
export function structureHasAttachment(bs) {
  if (!Array.isArray(bs)) return false;
  if (Array.isArray(bs[0])) {
    return bs.some((p) => Array.isArray(p) && structureHasAttachment(p));
  }
  const type = String(tstr(bs[0]) || '').toLowerCase();
  // Försök hitta disposition
  for (const x of bs) {
    if (Array.isArray(x) && typeof tstr(x[0]) === 'string' && /^(attachment)$/i.test(tstr(x[0]))) return true;
  }
  if (type && type !== 'text' && type !== 'multipart' && type !== 'message') {
    // inline-bilder i html räknas inte som bilagor om de saknar namn
    const params = bs[2];
    if (Array.isArray(params)) {
      for (let i = 0; i + 1 < params.length; i += 2) if (/^name$/i.test(tstr(params[i]))) return true;
    }
    return type === 'application';
  }
  return false;
}

export class ImapError extends Error {
  constructor(msg, status) { super(msg); this.status = status; }
}

// ---------- Klient ----------
export class ImapClient {
  constructor(opts) {
    // opts: {host, port, security: 'tls'|'starttls'|'none', user, pass, accessToken, log}
    this.opts = opts;
    this.tagN = 0;
    this.caps = new Set();
    this.queue = Promise.resolve();
    this.selected = null;
    this.selectedInfo = null;
    this.onUntagged = null; // (resp) => void för EXISTS/EXPUNGE m.m.
  }

  get connected() { return this.conn && !this.conn.closed; }

  async connect() {
    const o = this.opts;
    this.conn = new Conn();
    if (o.log) this.conn.log = o.log;
    await this.conn.open({ host: o.host, port: o.port, tls: o.security === 'tls' });
    const greet = await this._read();
    if (greet.kind === 'untagged' && greet.type === 'BYE') throw new ImapError('Servern avvisade anslutningen: ' + greet.text);
    this._capsFromText(greet.text || '');
    if (!this.caps.size) await this.capability();
    if (o.security === 'starttls') {
      if (!this.caps.has('STARTTLS')) throw new ImapError('Servern stöder inte STARTTLS');
      await this.cmd(['STARTTLS']);
      await this.conn.startTls();
      await this.capability();
    }
    await this.login();
    try {
      if (this.caps.has('ID')) await this.cmd(['ID ("name" "Noixerus E-post" "version" "0.11.0")']);
    } catch (e) {}
    return this;
  }

  _capsFromText(text) {
    const m = /\[CAPABILITY ([^\]]+)\]/i.exec(text);
    if (m) this.caps = new Set(m[1].toUpperCase().split(/\s+/));
  }

  async capability() {
    const r = await this.cmd(['CAPABILITY']);
    for (const u of r.untagged) if (u.type === 'CAPABILITY') this.caps = new Set(u.tokens.slice(1).map((t) => String(tstr(t)).toUpperCase()));
    return this.caps;
  }

  async login() {
    const o = this.opts;
    if (o.accessToken) {
      const s = b64encode(`user=${o.user}\x01auth=Bearer ${o.accessToken}\x01\x01`);
      const r = await this.cmd([`AUTHENTICATE XOAUTH2 ${s}`], { onContinue: () => this.conn.write('\r\n') });
      this._capsFromText(r.text);
    } else if (this.caps.has('AUTH=PLAIN') && /[^\x20-\x7e]/.test(o.pass || '')) {
      const s = b64encode(enc.encode(`\x00${o.user}\x00${o.pass}`));
      const r = await this.cmd([`AUTHENTICATE PLAIN ${s}`]);
      this._capsFromText(r.text);
    } else {
      const r = await this.cmd(['LOGIN ', quote(o.user), ' ', quote(o.pass || '')]);
      this._capsFromText(r.text);
    }
    if (!/\[CAPABILITY/i.test(this._lastText || '')) await this.capability();
  }

  async _read() {
    const parts = [];
    for (;;) {
      const line = await this.conn.readLine();
      const m = /\{(\d+)\+?\}$/.exec(line);
      if (m) {
        parts.push(line.slice(0, line.length - m[0].length));
        parts.push(await this.conn.readBytes(Number(m[1])));
        continue;
      }
      parts.push(line);
      break;
    }
    const first = parts[0];
    if (first.startsWith('+')) return { kind: 'cont', text: first.slice(1).trim() };
    if (first.startsWith('* ')) {
      parts[0] = first.slice(2);
      const tokens = parseTokens(parts);
      let type, num = null;
      if (/^\d+$/.test(tokens[0])) { num = Number(tokens[0]); type = String(tokens[1]).toUpperCase(); }
      else type = String(tstr(tokens[0])).toUpperCase();
      let text = '';
      if (/^(OK|NO|BAD|BYE|PREAUTH)$/.test(type)) text = parts[0].replace(/^\S+\s?/, '');
      return { kind: 'untagged', type, num, tokens, text };
    }
    const sp = first.indexOf(' ');
    const tag = first.slice(0, sp);
    const rest = first.slice(sp + 1);
    const sp2 = rest.indexOf(' ');
    const status = (sp2 < 0 ? rest : rest.slice(0, sp2)).toUpperCase();
    const text = sp2 < 0 ? '' : rest.slice(sp2 + 1);
    return { kind: 'tagged', tag, status, text };
  }

  // Kör ett kommando. parts: strängar och Uint8Array (literaler). Köas så att bara ett körs åt gången.
  cmd(parts, opt = {}) {
    const run = () => this._cmd(parts, opt);
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => {});
    return p;
  }

  async _cmd(parts, opt) {
    if (!this.connected) throw new ImapError('Inte ansluten');
    const tag = 'N' + ++this.tagN;
    const literalPlus = this.caps.has('LITERAL+');
    let buf = tag + ' ';
    const untagged = [];
    const handle = (r) => {
      if (r.kind !== 'untagged') return;
      untagged.push(r);
      if (this.onUntagged) { try { this.onUntagged(r); } catch (e) {} }
    };
    for (const p of parts) {
      if (typeof p === 'string') { buf += p; continue; }
      if (literalPlus) {
        this.conn.write(buf + `{${p.length}+}\r\n`);
        this.conn.write(p);
        buf = '';
      } else {
        this.conn.write(buf + `{${p.length}}\r\n`);
        buf = '';
        for (;;) {
          const r = await this._read();
          if (r.kind === 'cont') break;
          if (r.kind === 'tagged') throw new ImapError(r.text, r.status);
          handle(r);
        }
        this.conn.write(p);
      }
    }
    this.conn.write(buf + '\r\n');
    for (;;) {
      const r = await this._read();
      if (r.kind === 'cont') {
        if (opt.onContinue) opt.onContinue(r.text);
        continue;
      }
      if (r.kind === 'untagged') {
        handle(r);
        if (r.type === 'BYE' && !/^LOGOUT/i.test(String(parts[0]))) {
          this.conn.close();
          throw new ImapError('Servern stängde anslutningen: ' + r.text, 'BYE');
        }
        continue;
      }
      if (r.tag !== tag) continue;
      this._lastText = r.text;
      if (r.status !== 'OK') {
        const msg = r.text.replace(/^\[[^\]]*\]\s*/, '') || r.status;
        throw new ImapError(msg, r.status);
      }
      return { text: r.text, untagged };
    }
  }

  async list() {
    const r = await this.cmd(['LIST "" "*"']);
    const out = [];
    for (const u of r.untagged) {
      if (u.type !== 'LIST' && u.type !== 'XLIST') continue;
      const [, flags, delim, name] = u.tokens;
      const raw = tstr(name);
      const path = imapUtf7Decode(raw);
      const fl = (flags || []).map((f) => String(tstr(f)));
      out.push({ path, raw, delimiter: tstr(delim) || '/', flags: fl, noselect: fl.some((f) => /\\noselect|\\nonexistent/i.test(f)) });
    }
    return out;
  }

  async status(path) {
    const r = await this.cmd(['STATUS ', mbox(path), ' (MESSAGES UNSEEN UIDNEXT UIDVALIDITY)']);
    const st = {};
    for (const u of r.untagged) {
      if (u.type !== 'STATUS') continue;
      const l = u.tokens[2] || [];
      for (let i = 0; i + 1 < l.length; i += 2) st[String(l[i]).toLowerCase()] = Number(l[i + 1]);
    }
    return st;
  }

  // fresh = true tvingar fram ett nytt SELECT. Det behövs vid synk: annars får man det gamla svaret
  // tillbaka och ser aldrig att det kommit nya brev sedan mappen valdes.
  async select(path, readOnly = false, fresh = false) {
    if (!fresh && this.selected === path && !!this.selectedRO === !!readOnly) return this.selectedInfo;
    const r = await this.cmd([(readOnly ? 'EXAMINE ' : 'SELECT ') + '', mbox(path)]);
    const info = { exists: 0, uidValidity: 0, uidNext: 0, flags: [] };
    for (const u of r.untagged) {
      if (u.type === 'EXISTS') info.exists = u.num;
      else if (u.type === 'FLAGS') info.flags = (u.tokens[1] || []).map(tstr);
      else if (u.type === 'OK') {
        let m;
        if ((m = /\[UIDVALIDITY (\d+)\]/i.exec(u.text))) info.uidValidity = Number(m[1]);
        if ((m = /\[UIDNEXT (\d+)\]/i.exec(u.text))) info.uidNext = Number(m[1]);
      }
    }
    this.selected = path;
    this.selectedRO = readOnly;
    this.selectedInfo = info;
    return info;
  }

  async fetch(range, items, byUid = true) {
    const r = await this.cmd([(byUid ? 'UID FETCH ' : 'FETCH ') + range + ' (' + items + ')']);
    // Servern får när som helst skicka egna FETCH-rader om flaggor som ändrats från ett annat håll.
    // De har inget innehåll och får inte förväxlas med svaret på frågan (då blev breven "okänd").
    const wants = /BODY(\.PEEK)?\[\]/.test(items) ? 'source' : /BODY(\.PEEK)?\[HEADER/.test(items) ? 'header' : null;
    const out = [];
    for (const u of r.untagged) if (u.type === 'FETCH') {
      const f = parseFetch(u.tokens[2] || []);
      f.seq = u.num;
      if (wants && !f[wants]) { if (f.uid && f.flags && this.onFlags) this.onFlags(f); continue; }
      out.push(f);
    }
    return out;
  }

  // Väntar på att servern ska säga till om nya brev (IDLE). Ger true om något ändrats.
  idle(maxMs) {
    const run = async () => {
      if (!this.connected) throw new ImapError('Inte ansluten');
      const tag = 'N' + ++this.tagN;
      const old = this.conn.timeoutMs;
      this.conn.timeoutMs = maxMs + 20000;
      let changed = false, done = false, timer = null;
      const stop = () => { if (done) return; done = true; this.conn.timeoutMs = 15000; try { this.conn.write('DONE\r\n'); } catch (e) {} };
      try {
        this.conn.write(tag + ' IDLE\r\n');
        for (;;) {
          const r = await this._read();
          if (r.kind === 'cont') { if (!timer) timer = setTimeout(stop, maxMs); if (changed) stop(); continue; }
          if (r.kind === 'untagged') {
            if (r.type === 'BYE') { this.conn.close(); throw new ImapError('Servern stängde anslutningen', 'BYE'); }
            if (/^(EXISTS|EXPUNGE|FETCH|VANISHED)$/.test(r.type)) { changed = true; if (timer) stop(); }
            continue;
          }
          if (r.tag !== tag) continue;
          if (r.status !== 'OK') throw new ImapError(r.text, r.status);
          return changed;
        }
      } finally { clearTimeout(timer); if (this.conn) this.conn.timeoutMs = old; }
    };
    const p = this.queue.then(run, run);
    this.queue = p.catch(() => {});
    return p;
  }

  // criteria: array av strängar/bytes, t.ex. ['FROM ', quoteArg('kalle')]
  async search(criteria) {
    const hasLiteral = criteria.some((c) => c instanceof Uint8Array);
    const r = await this.cmd(['UID SEARCH ' + (hasLiteral ? 'CHARSET UTF-8 ' : ''), ...criteria]);
    const uids = [];
    for (const u of r.untagged) if (u.type === 'SEARCH') for (const t of u.tokens.slice(1)) if (/^\d+$/.test(t)) uids.push(Number(t));
    return uids;
  }

  async store(uids, op, flags, byUid = true) {
    if (!uids.length) return;
    await this.cmd([(byUid ? 'UID STORE ' : 'STORE ') + seqSet(uids) + ' ' + op + '.SILENT (' + flags.join(' ') + ')']);
  }

  async storeLabels(uids, op, labels) {
    if (!uids.length) return;
    await this.cmd(['UID STORE ' + seqSet(uids) + ' ' + op + 'X-GM-LABELS.SILENT (', ...joinQuoted(labels.map((l) => imapUtf7Encode(l))), ')']);
  }

  async copy(uids, dest) {
    if (!uids.length) return;
    const r = await this.cmd(['UID COPY ' + seqSet(uids) + ' ', mbox(dest)]);
    return copyUid([r.text]);
  }

  async move(uids, dest) {
    if (!uids.length) return;
    let map = null; // breven får nya nummer i målmappen (COPYUID) – behövs för Ångra
    if (this.caps.has('MOVE')) {
      const r = await this.cmd(['UID MOVE ' + seqSet(uids) + ' ', mbox(dest)]);
      map = copyUid([r.text, ...r.untagged.map((u) => u.text || '')]);
    } else {
      map = await this.copy(uids, dest);
      await this.store(uids, '+FLAGS', ['\\Deleted']);
      await this.expunge(uids);
    }
    return map;
  }

  async expunge(uids) {
    if (uids && this.caps.has('UIDPLUS')) await this.cmd(['UID EXPUNGE ' + seqSet(uids)]);
    else await this.cmd(['EXPUNGE']);
  }

  async append(path, bytes, flags = [], date) {
    const r = await this.cmd(['APPEND ', mbox(path), flags.length ? ' (' + flags.join(' ') + ') ' : ' ', bytes]);
    const m = /\[APPENDUID (\d+) (\d+)\]/i.exec(r.text);
    if (this.selected === path) this.selected = null; // tvinga ny SELECT
    return m ? { uidValidity: Number(m[1]), uid: Number(m[2]) } : null;
  }

  async create(path) { await this.cmd(['CREATE ', mbox(path)]); try { await this.cmd(['SUBSCRIBE ', mbox(path)]); } catch (e) {} }
  async deleteMailbox(path) { if (this.selected === path) { await this.cmd(['CLOSE']).catch(() => {}); this.selected = null; } await this.cmd(['DELETE ', mbox(path)]); }
  async rename(from, to) { await this.cmd(['RENAME ', mbox(from), ' ', mbox(to)]); if (this.selected === from) this.selected = null; }
  async noop() { return this.cmd(['NOOP']); }

  async logout() {
    try { if (this.connected) await Promise.race([this.cmd(['LOGOUT']), new Promise((r) => setTimeout(r, 2000))]); } catch (e) {}
    try { this.conn.close(); } catch (e) {}
  }
}

// [COPYUID validity källa mål] -> målnumren som lista
function copyUid(texts) {
  for (const t of texts) {
    const m = /\[COPYUID \d+ \S+ ([\d,:]+)\]/i.exec(t || '');
    if (!m) continue;
    const out = [];
    for (const part of m[1].split(',')) { const [a, b] = part.split(':').map(Number); for (let i = a; i <= (b || a); i++) out.push(i); }
    return out;
  }
  return null;
}

function joinQuoted(arr) {
  const out = [];
  arr.forEach((s, i) => { if (i) out.push(' '); out.push(quote(s)); });
  return out;
}

export function seqSet(uids) {
  const a = [...new Set(uids.map(Number))].sort((x, y) => x - y);
  const out = [];
  let s = a[0], p = a[0];
  for (let i = 1; i <= a.length; i++) {
    const v = a[i];
    if (v === p + 1) { p = v; continue; }
    out.push(s === p ? String(s) : s + ':' + p);
    s = p = v;
  }
  return out.join(',');
}

// Hjälp för sökargument
export function searchArg(s) { return quote(s); }
