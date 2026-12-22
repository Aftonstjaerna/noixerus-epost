// Mäter hur gränssnittet klarar stora brevlådor: ANTAL=75000 brev i ett av tre konton
import { _electron as electron } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const N = Number(process.env.ANTAL || 75000);
const srv = spawn('node', ['test/demo-server.mjs'], { stdio: 'ignore' });
const ud = '/tmp/noix-ny'; // kontot från test/bilder.mjs återanvänds
await new Promise((r) => setTimeout(r, 900));
const el = await electron.launch({ args: ['.', '--no-sandbox', '--disable-gpu', '--user-data-dir=' + ud] });
let win = await el.firstWindow();
await el.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1360, 860));
await win.waitForSelector('.mrow', { timeout: 20000 });
await win.evaluate(async (N) => {
  const k = Object.keys(localStorage).find((x) => { try { const v = JSON.parse(localStorage[x]); return Array.isArray(v) && v[0] && v[0].incoming; } catch (e) { return false; } });
  const a = JSON.parse(localStorage[k]).slice(0, 1);
  const acc = [a[0], { ...a[0], id: 'stor1', name: 'Stort konto', color: '#ef4444', enabled: true, checkMinutes: 0, incoming: { ...a[0].incoming, port: 1 } }, { ...a[0], id: 'tva', name: 'Privat', color: '#8b5cf6' }];
  localStorage[k] = JSON.stringify(acc);
  const s = JSON.parse(localStorage['noix.settings.v1']); s.theme = 'noix-ljus'; s.themeLayout = true; localStorage['noix.settings.v1'] = JSON.stringify(s);
  const { store } = window.__noix;
  await store.putFolders([{ key: 'stor1|INBOX', accountId: 'stor1', path: 'INBOX', name: 'INBOX', role: 'inbox', delimiter: '/', flags: [], depth: 0, unseen: 9 }]);
  for (let i = 0; i < N; i += 3000) {
    const l = [];
    for (let j = i; j < Math.min(N, i + 3000); j++) l.push({ key: 'stor1\u0001INBOX\u0001' + (j + 1), box: 'stor1\u0001INBOX', accountId: 'stor1', folder: 'INBOX', uid: j + 1, uidValidity: 1, subject: 'Brev nummer ' + j, fromName: 'Avsändare ' + (j % 400), fromAddr: `a${j % 400}@test.se`, to: [], toStr: '', ccStr: '', date: Date.now() - (N - j) * 6e5, flags: j % 25 ? ['\\Seen'] : [], labels: [], size: 9000, msgId: '<s' + j + '>', snippet: 'Lite text som visas i listan för brev ' + j + '. Resten av raden fylls ut här.', bodyState: 1 });
    await store.putMessages(l);
  }
}, N);
const t0 = Date.now(); await win.reload(); await win.waitForSelector('.topbar'); const skal = Date.now() - t0; await win.waitForSelector('.mrow'); const lista = Date.now() - t0;
await win.waitForTimeout(9000);
const r = await win.evaluate(async () => {
  const { app, mail, store } = window.__noix; const out = {};
  const T = async (n, f) => { const t = performance.now(); await f(); out[n] = Math.round(performance.now() - t) + ' ms'; };
  const longs = []; new PerformanceObserver((l) => longs.push(...l.getEntries().map((e) => Math.round(e.duration)))).observe({ entryTypes: ['longtask'] });
  const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  await T('läsa 300 senaste av stort konto', () => store.getBoxTop('stor1', 'INBOX', 300));
  await T('alla olästa i stort konto', () => store.marked('stor1', 'u', new Set()));
  await T('hela brevlådan (så gjorde gamla synken, två gånger)', () => store.getBox('stor1', 'INBOX'));
  await T('bara numren (så gör nya)', () => store.boxUids('stor1', 'INBOX'));
  await new Promise((r) => setTimeout(r, 1500)); longs.length = 0;
  const v = document.querySelector('.vlist');
  let max = 0, n = 0, t = performance.now(); const start = t;
  for (let i = 0; i < 180; i++) { v.scrollTop += 120; await frame(); const now = performance.now(); max = Math.max(max, now - t); t = now; n++; }
  out['skrolla 21 000 px'] = `${Math.round(n / ((t - start) / 1000))} bilder/s, längsta ${Math.round(max)} ms`;
  v.scrollTop = 0; await frame();
  const row = document.querySelectorAll('.mrow')[3];
  await T('klicka på brev tills markeringen syns', async () => { row.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, button: 0 })); await frame(); });
  out['rader i listan'] = app.rows.length; out['element i dokumentet'] = document.querySelectorAll('*').length;
  out['långa stopp under testet'] = longs.join(', ') + ' ms';
  return out;
});
console.log({ 'skalet syns': skal + ' ms', 'listan syns': lista + ' ms', ...r });
await win.screenshot({ path: '/tmp/bilder/f1.png' });
await el.close(); srv.kill(); process.exit(0);
