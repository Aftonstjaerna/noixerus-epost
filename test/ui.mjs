import { _electron as electron } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const shots = process.env.SHOTS || '/tmp/shots';
fs.mkdirSync(shots, { recursive: true });
const srv = spawn('node', ['test/demo-server.mjs'], { stdio: 'inherit' });
await new Promise((r) => setTimeout(r, 1200));
fs.rmSync('/tmp/noix-ud', { recursive: true, force: true });
const app = await electron.launch({ args: ['.', '--no-sandbox', '--user-data-dir=/tmp/noix-ud'], env: { ...process.env, ELECTRON_DISABLE_SECURITY_WARNINGS: '1' } });
const win = await app.firstWindow();
const errors = [];
win.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
win.on('pageerror', (e) => errors.push('PAGEERROR ' + e.message));

await app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0]; w.setSize(1360, 860); });
const shot = async (n) => { await win.waitForTimeout(400); await win.screenshot({ path: `${shots}/${n}.png` }); console.log('bild', n); };

await win.waitForSelector('text=Lägg till e-postkonto', { timeout: 15000 });
await shot('01-nytt-konto');
await win.click('text=Annan (IMAP)');
await win.fill('input[placeholder="Förnamn Efternamn"]', 'Noixerus Testsson');
await win.fill('input[placeholder="namn@exempel.se"]', 'test@noixerus.se');
await win.fill('input[type=password]', 'testpass');
const card = win.locator('.card');
const inc = card.nth(0), out = card.nth(1);
await inc.locator('input[type=text]').nth(0).fill('127.0.0.1');
await inc.locator('input[type=number]').fill('11143');
await inc.locator('select').selectOption('none');
await inc.locator('input[type=text]').nth(1).fill('testuser');
await out.locator('input[type=text]').nth(0).fill('127.0.0.1');
await out.locator('input[type=number]').fill('11025');
await out.locator('select').selectOption('none');
await win.fill('input[placeholder="test@noixerus.se"]', 'Skolan');
await shot('02-kontoformular');
await win.click('.dfoot button.primary');
await win.waitForSelector('.mrow', { timeout: 20000 });
await win.waitForTimeout(2500);
await shot('03-inkorg');
await win.click('.mrow >> nth=1');
await win.waitForTimeout(1500);
await shot('04-html-brev');
await win.click('.mrow >> nth=3');
await win.waitForTimeout(1200);
await shot('05-bilaga');

const theme = async (id, name) => {
  await win.evaluate((id) => { const s = JSON.parse(localStorage.getItem('noix.settings.v1') || '{}'); s.theme = id; localStorage.setItem('noix.settings.v1', JSON.stringify(s)); }, id);
  await win.reload();
  await win.waitForSelector('.mrow', { timeout: 15000 });
  await win.waitForTimeout(800);
  await win.click('.mrow >> nth=0').catch(() => {});
  await win.waitForTimeout(900);
  await shot(name);
};
const list = (process.env.THEMES || 'apple-sonoma,outlook-2003,outlook-97,hotmail-1998,eudora-5,pegasus-3,tb-2,claws-3,apple-tiger,dracula,outlook-365,pegasus-2,hotmail-live,tb-115-dark,crt-green,netscape-47').split(',').filter(Boolean);
for (const t of list) await theme(t, 'tema-' + t);

// sök
await theme('noix-ljus', 'z-tillbaka');
await win.fill('.search input', 'från:lisa');
await win.waitForTimeout(800);
await shot('06-sok');
await win.fill('.search input', '');
// skriv brev
await win.evaluate(() => { const s = JSON.parse(localStorage.getItem('noix.settings.v1')); s.composeIn = 'inline'; localStorage.setItem('noix.settings.v1', JSON.stringify(s)); });
await win.reload(); await win.waitForSelector('.mrow');
await win.click('.tbtn[title^="Nytt brev"]');
await win.waitForSelector('.composer');
await win.fill('.addr-input input', 'kalle.persson@exempel.se, ');
await win.fill('.cfield input.plainin', 'Hej från Noixerus');
await win.click('.editor');
await win.keyboard.type('Detta är ett testbrev med åäö.');
await shot('07-skriv');
await win.click('button:has-text("Skicka")');
await win.waitForTimeout(2500);
await shot('08-skickat');
// inställningar
await win.click('.tbtn[title="Inställningar"]');
await win.waitForSelector('.settings');
await shot('09-installningar-teman');
await win.click('.settings nav >> text=Layout & fönster');
await shot('10-installningar-layout');
await win.keyboard.press('Escape');
await win.click('.dhead .iconbtn').catch(() => {});
// MDI: dubbelklick öppnar inre fönster
await theme('pegasus-3', 'z-pegasus');
await win.dblclick('.mrow >> nth=1');
await win.waitForTimeout(1500);
await shot('14-pegasus-brevfonster');
// mobil (som Android)
await theme('noix-ljus', 'z-ljus');
await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(400, 820));
await win.waitForTimeout(1200);
await shot('15-mobil-lista');
await win.click('.mrow >> nth=1');
await win.waitForTimeout(1500);
await shot('16-mobil-brev');
await win.click('.msg-actions button >> nth=0');
await win.click('.mtop .iconbtn >> nth=0');
await win.waitForTimeout(600);
await shot('17-mobil-meny');
console.log('FEL I KONSOLEN:', errors.length ? errors.join('\n') : 'inga');
await app.close();
srv.kill();
process.exit(0);
