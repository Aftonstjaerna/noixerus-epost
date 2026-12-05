import './node-platform.mjs';
import assert from 'node:assert/strict';
import net from 'node:net';
import { startSyncHost, connectSync, decodeCode } from '../src/core/sync.js';
import { mail } from '../src/core/mail.js';
import { newAccount, saveAccount, mergeAccounts, exportAccounts, getAccounts } from '../src/core/accounts.js';
import { store } from '../src/core/store.js';

// --- synk ---
const A = [{ id: 'x1', email: 'a@gmail.com', type: 'imap', incoming: { host: 'imap.gmail.com' }, updatedAt: 1, secret: { pass: 'hemligt' } }];
let B = [{ id: 'y1', email: 'b@yahoo.com', type: 'imap', incoming: { host: 'imap.mail.yahoo.com' }, updatedAt: 5, secret: { pass: 'b' } }];
const events = [];
const host = await startSyncHost({
  getBundle: async () => ({ accounts: B }),
  applyBundle: async (b) => { B = [...B, ...b.accounts]; return { added: b.accounts.length }; },
  onEvent: (t, d) => events.push(t),
});
console.log('kod:', host.pretty, decodeCode(host.code));
let got;
const res = await connectSync(host.code.replace(host.ip.split('.').join(''), ''), {
  getBundle: async () => ({ accounts: A }),
  applyBundle: async (b) => { got = b; return { added: b.accounts.length }; },
}, { mode: 'both' }).catch(async (e) => {
  // koden innehåller nätverks-IP – i testmiljön ansluter vi via den
  throw e;
});
assert.equal(got.accounts[0].email, 'b@yahoo.com');
assert.equal(B.length, 2);
assert.equal(B[1].secret.pass, 'hemligt');
await new Promise((r) => setTimeout(r, 300));
assert.ok(events.includes('done'));
// fel nyckel
const bad = host.code.slice(0, -2) + (host.code.slice(-2) === '00' ? '11' : '00');
await assert.rejects(connectSync(bad, { getBundle: async () => ({ accounts: [] }), applyBundle: async () => ({}) }));
host.stop();
console.log('✓ synk åt båda hållen + fel kod avvisas');

// --- sammanslagning ---
await mergeAccounts([{ ...newAccount({ email: 'q@q.se', incoming: { host: 'imap.q.se' } }), secret: { pass: 'p' } }]);
await mergeAccounts([{ ...newAccount({ email: 'q@q.se', incoming: { host: 'imap.q.se' }, name: 'Nyare', updatedAt: Date.now() + 1000 }), secret: { pass: 'p2' } }]);
assert.equal(getAccounts().filter((a) => a.email === 'q@q.se').length, 1);
assert.equal(getAccounts().find((a) => a.email === 'q@q.se').name, 'Nyare');
console.log('✓ sammanslagning av konton');

// --- POP3-testserver ---
const msgs = [
  'From: Pelle <pelle@pop.se>\r\nSubject: Hej via POP\r\nMessage-ID: <p1@pop>\r\n\r\nFörsta brevet\r\n.punkt\r\n',
  'From: Lisa <lisa@pop.se>\r\nSubject: Andra\r\n\r\nAndra brevet\r\n',
];
const deleted = new Set();
const pop = net.createServer((s) => {
  s.write('+OK POP3 redo\r\n');
  let buf = '';
  s.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\r\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 2);
      const [cmd, arg] = line.split(' ');
      switch (cmd.toUpperCase()) {
        case 'USER': s.write('+OK\r\n'); break;
        case 'PASS': s.write(arg === 'pw' ? '+OK inloggad\r\n' : '-ERR fel lösenord\r\n'); break;
        case 'STAT': s.write(`+OK ${msgs.length} 100\r\n`); break;
        case 'UIDL': s.write('+OK\r\n' + msgs.map((m, i) => `${i + 1} uid-${i + 1}\r\n`).join('') + '.\r\n'); break;
        case 'RETR': { const m = msgs[Number(arg) - 1].replace(/^\./gm, '..'); s.write('+OK\r\n' + m + '.\r\n'); break; }
        case 'DELE': deleted.add(arg); s.write('+OK\r\n'); break;
        case 'QUIT': s.write('+OK hej då\r\n'); s.end(); break;
        default: s.write('-ERR okänt\r\n');
      }
    }
  });
});
await new Promise((r) => pop.listen(11110, r));
const pacc = newAccount({ type: 'pop3', email: 'pelle@pop.se', incoming: { host: '127.0.0.1', port: 11110, security: 'none', user: 'pelle' }, smtp: { host: '127.0.0.1', port: 1, security: 'none' }, leaveOnServer: false });
await saveAccount(pacc, { pass: 'pw' });
await mail.fullSync(pacc);
const inbox = await store.getBox(pacc.id, 'INBOX');
assert.equal(inbox.length, 2);
const p1 = inbox.find((m) => m.subject === 'Hej via POP');
assert.match(await store.getText(p1.key), /Första brevet\n\.punkt/);
assert.equal(deleted.size, 2);
// andra synken ska inte dubblera
await mail.fullSync(pacc);
assert.equal((await store.getBox(pacc.id, 'INBOX')).length, 2);
// flytta lokalt och behåll kroppen
await mail.move([p1], 'archive');
const arch = await store.getBox(pacc.id, 'Arkiv');
assert.equal(arch.length, 1);
const { parsed } = await mail.openMessage(arch[0]);
assert.match(parsed.text, /Första/);
console.log('✓ POP3: hämta, radera på servern, ingen dubblering, lokal flytt');
pop.close();
setTimeout(() => process.exit(), 200);
