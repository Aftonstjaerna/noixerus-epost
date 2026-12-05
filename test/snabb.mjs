// Mäter hur snabbt brev öppnas (första gången, förhämtat och vid byte till nästa)
import { _electron as electron } from 'playwright-core';
import { spawn } from 'node:child_process';
const srv = spawn('node', ['test/demo-server.mjs'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1200));
const app = await electron.launch({ args: ['.', '--no-sandbox', '--user-data-dir=/tmp/noix-ud'] });
const win = await app.firstWindow();
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1360, 860));
const errors = []; win.on('pageerror', (e) => errors.push(e.message));
await win.evaluate(() => { const s = JSON.parse(localStorage.getItem('noix.settings.v1') || '{}'); s.theme = 'aurora'; localStorage.setItem('noix.settings.v1', JSON.stringify(s)); });
await win.reload(); await win.waitForSelector('.mrow', { timeout: 20000 });
// töm lokala brödtexter och minnescache så att allt måste hämtas från servern
await win.evaluate(() => new Promise((res) => { const r = indexedDB.open('noixerus-epost'); r.onsuccess = () => { const t = r.result.transaction(['bodies'], 'readwrite'); t.objectStore('bodies').clear(); t.oncomplete = () => { window.__noix.mail.bodyCache.clear(); res(); }; }; }));
const measure = async (label, act) => {
  const t0 = Date.now(); await act();
  await win.waitForSelector('.readpane .msg-head', { timeout: 10000 });
  const skel = await win.$('.readpane .skel');
  console.log(label, Date.now() - t0, 'ms', skel ? '(skelett syns)' : '');
};
await measure('första brevet (från servern):', () => win.click('.mrow >> nth=4'));
await win.waitForTimeout(800); // förhämtning av grannar
for (let i = 0; i < 4; i++) {
  const t0 = Date.now(); await win.keyboard.press('ArrowDown');
  await win.waitForFunction(() => !document.querySelector('.readpane .skel') && document.querySelector('.readpane .msg-head'));
  const skel0 = await win.evaluate(() => performance.now());
  console.log('nästa brev (pil ned):', Date.now() - t0, 'ms');
  await win.waitForTimeout(300);
}
await win.keyboard.press("Escape"); await win.waitForTimeout(300); await measure("brev högst upp (förhämtat från listan):", () => win.click(".vlist .mrow >> nth=0", { force: true }));
// kontrollera att brevet inte laddas om när det markeras som läst
let reloads = 0;
await win.evaluate(() => { window.__sk = 0; new MutationObserver(() => { if (document.querySelector('.readpane .skel')) window.__sk++; }).observe(document.body, { subtree: true, childList: true }); });
await win.click('.mrow >> nth=2'); await win.waitForTimeout(3000);
console.log('skelett efter öppning/läst-markering:', await win.evaluate(() => window.__sk));
console.log('FEL:', errors.length ? errors.join('\n') : 'inga');
await app.close(); srv.kill(); process.exit(0);
