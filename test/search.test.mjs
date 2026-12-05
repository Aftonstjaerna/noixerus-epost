// Prestanda och korrekthet för sökmotorn
import assert from 'node:assert/strict';
import { SearchEngine } from '../src/core/searchengine.js';

const words = 'möte budget faktura skola matte prov elever räksmörgås kaffe projekt rapport semester kvitto resa tåg biljett lunch julmarknad bibliotek paket leverans uppdatering nyhetsbrev erbjudande schema lektion föräldramöte utvärdering betyg'.split(' ');
const names = ['Anna Svensson', 'Erik Sjöberg', 'Lisa Nordin', 'Kalle Persson', 'Maria Ek', 'Åsa Lindqvist', 'ICA Kvantum', 'Skolverket'];
let seed = 7;
const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
const text = (n) => Array.from({ length: n }, () => words[rnd(words.length)]).join(' ');

const N = Number(process.env.N || 30000);
const e = new SearchEngine();
const U = N - 3;
const t0 = Date.now();
const batch = [];
for (let i = 0; i < N; i++) {
  const nm = names[rnd(names.length)];
  batch.push({ key: 'a|INBOX|' + i, box: 'a\u0001INBOX', accountId: 'a', folder: 'INBOX', uid: i, subject: text(5), fromName: nm, fromAddr: nm.split(' ')[0].toLowerCase() + '@exempel.se', toStr: 'Test', ccStr: '', attNames: i % 50 === 0 ? 'kvitto.pdf' : '', date: 1.7e12 + i * 6e4, flags: i % 3 ? ['\\Seen'] : [], size: 4000, msgId: '<m' + i + '@x>', text: text(450) + (i === U ? ' unikordet' : '') + (i === 777 ? ' elfakturan' : '') });
}
e.upsert(batch);
console.log(`indexerade ${N} brev (≈${Math.round(batch.reduce((n, b) => n + b.text.length, 0) / 1e6)} MB text) på ${Date.now() - t0} ms`);

const q = (s, scope) => e.query(s, scope);
let r = q('unikordet');
assert.equal(r.total, 1); assert.equal(r.results[0].uid, U);
console.log(`"unikordet": ${r.total} träff på ${r.ms} ms`);
r = q('från:åsa faktura'); assert.ok(r.total > 100); console.log(`"från:åsa faktura": ${r.total} träffar på ${r.ms} ms`);
assert.ok(r.results.every((m) => m.fromName === 'Åsa Lindqvist'));
r = q('bilaga:pdf'); assert.equal(r.total, N / 50); console.log(`"bilaga:pdf": ${r.total} på ${r.ms} ms`);
r = q('är:oläst räksmörgås'); assert.ok(r.results.every((m) => !m.flags.includes('\\Seen'))); console.log(`"är:oläst räksmörgås": ${r.total} på ${r.ms} ms`);
// stegvis skrivande
let tot = 0;
for (const s of ['j', 'ju', 'jul', 'julm', 'julma', 'julmar', 'julmark', 'julmarkn', 'julmarknad']) { const x = q(s); tot += x.ms; }
console.log(`skriva "julmarknad" bokstav för bokstav: totalt ${tot} ms för 9 sökningar`);
// utdrag
r = q('unikordet'); assert.ok(r.results[0]._excerpt && r.results[0]._excerpt.includes('unikordet'));
// uppdatering utan text behåller brödtexten
e.upsert([{ ...batch[U], text: undefined, flags: ['\\Flagged'] }]);
r = q('unikordet är:flaggad'); assert.equal(r.total, 1);
e.remove([batch[U].key]);
assert.equal(q('unikordet').total, 0);
// avgränsning
r = q('faktura', { boxes: ['annan'] }); assert.equal(r.total, 0);
// sammansatta ord via fullständig genomsökning
r = q('fakturan'); console.log(`"fakturan" snabbt: ${r.total} (komplett: ${r.complete}) på ${r.ms} ms`);
const full = await new Promise((res) => e.fullScan('fakturan', null, 1500, () => false, res));
console.log(`"fakturan" fullständigt: ${full.total} på ${full.ms} ms`);
assert.ok(full.results.some((m) => m.uid === 777));
console.log('✓ sökmotorn fungerar');
