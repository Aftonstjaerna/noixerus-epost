import './node-platform.mjs';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { ImapClient } from '../src/core/imap.js';
import { buildMessage, parseMessage } from '../src/core/mime.js';
import { mail } from '../src/core/mail.js';
import { newAccount, saveAccount, loadAccounts } from '../src/core/accounts.js';
import { store } from '../src/core/store.js';
import { parseQuery, matches } from '../src/core/search.js';
import { imapUtf7Encode, imapUtf7Decode, b32encode, b32decode } from '../src/core/bytes.js';
import { SMTPServer } from 'smtp-server';
const require = createRequire(import.meta.url);
const hoodiecrow = require('hoodiecrow-imap');

const msg = (n, from, subj, body, extra = '') => ({ raw: `From: ${from}\r\nTo: testuser@example.com\r\nSubject: ${subj}\r\nMessage-ID: <m${n}@test>\r\nDate: Mon, ${n} Nov 2026 10:00:00 +0100\r\n${extra}\r\n${body}`, flags: n % 2 ? ['\\Seen'] : [] });

const server = hoodiecrow({
  plugins: ['ID', 'STARTTLS', 'SPECIAL-USE', 'MOVE', 'UIDPLUS', 'LITERALPLUS', 'X-GM-EXT-1', 'IDLE'],
  storage: {
    INBOX: { messages: [
      msg(1, 'Kalle Anka <kalle@ankeborg.se>', 'Möte om budget', 'Hej! Vi ses på mötet om budgeten.'),
      msg(2, '=?UTF-8?B?w4VzYSDDlnN0ZXJsdW5k?= <asa@example.com>', '=?UTF-8?Q?R=C3=A4ksm=C3=B6rg=C3=A5s?=', 'Räksmörgås till lunch?'),
      msg(3, 'Nyhetsbrev <news@shop.se>', 'Rea!', 'Allt ska bort', ''),
    ] },
    '': { separator: '/', folders: {
      'Skickat': { 'special-use': '\\Sent', messages: [] },
      'Utkast': { 'special-use': '\\Drafts', messages: [] },
      'Papperskorg': { 'special-use': '\\Trash', messages: [] },
      [imapUtf7Encode('Skräppost')]: { messages: [] },
      'Projekt': { messages: [] },
    } },
  },
});
await new Promise((r) => server.listen(11143, r));

// SMTP-testserver
const received = [];
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onAuth(a, s, cb) { cb(null, { user: a.username }); },
  onData(stream, s, cb) { let d = ''; stream.on('data', (c) => (d += c)); stream.on('end', () => { received.push({ from: s.envelope.mailFrom.address, to: s.envelope.rcptTo.map((r) => r.address), d }); cb(); }); } });
await new Promise((r) => smtp.listen(11025, r));

let ok = 0;
const t = async (name, fn) => { try { await fn(); ok++; console.log('✓', name); } catch (e) { console.log('✗', name, e); process.exitCode = 1; } };

await t('utf7 och base32', () => {
  assert.equal(imapUtf7Decode(imapUtf7Encode('Skräppost & 😀')), 'Skräppost & 😀');
  const b = new Uint8Array([192, 168, 1, 5, 186, 200, 1, 2, 3, 4, 5, 6, 7, 8]);
  assert.deepEqual([...b32decode(b32encode(b))], [...b]);
});

await t('IMAP: STARTTLS, login, list, fetch', async () => {
  const c = new ImapClient({ host: '127.0.0.1', port: 11143, security: 'starttls', user: 'testuser', pass: 'testpass' });
  await c.connect();
  const l = await c.list();
  assert.ok(l.find((f) => f.path === 'Skräppost'));
  const info = await c.select('INBOX');
  assert.equal(info.exists, 3);
  const f = await c.fetch('1:*', 'UID FLAGS BODYSTRUCTURE BODY.PEEK[HEADER.FIELDS (SUBJECT FROM)] X-GM-LABELS', false);
  assert.equal(f.length, 3);
  assert.ok(f[0].header.length > 10);
  const s = await c.search(['FROM "kalle"']);
  assert.deepEqual(s, [1]);
  await c.logout();
});

const acc = newAccount({ email: 'testuser@example.com', name: 'Test', fromName: 'Test Testsson',
  incoming: { host: '127.0.0.1', port: 11143, security: 'none', user: 'testuser' },
  smtp: { host: '127.0.0.1', port: 11025, security: 'none', user: 'testuser', sameAuth: true } });
await saveAccount(acc, { pass: 'testpass' });

await t('Motor: synka mappar och inkorg', async () => {
  await mail.fullSync(acc);
  const fs = mail.getFolders(acc.id);
  assert.equal(mail.folderByRole(acc, 'sent').path, 'Skickat');
  assert.equal(mail.folderByRole(acc, 'junk').path, 'Skräppost');
  await new Promise((r) => setTimeout(r, 500));
  const box = await store.getBox(acc.id, 'INBOX');
  assert.equal(box.length, 3);
  const asa = box.find((m) => m.fromAddr === 'asa@example.com');
  assert.equal(asa.fromName, 'Åsa Österlund');
  assert.equal(asa.subject, 'Räksmörgås');
});

await t('Motor: brödtext hämtas och sök fungerar', async () => {
  for (let i = 0; i < 20; i++) { const b = await store.getBox(acc.id, 'INBOX'); if (b.every((m) => m.bodyState)) break; await new Promise((r) => setTimeout(r, 200)); }
  const box = await store.getBox(acc.id, 'INBOX');
  assert.ok(box.every((m) => m.bodyState === 1), 'kroppar');
  const q = (s) => box.filter((m) => matches(m, parseQuery(s))).map((m) => m.uid);
  assert.deepEqual(q('lunch'), [2]);
  assert.deepEqual(q('från:kalle budget'), [1]);
  assert.deepEqual(q('är:oläst'), [2]);
  assert.deepEqual(q('-rea är:läst'), [1]);
  const srv = await mail.serverSearch(acc, 'INBOX', 'från:kalle');
  assert.equal(srv.length, 1);
});

await t('Motor: öppna, flagga, flytta, ta bort', async () => {
  let box = await store.getBox(acc.id, 'INBOX');
  const m = box.find((x) => x.uid === 2);
  const { parsed } = await mail.openMessage(m);
  assert.match(parsed.text, /Räksmörgås/);
  await mail.setFlag([m], '\\Seen', true);
  await mail.setFlag([m], '\\Flagged', true);
  await new Promise((r) => setTimeout(r, 300));
  await mail.move([box.find((x) => x.uid === 3)], 'Projekt');
  await mail.remove([box.find((x) => x.uid === 1)]);
  await new Promise((r) => setTimeout(r, 500));
  await mail.syncBox(acc, 'INBOX');
  box = await store.getBox(acc.id, 'INBOX');
  assert.equal(box.length, 1);
  assert.ok(box[0].flags.includes('\\Flagged') && box[0].flags.includes('\\Seen'));
  const p = await mail.syncBox(acc, 'Projekt');
  assert.equal((await store.getBox(acc.id, 'Projekt')).length, 1);
  await mail.syncBox(acc, 'Papperskorg');
  assert.equal((await store.getBox(acc.id, 'Papperskorg')).length, 1);
});

await t('Motor: skicka med bilaga + kopia i Skickat', async () => {
  await mail.send(acc, { to: [{ name: 'Åke', address: 'ake@example.com' }], bcc: [{ address: 'hemlig@example.com' }], subject: 'Hälsningar från Noixerus', text: 'Hej Åke!\nDetta är ett test.\n.\nSlut', html: '<p>Hej <b>Åke</b>!</p>', attachments: [{ filename: 'räkning.txt', contentType: 'text/plain', content: new TextEncoder().encode('123 kr') }] });
  assert.equal(received.length, 1);
  assert.deepEqual(received[0].to, ['ake@example.com', 'hemlig@example.com']);
  assert.ok(!/hemlig/.test(received[0].d), 'Bcc får inte synas');
  const p = await parseMessage(new TextEncoder().encode(received[0].d));
  assert.equal(p.subject, 'Hälsningar från Noixerus');
  assert.match(p.text, /Detta är ett test\.\n\.\nSlut/);
  assert.equal(p.attachments[0].filename, 'räkning.txt');
  await new Promise((r) => setTimeout(r, 500));
  await mail.syncBox(acc, 'Skickat');
  const sent = await store.getBox(acc.id, 'Skickat');
  assert.equal(sent.length, 1);
  assert.equal(sent[0].subject, 'Hälsningar från Noixerus');
});

await t('Motor: utkast sparas och ersätts', async () => {
  const k1 = await mail.saveDraft(acc, { to: [{ address: 'x@y.se' }], subject: 'Utkast 1', text: 'a' });
  const k2 = await mail.saveDraft(acc, { to: [{ address: 'x@y.se' }], subject: 'Utkast 2', text: 'b' }, k1);
  await mail.syncBox(acc, 'Utkast');
  const d = await store.getBox(acc.id, 'Utkast');
  assert.equal(d.length, 1);
  assert.equal(d[0].subject, 'Utkast 2');
});

await t('Motor: skapa, byt namn och ta bort mapp med åäö', async () => {
  await mail.createFolder(acc, 'Kvitton åäö');
  assert.ok(mail.getFolders(acc.id).find((f) => f.path === 'Kvitton åäö'));
  await mail.renameFolder(acc, 'Kvitton åäö', 'Kvitton 2026');
  assert.ok(mail.getFolders(acc.id).find((f) => f.path === 'Kvitton 2026'));
  await mail.deleteFolder(acc, 'Kvitton 2026');
  assert.ok(!mail.getFolders(acc.id).find((f) => f.path === 'Kvitton 2026'));
});

await t('Indexering: hämtar äldre brev och all text', async () => {
  const acc2 = newAccount({ email: 'test2@example.com', incoming: { host: '127.0.0.1', port: 11143, security: 'none', user: 'testuser' }, smtp: { host: '127.0.0.1', port: 11025, security: 'none' }, syncCount: 1, bodyCount: 0 });
  await saveAccount(acc2, { pass: 'testpass' });
  await mail.syncFolderList(acc2);
  await mail.syncBox(acc2, 'INBOX', { bodies: false });
  assert.equal((await store.getBox(acc2.id, 'INBOX')).length, 1);
  await mail.indexAccount(acc2);
  const box = await store.getBox(acc2.id, 'INBOX');
  assert.ok(box.length >= 1 && box.every((m) => m.bodyState), 'alla brev har text');
  const st = mail.indexStatus.get(acc2.id);
  assert.equal(st.complete, true);
  assert.ok(await store.getText(box[0].key) !== undefined);
  await mail.disconnect(acc2.id);
});

console.log(`\n${ok} test godkända`);
await mail.disconnect(acc.id);
server.close(); smtp.close();
setTimeout(() => process.exit(), 300);
