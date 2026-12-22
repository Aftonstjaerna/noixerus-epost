// Provar gränssnittet på riktigt (Electron + demoserver) och tar bilder.
// STEG=dator,teman,mobil  UT=/tmp/bilder
import { _electron as electron } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const ut = process.env.UT || '/tmp/bilder'; fs.mkdirSync(ut, { recursive: true });
const steg = (process.env.STEG || 'dator,teman,mobil').split(',');
const srv = spawn('node', ['test/demo-server.mjs'], { stdio: 'ignore' });
const ud = '/tmp/noix-ny'; fs.rmSync(ud, { recursive: true, force: true });
await new Promise((r) => setTimeout(r, 900));
const el = await electron.launch({ args: ['.', '--no-sandbox', '--disable-gpu', '--user-data-dir=' + ud] });
const win = await el.firstWindow();
const fel = [];
win.on('pageerror', (e) => fel.push('SIDFEL ' + e.message));
win.on('console', (m) => { if (m.type() === 'error' && !/Content Security|ERR_|Failed to load/.test(m.text())) fel.push(m.text().slice(0, 300)); });
const size = (w, h) => el.evaluate(({ BrowserWindow }, [w, h]) => BrowserWindow.getAllWindows()[0].setSize(w, h), [w, h]);
const shot = async (n, ms = 350) => { await win.waitForTimeout(ms); await win.screenshot({ path: `${ut}/${n}.png` }); console.log('bild', n); };
const ok = (n, v) => { console.log((v ? '✓ ' : '✗ ') + n); if (!v) fel.push('TEST ' + n); };
const st = (f, a) => win.evaluate(f, a);
const reload = async () => { await win.reload(); await win.waitForSelector('.mrow', { timeout: 15000 }); await win.waitForTimeout(500); };
const setS = async (p) => { await st((p) => { const s = JSON.parse(localStorage.getItem('noix.settings.v1') || '{}'); Object.assign(s, p); localStorage.setItem('noix.settings.v1', JSON.stringify(s)); }, p); await reload(); };
await size(1360, 860);
await win.waitForSelector('.prov');
await st(async () => {
  const srv = (port) => ({ host: '127.0.0.1', port, security: 'none', user: 'testuser' });
  const mk = (id, email, name, color) => ({ id, email, name, color, fromName: 'Noixerus Testsson', type: 'imap', providerId: 'custom', auth: 'password', enabled: true, unified: true, checkMinutes: 5, syncCount: 500, bodyCount: 150, saveSent: true, signature: '', hiddenFolders: [], roleOverrides: {}, incoming: srv(11143), smtp: { ...srv(11025), sameAuth: true }, secretEnc: 'plain:' + JSON.stringify({ pass: 'testpass' }), secret: 'plain:' + JSON.stringify({ pass: 'testpass' }) });
  window.__k = Object.keys(localStorage);
});
await win.click('text=Annan (IMAP)');
const form = async (email, namn, i) => {
  await win.fill('input[placeholder="Förnamn Efternamn"]', 'Noixerus Testsson');
  await win.fill('input[placeholder="namn@exempel.se"]', email);
  await win.fill('input[type=password]', 'testpass');
  const c = win.locator('.dialog .card');
  for (const [k, port] of [[0, '11143'], [1, '11025']]) { await c.nth(k).locator('input[type=text]').nth(0).fill('127.0.0.1'); await c.nth(k).locator('input[type=number]').fill(port); await c.nth(k).locator('select').selectOption('none'); }
  await c.nth(0).locator('input[type=text]').nth(1).fill('testuser');
  await win.fill(`input[placeholder="${email}"]`, namn);
  if (i) await win.locator('.dialog input[type=number]').nth(2).fill('50');
  await win.click('.dfoot .primary');
};
if (steg.includes('dator')) await shot('d0-konto');
await form('test@noixerus.se', 'Skolan');
await win.waitForSelector('.mrow', { timeout: 20000 });
await win.waitForTimeout(2500);

if (steg.includes('dator')) {
  await shot('d1-inkorg');
  await win.click('.mrow >> nth=1'); await shot('d2-brev', 1300);
  ok('brevet får rätt höjd', await st(() => document.querySelector('.msg-body iframe').offsetHeight > 300));
  ok('markeras som läst utan att avsändaren försvinner', await st(() => { const m = window.__noix.app.rows[1]; return m.flags.includes('\\Seen') && m.fromName === 'ICA Kvantum'; }));
  await win.hover('.mrow >> nth=3'); await shot('d3-snabbknappar');
  const n0 = await st(() => window.__noix.app.rows.length);
  await win.locator('.mrow').nth(3).locator('.quick button[title="Ta bort"]').click();
  await shot('d4-angra', 500);
  ok('brev borttaget', await st(() => window.__noix.app.rows.length) === n0 - 1);
  await win.click('.toast button:has-text("Ångra")'); await win.waitForTimeout(1200);
  ok('ångra ger tillbaka brevet', await st(() => window.__noix.app.rows.length) === n0);
  await win.click('.chips button:has-text("Olästa")'); await shot('d5-olasta', 500);
  ok('filtret visar bara olästa (och det öppna)', await st(() => window.__noix.app.rows.filter((m) => m.flags.includes('\\Seen')).length <= 1));
  await win.click('.chips button:has-text("Alla")');
  await win.fill('.searchbox input', 'proven'); await shot('d6-sok', 900);
  ok('sökning ger träffar', await st(() => window.__noix.app.rows.length >= 2));
  await win.keyboard.press('Escape'); await win.waitForTimeout(300);
  await win.click('.mrow >> nth=2'); await win.click('.mrow >> nth=4', { modifiers: ['Shift'] }); await shot('d7-flera');
  await st(() => { const a = window.__noix.app; a.selected = new Set(); a.bumpx = 1; window.__noix.bump(); });
  await win.keyboard.press('Control+,'); await win.waitForSelector('.theme-card'); await shot('d8-teman');
  await win.click('.settings nav >> text=Layout'); await shot('d9-layout');
  await win.click('.dhead .iconbtn');
  await setS({ composeIn: 'inline' });
  await win.click('.compose'); await win.waitForSelector('.composer');
  await win.fill('.addr-input input', 'kalle.persson@exempel.se,');
  await win.fill('.cfield input.plainin', 'Hej från nya Noixerus'); await win.click('.editor'); await win.keyboard.type('Ett testbrev med åäö.');
  await shot('d10-skriv');
  await win.click('.cbar .primary'); await win.waitForSelector('text=Brevet har skickats', { timeout: 8000 }); ok('skicka', true);
  await win.waitForTimeout(800);
  await setS({ threads: true }); await st(() => { const r = window.__noix.app.rows.findIndex((x) => x._thread); return r; });
  const ti = await st(() => window.__noix.app.rows.findIndex((x) => x._thread)); if (ti >= 0) { await win.click(`.mrow >> nth=${ti}`); await shot('d11-trad', 900); }
  await setS({ threads: false, sidebarMode: 'rail' }); await shot('d12-smal');
  await setS({ sidebarMode: 'full', theme: 'noix-mork' }); await win.click('.mrow >> nth=0'); await shot('d13-mork', 900);
}
if (steg.includes('teman')) for (const t of (process.env.TEMAN || 'outlook-2003,outlook-97,eudora-5,hotmail-1998,apple-sonoma,dracula,gen-jul-ljus,gen-halloween-neon,tb-115').split(',')) {
  await setS({ theme: t, themeLayout: true }); await win.click('.mrow >> nth=0').catch(() => {}); await shot('t-' + t, 900);
}
if (steg.includes('mobil')) {
  await size(412, 892);
  await setS({ theme: 'noix-ljus' });
  await shot('m1-lista', 700);
  await win.locator('.vlist').evaluate((e) => { e.scrollTop = 700; }); await win.waitForTimeout(500);
  await win.locator('.vlist').evaluate((e) => { e.scrollTop = 900; }); await shot('m2-skrollad', 600);
  const y = await win.locator('.vlist').evaluate((e) => e.scrollTop);
  await win.locator('.vlist').evaluate((e) => { e.scrollTop -= 60; }); await win.waitForTimeout(500);
  await win.locator('.mrow.mob').nth(9).click(); await win.waitForSelector('.replybar'); await shot('m3-brev', 700);
  await win.click('.mscreen.right [aria-label=Tillbaka]'); await win.waitForTimeout(500);
  ok('listan behåller sin plats efter läsning', Math.abs(await win.locator('.vlist').evaluate((e) => e.scrollTop) - (y - 60)) < 5);
  await win.locator('.vlist').evaluate((e) => { e.scrollTop = 0; }); await win.waitForTimeout(500);
  await win.locator('.mrow.mob').nth(1).click(); await shot('m4-nyhetsbrev', 1100);
  await win.click('.mscreen.right [aria-label=Mer]'); await shot('m5-meny'); await win.mouse.click(200, 60); await win.waitForTimeout(300);
  await win.click('.replybar .pri'); await win.waitForSelector('.mcomposer'); await shot('m6-svara', 700);
  await st(() => { window.__noix.app.composers = []; window.__noix.app.mobileScreen = 'list'; window.__noix.app.openKey = null; window.__noix.bump(); }); await win.waitForTimeout(500);
  await win.click('.bnav button:has-text("Mappar")'); await shot('m7-mappar', 600); await win.mouse.click(395, 400); await win.waitForTimeout(400);
  await win.click('.bnav button:has-text("Olästa")'); await shot('m8-olasta', 600); await win.click('.bnav button:has-text("Inkorg")'); await win.waitForTimeout(400);
  const b = await win.locator('.mrow.mob').nth(1).boundingBox();
  await win.mouse.move(b.x + 80, b.y + 40); await win.mouse.down(); for (let i = 1; i < 12; i++) await win.mouse.move(b.x + 80 + i * 16, b.y + 41); await shot('m9-svep', 200); await win.mouse.up(); await win.waitForTimeout(500);
  await win.click('.mbar [aria-label=Mer]'); await win.click('.msheet >> text=Markera flera'); await win.locator('.mrow.mob').nth(0).click(); await win.locator('.mrow.mob').nth(2).click(); await shot('m10-flera');
  await win.click('[aria-label="Avsluta markering"]');
  await win.click('.mbar [aria-label=Mer]'); await win.click('.msheet >> text=Inställningar'); await shot('m11-installningar'); await win.click('.settings nav >> text=Teman'); await shot('m12-teman', 600);
  await win.click('.dhead .iconbtn >> nth=1');
  for (const t of (process.env.MTEMAN || 'oneui-ljus,oneui-mork,material-bla,ios-ljus,glas-aurora').split(',')) { await setS({ theme: t }); await shot('mt-' + t, 600); }
}
console.log(fel.length ? 'FEL:\n' + [...new Set(fel)].join('\n') : 'INGA FEL');
await el.close(); srv.kill(); process.exit(fel.length ? 1 : 0);
