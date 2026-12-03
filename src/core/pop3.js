// POP3-klient (RFC 1939) med STLS, USER/PASS, AUTH PLAIN och XOAUTH2.
import { Conn } from './conn.js';
import { b64encode, enc, concat } from './bytes.js';

export class Pop3Client {
  constructor(opts) { this.opts = opts; }

  async _line() {
    const l = await this.conn.readLine();
    if (l.startsWith('+OK')) return l.slice(3).trim();
    if (l.startsWith('+')) return l; // fortsättning vid AUTH
    throw new Error('POP3-fel: ' + l.replace(/^-ERR\s*/, ''));
  }
  async _cmd(c) { this.conn.write(c + '\r\n'); return this._line(); }

  async _multi() {
    const lines = [];
    for (;;) {
      const b = await this.conn.readLineBytes();
      if (b.length === 1 && b[0] === 46) break; // "."
      lines.push(b[0] === 46 ? b.subarray(1) : b);
    }
    return lines;
  }

  async connect() {
    const o = this.opts;
    this.conn = new Conn();
    if (o.log) this.conn.log = o.log;
    this.conn.timeoutMs = 120000;
    await this.conn.open({ host: o.host, port: o.port, tls: o.security === 'tls' });
    await this._line();
    if (o.security === 'starttls') {
      await this._cmd('STLS');
      await this.conn.startTls();
    }
    if (o.accessToken) {
      const s = b64encode(`user=${o.user}\x01auth=Bearer ${o.accessToken}\x01\x01`);
      await this._cmd('AUTH XOAUTH2 ' + s);
    } else {
      try {
        await this._cmd('USER ' + o.user);
        await this._cmd('PASS ' + o.pass);
      } catch (e) {
        throw new Error('Inloggningen misslyckades: ' + e.message.replace(/^POP3-fel: /, ''));
      }
    }
    return this;
  }

  async stat() {
    const r = await this._cmd('STAT');
    const [n, size] = r.split(/\s+/).map(Number);
    return { count: n, size };
  }

  // [{num, uid}]
  async uidl() {
    await this._cmd('UIDL');
    const dec = new TextDecoder();
    return (await this._multi()).map((b) => {
      const [num, uid] = dec.decode(b).trim().split(/\s+/);
      return { num: Number(num), uid };
    });
  }

  async list() {
    await this._cmd('LIST');
    const dec = new TextDecoder();
    const out = {};
    for (const b of await this._multi()) {
      const [num, size] = dec.decode(b).trim().split(/\s+/).map(Number);
      out[num] = size;
    }
    return out;
  }

  async retr(num) {
    await this._cmd('RETR ' + num);
    const lines = await this._multi();
    const parts = [];
    for (const l of lines) { parts.push(l); parts.push(new Uint8Array([13, 10])); }
    return concat(parts);
  }

  async top(num, n = 0) {
    await this._cmd(`TOP ${num} ${n}`);
    const lines = await this._multi();
    const parts = [];
    for (const l of lines) { parts.push(l); parts.push(new Uint8Array([13, 10])); }
    return concat(parts);
  }

  async dele(num) { await this._cmd('DELE ' + num); }

  async quit() {
    try { await Promise.race([this._cmd('QUIT'), new Promise((r) => setTimeout(r, 2000))]); } catch (e) {}
    try { this.conn.close(); } catch (e) {}
  }
}
