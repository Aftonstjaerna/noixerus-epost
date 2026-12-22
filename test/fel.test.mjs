// Återskapar fel som rapporterats, så att de inte kommer tillbaka
import './node-platform.mjs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { ImapClient } from '../src/core/imap.js';
import { mail } from '../src/core/mail.js';
import { newAccount, saveAccount } from '../src/core/accounts.js';
import { store } from '../src/core/store.js';
const require = createRequire(import.meta.url);
const hoodiecrow = require('hoodiecrow-imap');
const raw = (n, subj = 'Ämne ' + n) => `From: Avsändare ${n} <a${n}@test.se>\r\nTo: t@test.se\r\nSubject: Brev ${n}\r\nMessage-ID: <f${n}@test>\r\nDate: Mon, 7 Dec 2026 10:00:0${n % 10} +0100\r\n\r\nText ${n}`;
const server = hoodiecrow({ plugins: ['ID', 'SPECIAL-USE', 'MOVE', 'UIDPLUS', 'IDLE'], storage: {
  INBOX: { messages: [1, 2, 3, 4, 5].map((n) => ({ raw: raw(n) })) },
  '': { separator: '/', folders: { Papperskorg: { 'special-use': '\\Trash', messages: [] }, Arkiv: { 'special-use': '\\Archive', messages: [] } } },
} });
await new Promise((r) => server.listen(11243, r));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
let ok = 0;
const t = async (name, fn) => { try { await fn(); ok++; console.log('✓', name); } catch (e) { console.log('✗', name, '–', e.message); process.exitCode = 1; } };
const mk = (o = {}) => newAccount({ email: 't@test.se', checkMinutes: 5, incoming: { host: '127.0.0.1', port: 11243, security: 'none', user: 'testuser' }, smtp: { host: '127.0.0.1', port: 1, security: 'none' }, ...o });

await t('flagga som ändras under en hämtning ger inget tomt "okänd"-brev', async () => {
  const c = new ImapClient({});
  c.cmd = async () => ({ text: '', untagged: [
    { type: 'FETCH', num: 1, tokens: ['1', 'FETCH', ['UID', '10', 'BODY[HEADER.FIELDS (FROM SUBJECT)]', new TextEncoder().encode('Subject: Hej\r\n\r\n')]] },
    { type: 'FETCH', num: 7, tokens: ['7', 'FETCH', ['UID', '99', 'FLAGS', ['\\Seen']]] }, // skickas av servern självmant
  ] });
  const got = await c.fetch('10', 'UID FLAGS BODY.PEEK[HEADER.FIELDS (FROM SUBJECT)]');
  assert.deepEqual(got.map((f) => f.uid), [10]);
});

const acc = mk({ checkMinutes: 0 });
await saveAccount(acc, { pass: 'testpass' });
await t('nya brev hittas även när inkorgen redan är vald på anslutningen', async () => {
  await mail.syncFolderList(acc);
  await mail.syncBox(acc, 'INBOX', { bodies: false });
  assert.equal((await store.getBoxTop(acc.id, 'INBOX', 50)).length, 5);
  server.appendMessage('INBOX', [], false, raw(6));
  await mail.syncBox(acc, 'INBOX', { bodies: false });
  assert.equal((await store.getBoxTop(acc.id, 'INBOX', 50)).length, 6);
});

await t('brev som redan blivit tomma lagas vid nästa synk', async () => {
  const m = (await store.getBoxTop(acc.id, 'INBOX', 50)).find((x) => x.uid === 3);
  await store.putMessages([{ ...m, subject: '', fromName: '', fromAddr: '', msgId: '', date: Date.now() }]);
  await mail.syncBox(acc, 'INBOX', { bodies: false });
  const f = await store.getMessage(m.key);
  assert.equal(f.subject, 'Brev 3'); assert.equal(f.date, m.date);
});

await t('sen text skriver inte över att brevet lästs', async () => {
  const [m] = await store.getBoxTop(acc.id, 'INBOX', 1);
  const old = structuredClone(m);
  await mail.setFlag([m], '\\Seen', true);
  await mail.applyText([{ key: old.key, patch: { snippet: 'x', bodyState: 1 } }]);
  assert.ok((await store.getMessage(m.key)).flags.includes('\\Seen'));
});

await t('brev som öppnas går före förhämtning', async () => {
  const list = await store.getBoxTop(acc.id, 'INBOX', 6);
  const order = [];
  mail.bodyCache.clear();
  const done = list.map((m, i) => { const prio = i === 5 ? 9 : 1; return mail.openMessage(m, prio).then(() => order.push(m.uid)); });
  await Promise.all(done);
  assert.ok(order.indexOf(list[5].uid) <= 1, 'ordning ' + order);
});

await t('ångra flytt till papperskorgen', async () => {
  const [m] = await store.getBoxTop(acc.id, 'INBOX', 1);
  const u = await mail.remove([m]);
  await wait(200);
  assert.equal((await store.getBoxTop(acc.id, 'INBOX', 50)).length, 5);
  assert.equal(u.length, 1);
  await mail.undo(u);
  const l = await store.getBoxTop(acc.id, 'INBOX', 50);
  assert.equal(l.length, 6); assert.ok(l.find((x) => x.subject === m.subject));
  await mail.disconnect(acc.id);
});

await t('nytt brev kommer in av sig självt (push)', async () => {
  const a = mk(); await saveAccount(a, { pass: 'testpass' });
  await mail.fullSync(a, { notify: true });
  await wait(600);
  let note = null; mail.on('newmail', (x, l) => { note = l; });
  server.appendMessage('INBOX', [], false, raw(7));
  await wait(1200);
  assert.ok(note && note[0].subject === 'Brev 7', 'ingen avisering');
  await mail.disconnect(a.id);
});
console.log(ok + ' felscenarier godkända');
process.exit();
