// Mäter hur jämnt meddelandelistan skrollar med 200 000 brev (dator- och mobilbredd)
import { _electron as electron } from 'playwright-core';
import { spawn } from 'node:child_process';
const srv = spawn('node', ['test/demo-server.mjs'], { stdio: 'ignore' });
await new Promise((r) => setTimeout(r, 1200));
const app = await electron.launch({ args: ['.', '--no-sandbox', '--user-data-dir=/tmp/noix-ud'] });
const win = await app.firstWindow();
const errors = []; win.on('pageerror', (e) => errors.push(e.message));
const W = Number(process.env.W || 1360);
await app.evaluate(({ BrowserWindow }, w) => BrowserWindow.getAllWindows()[0].setSize(w, 900), W);
await win.evaluate((t) => { const s = JSON.parse(localStorage.getItem('noix.settings.v1') || '{}'); s.theme = t; s.themeLayout = true; localStorage.setItem('noix.settings.v1', JSON.stringify(s)); }, process.env.TH || 'aurora');
await win.reload(); await win.waitForSelector('.mrow', { timeout: 20000 }); await win.waitForTimeout(1500);
const cdp = await win.context().newCDPSession(win);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: Number(process.env.CPU || 6) });
const res = await win.evaluate(async () => {
  const n = window.__noix, base = n.app.rows.slice(0, 20);
  const big = [];
  for (let i = 0; i < 200000; i++) { const b = base[i % base.length]; big.push({ ...b, key: b.key + '#' + i, flags: i % 7 ? ['\\Seen'] : [], date: b.date - i * 60000 }); }
  n.app.rows = big; n.app.messages = big; n.bump();
  await new Promise((r) => setTimeout(r, 500));
  const el = document.querySelector('.vlist');
  const frames = [];
  let last = performance.now();
  for (let f = 0; f < 240; f++) {
    el.scrollTop += 45;
    await new Promise((r) => requestAnimationFrame(r));
    const now = performance.now(); frames.push(now - last); last = now;
  }
  // stora hopp (som att dra i rullisten)
  const jumps = [];
  for (let f = 0; f < 60; f++) { const t0 = performance.now(); el.scrollTop = Math.random() * el.scrollHeight; await new Promise((r) => requestAnimationFrame(r)); jumps.push(performance.now() - t0); }
  frames.sort((a, b) => a - b); jumps.sort((a, b) => a - b);
  const q = (a, p) => a[Math.floor(a.length * p)].toFixed(1);
  return { median: q(frames, 0.5), p95: q(frames, 0.95), max: frames[frames.length - 1].toFixed(1), slow: frames.filter((x) => x > 20).length, jumpMedian: q(jumps, 0.5), jumpP95: q(jumps, 0.95) };
});
console.log(W, JSON.stringify(res));
console.log('FEL:', errors.length ? errors.join('\n') : 'inga');
await app.close(); srv.kill(); process.exit(0);
