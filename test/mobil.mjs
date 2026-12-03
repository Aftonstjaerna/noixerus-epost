import { _electron as electron } from 'playwright-core';
import { spawn } from 'node:child_process';
const srv = spawn('node', ['test/demo-server.mjs'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1200));
const app = await electron.launch({ args: ['.', '--no-sandbox', '--user-data-dir=/tmp/noix-ud'] });
const win = await app.firstWindow();
const errors = [];
win.on('pageerror', (e) => errors.push(e.message));
win.on('console', (m) => { if (m.type() === 'error' && !/Content Security/.test(m.text())) errors.push(m.text()); });
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(412, 880));
const shot = async (n) => { await win.waitForTimeout(500); await win.screenshot({ path: `/tmp/shots/m-${n}.png` }); console.log('bild', n); };
const theme = async (id) => {
  await win.evaluate((id) => { const s = JSON.parse(localStorage.getItem('noix.settings.v1') || '{}'); s.theme = id; s.themeLayout = true; localStorage.setItem('noix.settings.v1', JSON.stringify(s)); }, id);
  await win.reload(); await win.waitForSelector('.mrow.mob', { timeout: 20000 }); await win.waitForTimeout(1500);
};
for (const t of (process.env.T || 'oneui-ljus,oneui-mork,material-bla,material-lila-mork,ios-ljus,ios-mork,oled-svart,glas-aurora,glas-natt,pastell,material-gron,material-rosa').split(',')) { await theme(t); await shot(t); }
await theme('oneui-ljus');
// svep höger på rad 2 (läst/oläst) – stoppa mitt i för bild
const row = win.locator('.mrow.mob').nth(1);
const b = await row.boundingBox();
await win.mouse.move(b.x + 60, b.y + b.height / 2);
await win.mouse.down();
for (let i = 1; i <= 10; i++) await win.mouse.move(b.x + 60 + i * 18, b.y + b.height / 2 + 2);
await shot('svep-hoger');
await win.mouse.up();
await win.waitForTimeout(800);
const r3 = win.locator('.mrow.mob').nth(2); const c = await r3.boundingBox();
await win.mouse.move(c.x + 330, c.y + c.height / 2); await win.mouse.down();
for (let i = 1; i <= 10; i++) await win.mouse.move(c.x + 330 - i * 18, c.y + c.height / 2);
await shot('svep-vanster');
await win.mouse.up();
await win.waitForTimeout(800);
console.log('flaggad efter svep:', await win.evaluate(() => window.__noix.app.rows[2].flags.join(',')));
// öppna brev och svep till nästa med touch-händelser
await win.locator('.mrow.mob').nth(0).click();
await win.waitForSelector('.msg-head');
await shot('brev');
const before = await win.evaluate(() => window.__noix.app.openKey);
await win.evaluate(() => {
  const el = document.querySelector('.readpane .msg-head');
  const T = (type, x) => { const t = new Touch({ identifier: 1, target: el, screenX: x, screenY: 300, clientX: x, clientY: 300 }); el.dispatchEvent(new TouchEvent(type, { touches: type === 'touchend' ? [] : [t], changedTouches: [t], bubbles: true })); };
  T('touchstart', 330); for (let x = 320; x >= 120; x -= 20) T('touchmove', x); T('touchend', 120);
});
await win.waitForTimeout(1500);
const after = await win.evaluate(() => window.__noix.app.openKey);
console.log('nästa brev öppnat:', before !== after);
await shot('brev-nasta');
// långt tryck = flerval
await win.locator('.mrow.mob').first().waitFor().catch(() => {});
console.log('FEL:', errors.length ? errors.join('\n') : 'inga');
await app.close(); srv.kill(); process.exit(0);
