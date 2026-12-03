// SMTP-klient (RFC 5321) med STARTTLS, AUTH PLAIN/LOGIN/XOAUTH2.
import { Conn } from './conn.js';
import { b64encode, b64decode, enc, utf8 } from './bytes.js';

export class SmtpError extends Error {
  constructor(msg, code) { super(msg); this.code = code; }
}

export class SmtpClient {
  constructor(opts) { this.opts = opts; } // {host, port, security, user, pass, accessToken, log, heloName}

  async _resp() {
    const lines = [];
    for (;;) {
      const l = await this.conn.readLine();
      lines.push(l.slice(4));
      if (l.length < 4 || l[3] !== '-') {
        return { code: Number(l.slice(0, 3)), text: lines.join('\n'), lines };
      }
    }
  }

  async _cmd(line, expect) {
    this.conn.write(line + '\r\n');
    const r = await this._resp();
    if (expect && !expect.includes(Math.floor(r.code / 100) * 100) && !expect.includes(r.code)) {
      throw new SmtpError(`SMTP-fel ${r.code}: ${r.text}`, r.code);
    }
    return r;
  }

  async connect() {
    const o = this.opts;
    this.conn = new Conn();
    if (o.log) this.conn.log = o.log;
    await this.conn.open({ host: o.host, port: o.port, tls: o.security === 'tls' });
    const g = await this._resp();
    if (g.code !== 220) throw new SmtpError('SMTP-servern svarade: ' + g.text, g.code);
    const helo = o.heloName || 'noixerus.local';
    let ehlo = await this._cmd('EHLO ' + helo, [200]);
    if (o.security === 'starttls') {
      await this._cmd('STARTTLS', [200]);
      await this.conn.startTls();
      ehlo = await this._cmd('EHLO ' + helo, [200]);
    }
    this.ext = ehlo.lines.slice(1).map((l) => l.toUpperCase());
    const authLine = this.ext.find((l) => l.startsWith('AUTH')) || '';
    const mechs = authLine.replace(/^AUTH[ =]/, '').split(/\s+/);
    if (o.accessToken) {
      const s = b64encode(`user=${o.user}\x01auth=Bearer ${o.accessToken}\x01\x01`);
      const r = await this._cmd('AUTH XOAUTH2 ' + s);
      if (r.code === 334) { await this._cmd('', [200]).catch((e) => { throw new SmtpError('Inloggningen till SMTP misslyckades (OAuth)', 535); }); }
      else if (r.code !== 235) throw new SmtpError('Inloggningen till SMTP misslyckades: ' + r.text, r.code);
    } else if (o.user && o.pass != null && o.pass !== '') {
      if (mechs.includes('PLAIN') || !mechs.includes('LOGIN')) {
        await this._cmd('AUTH PLAIN ' + b64encode(enc.encode(`\x00${o.user}\x00${o.pass}`)), [235]);
      } else {
        await this._cmd('AUTH LOGIN', [334]);
        await this._cmd(b64encode(enc.encode(o.user)), [334]);
        await this._cmd(b64encode(enc.encode(o.pass)), [235]);
      }
    }
    return this;
  }

  // raw: Uint8Array med hela meddelandet (CRLF-radbrytningar)
  async send(from, recipients, raw) {
    const smtputf8 = this.ext.includes('SMTPUTF8') && /[^\x00-\x7f]/.test(from + recipients.join(''));
    const size = this.ext.some((l) => l.startsWith('SIZE')) ? ` SIZE=${raw.length}` : '';
    const eight = this.ext.includes('8BITMIME') ? ' BODY=8BITMIME' : '';
    await this._cmd(`MAIL FROM:<${from}>${size}${eight}${smtputf8 ? ' SMTPUTF8' : ''}`, [250]);
    for (const r of recipients) await this._cmd(`RCPT TO:<${r}>`, [250, 251]);
    await this._cmd('DATA', [354]);
    // dot-stuffing
    const text = utf8(raw);
    const stuffed = text.replace(/\r?\n/g, '\r\n').replace(/^\./gm, '..');
    this.conn.write(enc.encode(stuffed + (stuffed.endsWith('\r\n') ? '' : '\r\n') + '.\r\n'));
    const r = await this._resp();
    if (r.code !== 250) throw new SmtpError('Servern tog inte emot brevet: ' + r.text, r.code);
    return r.text;
  }

  async quit() {
    try { this.conn.write('QUIT\r\n'); } catch (e) {}
    setTimeout(() => { try { this.conn.close(); } catch (e) {} }, 300);
  }
}
