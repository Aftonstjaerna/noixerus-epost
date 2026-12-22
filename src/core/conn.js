// Buffrad TCP/TLS-anslutning ovanpå plattformens socket-drivrutin.
// Drivrutinen (Electron, Android eller Node) måste ge:
//   connect({host, port, tls}) -> Promise<raw>
//   raw.onData(fn(Uint8Array)), raw.onClose(fn(err)), raw.write(Uint8Array), raw.startTls(host) -> Promise, raw.close()
import { concat, toBytes, utf8 } from './bytes.js';
import { platform } from './platform.js';

export class Conn {
  constructor() {
    this.chunks = [];
    this.len = 0;
    this.waiter = null;
    this.closed = false;
    this.closeErr = null;
    this.timeoutMs = 45000;
    this.log = null; // valfri loggfunktion
  }

  async open({ host, port, tls }) {
    this.host = host;
    this.raw = await platform.net.connect({ host, port, tls: !!tls });
    this.raw.onData((b) => {
      this.chunks.push(b);
      this.len += b.length;
      this._wake();
    });
    this.raw.onClose((err) => {
      this.closed = true;
      this.closeErr = err || null;
      this._wake();
    });
    return this;
  }

  _wake() {
    const w = this.waiter;
    if (w) { this.waiter = null; w(); }
  }

  _wait() {
    return new Promise((resolve, reject) => {
      const t = setTimeout(() => {
        this.waiter = null;
        reject(new Error('Servern svarade inte i tid (' + this.host + ')'));
      }, this.timeoutMs);
      this.waiter = () => { clearTimeout(t); resolve(); };
    });
  }

  _flat() {
    if (this.chunks.length > 1) this.chunks = [concat(this.chunks, this.len)];
    return this.chunks[0] || new Uint8Array(0);
  }

  _take(n) {
    const all = this._flat();
    const out = all.slice(0, n);
    const rest = all.subarray(n);
    this.chunks = rest.length ? [rest] : [];
    this.len = rest.length;
    return out;
  }

  // Läser en rad (utan CRLF) som bytes
  async readLineBytes() {
    for (;;) {
      if (this.len) {
        const all = this._flat();
        const i = all.indexOf(10);
        if (i >= 0) {
          let line = this._take(i + 1);
          let end = line.length - 1;
          if (end > 0 && line[end - 1] === 13) end--;
          return line.subarray(0, end);
        }
      }
      if (this.closed) throw this.closeErr || new Error('Anslutningen stängdes av servern');
      await this._wait();
    }
  }

  async readLine() {
    const l = utf8(await this.readLineBytes());
    // FETCH-rader loggas inte: en stor brevlåda ger tiotusentals och tränger undan allt annat
    if (this.log && !/^\* \d+ FETCH/.test(l)) this.log('S: ' + l);
    return l;
  }

  async readBytes(n) {
    while (this.len < n) {
      if (this.closed) throw this.closeErr || new Error('Anslutningen stängdes av servern');
      await this._wait();
    }
    return this._take(n);
  }

  write(data) {
    if (this.closed) throw new Error('Anslutningen är stängd');
    if (this.log && typeof data === 'string') this.log('C: ' + data.replace(/\r\n$/, ''));
    this.raw.write(toBytes(data));
  }

  async startTls() {
    await this.raw.startTls(this.host);
  }

  close() {
    this.closed = true;
    try { this.raw && this.raw.close(); } catch (e) {}
    this._wake();
  }
}
