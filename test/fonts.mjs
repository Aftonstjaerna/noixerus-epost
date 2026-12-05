// Skärmbilder: typsnittsväljare och nya teman
import { _electron as electron } from 'playwright-core';
import { spawn } from 'node:child_process';
const srv = spawn('node', ['test/demo-server.mjs'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1200));
const app = await electron.launch({ args: ['.', '--no-sandbox', '--user-data-dir=/tmp/noix-ud'] });
const win = await app.firstWindow();
const errors = [];
win.on('pageerror', (e) => errors.push(e.message));
const size = (w, h) => app.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setSize(w, h), [w, h]);
const shot = async (n) => { await win.waitForTimeout(600); await win.screenshot({ path: `/tmp/shots/t-${n}.png` }); console.log('bild', n); };
const theme = async (id) => {
  await win.evaluate((id) => { const s = JSON.parse(localStorage.getItem('noix.settings.v1') || '{}'); s.theme = id; s.themeLayout = true; s.motion = 'full'; localStorage.setItem('noix.settings.v1', JSON.stringify(s)); }, id);
  await win.reload(); await win.waitForSelector('.mrow', { timeout: 20000 }); await win.waitForTimeout(1200);
};
const openFonts = async () => {
  await win.evaluate(() => { const n = window.__noix; n.app.dialog = { type: 'settings', page: 'typsnitt' }; n.bump(); });
  await win.waitForSelector('.fontbtn');
};
await size(1360, 860);
for (const t of ['aurora', 'neon-cyber', 'neon-synthwave', 'espresso', 'frost']) { await theme(t); await win.click('.mrow >> nth=1'); await shot('dator-' + t); }
await openFonts(); await shot('dator-typsnitt');
await win.click('.fontbtn >> nth=0'); await shot('dator-valjare');
await win.click('.fontopt >> text=Space Grotesk'); await shot('dator-vald');
await win.keyboard.press('Escape');
await size(412, 880);
for (const t of ['neon-tokyo', 'sand-salvia', 'neon-lime', 'midnattsbla']) { await theme(t); await shot('mobil-' + t); }
await openFonts(); await shot('mobil-typsnitt');
await win.click('.fontbtn >> nth=1'); await shot('mobil-valjare');
console.log('FEL:', errors.length ? errors.join('\n') : 'inga');
await app.close(); srv.kill(); process.exit(0);
