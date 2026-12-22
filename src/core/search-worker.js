// Bakgrundstråd för sökning. Läser alla brev ur IndexedDB vid start och hålls sedan
// uppdaterad av huvudtråden. Svarar på sökfrågor utan att gränssnittet påverkas.
import { SearchEngine } from './searchengine.js';

const engine = new SearchEngine();
let ready = false;
let latest = 0;

function idb(name) {
  return new Promise((res, rej) => {
    const r = indexedDB.open(name);
    r.onupgradeneeded = () => r.transaction.abort(); // finns inte än: skapa inte en tom
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}

function scan(db, storeName, onValue) {
  return new Promise((res, rej) => {
    if (!db.objectStoreNames.contains(storeName)) return res();
    const t = db.transaction([storeName], 'readonly');
    const c = t.objectStore(storeName).openCursor();
    c.onsuccess = () => {
      const cur = c.result;
      if (!cur) return res();
      onValue(cur.value);
      cur.continue();
    };
    c.onerror = () => rej(c.error);
  });
}

async function load(dbName) {
  const db = await idb(dbName);
  const metas = new Map();
  await scan(db, 'messages', (v) => metas.set(v.key, v));
  postMessage({ type: 'progress', n: 0, total: metas.size });
  let n = 0;
  const batch = [];
  await scan(db, 'texts', (v) => {
    const m = metas.get(v.key);
    if (!m) return;
    batch.push({ ...m, text: v.text });
    metas.delete(v.key);
    if (batch.length >= 500) { engine.upsert(batch.splice(0)); n += 500; if (n % 5000 === 0) postMessage({ type: 'progress', n, total: n + metas.size }); }
  });
  engine.upsert(batch);
  engine.upsert([...metas.values()]);
  db.close();
  ready = true;
  postMessage({ type: 'ready', n: engine.size });
}

self.onmessage = (e) => {
  const d = e.data;
  try {
    if (d.type === 'init') load(d.db).catch((err) => postMessage({ type: 'error', error: String(err && err.message || err) }));
    else if (d.type === 'put') engine.upsert(d.recs);
    else if (d.type === 'del') engine.remove(d.keys);
    else if (d.type === 'ctx') engine.setCtx(d.ctx);
    else if (d.type === 'query') {
      latest = d.id;
      const r = engine.query(d.q, d.scope, d.limit);
      postMessage({ type: 'result', id: d.id, ready, ...r });
      // hitta även ord inne i sammansatta ord när användaren slutat skriva en stund
      if (!r.complete) {
        const id = d.id;
        setTimeout(() => {
          if (latest !== id) return;
          engine.fullScan(d.q, d.scope, d.limit, () => latest !== id, (full) => {
            if (latest === id && full.total !== r.total) postMessage({ type: 'more', id, ready, ...full });
          });
        }, 350);
      }
    }
  } catch (err) {
    if (d.type === 'query') postMessage({ type: 'result', id: d.id, ready, results: [], total: 0, error: String(err && err.message || err) });
  }
};
