// Skärmbilder: klassiska teman med modern finish, på dator och mobil
import { _electron as electron } from 'playwright-core';
import { spawn } from 'node:child_process';
const srv = spawn('node', ['test/demo-server.mjs'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1200));
const app = await electron.launch({ args: ['.', '--no-sandbox', '--user-data-dir=/tmp/noix-ud'] });
const win = await app.firstWindow();
const errors = [];
win.on('pageerror', (e) => errors.push(e.message));
const size = (w, h) => app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setSize(w, h), [w, h]);
const shot = async (n) => { await win.waitForTimeout(500); await win.screenshot({ path: `/tmp/shots/f-${n}.png` }); console.log('bild', n); };
const theme = async (id) => {
  await win.evaluate((id) => { const s = JSON.parse(localStorage.getItem('noix.settings.v1') || '{}'); s.theme = id; s.themeLayout = true; s.modernize = true; s.motion = 'full'; localStorage.setItem('noix.settings.v1', JSON.stringify(s)); }, id);
  await win.reload(); await win.waitForSelector('.mrow', { timeout: 20000 }); await win.waitForTimeout(1200);
};
await size(1360, 860);
for (const t of ['win95-classic', 'outlook-2003']) {
  await theme(t);
  await win.click('.mrow >> nth=1'); await win.waitForTimeout(900);
  await win.click('.mrow >> nth=2', { button: 'right' }); await win.waitForTimeout(400);
  await shot('dator-' + t);
  await win.keyboard.press('Escape');
}
await size(412, 880);
for (const t of ['win95-classic', 'tb-2', 'oneui-ljus']) { await theme(t); await shot('mobil-' + t); }
await win.click('.mrow.mob >> nth=0'); await win.waitForTimeout(80); await shot('mobil-oppnar'); await win.waitForTimeout(900); await shot('mobil-brev');
console.log('FEL:', errors.length ? errors.join('\n') : 'inga');
await app.close(); srv.kill(); process.exit(0);
