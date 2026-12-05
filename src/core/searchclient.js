// Huvudtrådens sida av sökindexet. Använder en Web Worker; om det inte går körs
// samma sökmotor direkt i huvudtråden.
import { SearchEngine } from './searchengine.js';
import { onStoreChange, store } from './store.js';

export const indexState = { ready: false, n: 0, total: 0, mode: 'av' };
const listeners = new Set();
export function onIndexState(fn) { listeners.add(fn); return () => listeners.delete(fn); }
const emit = () => { for (const f of listeners) try { f(indexState); } catch (e) {} };

let worker = null;
let engine = null;
let seq = 0;
const pending = new Map();
const moreCb = new Map();
let lastCtx = null;

function send(msg) {
  if (worker) worker.postMessage(msg);
  else if (engine) {
    if (msg.type === 'put') engine.upsert(msg.recs);
    else if (msg.type === 'del') engine.remove(msg.keys);
    else if (msg.type === 'ctx') engine.setCtx(msg.ctx);
  }
}

async function loadInThread() {
  engine = new SearchEngine();
  indexState.mode = 'huvudtråd';
  const all = await store.allMessages();
  const recs = [];
  for (const m of all) recs.push({ ...m, text: await store.getText(m.key) });
  engine.upsert(recs);
  indexState.ready = true; indexState.n = engine.size; emit();
}

export function startIndex(workerUrl = 'search-worker.js', dbName = 'noixerus-epost') {
  onStoreChange((type, data) => send(type === 'put' ? { type: 'put', recs: data } : { type: 'del', keys: data }));
  try {
    worker = new Worker(workerUrl);
    indexState.mode = 'bakgrundstråd';
    worker.onmessage = (e) => {
      const d = e.data;
      if (d.type === 'result') { const p = pending.get(d.id); if (p) { pending.delete(d.id); p(d); } }
      else if (d.type === 'more') { const f = moreCb.get(d.id); if (f) { moreCb.delete(d.id); f(d); } }
      else if (d.type === 'progress') { indexState.n = d.n; indexState.total = d.total; emit(); }
      else if (d.type === 'ready') { indexState.ready = true; indexState.n = d.n; emit(); }
      else if (d.type === 'error') { console.warn('Sökindex:', d.error); worker.terminate(); worker = null; loadInThread(); }
    };
    worker.onerror = (err) => { console.warn('Sökindex i bakgrundstråd gick inte:', err.message); try { worker.terminate(); } catch (x) {} worker = null; for (const [, p] of pending) p({ results: [], total: 0 }); pending.clear(); loadInThread(); };
    worker.postMessage({ type: 'init', db: dbName });
    if (lastCtx) worker.postMessage({ type: 'ctx', ctx: lastCtx });
  } catch (e) {
    worker = null;
    loadInThread();
  }
}

export function setSearchContext(ctx) { lastCtx = ctx; send({ type: 'ctx', ctx }); }

// onMore anropas senare om en fullständig genomsökning hittar fler brev
export function searchIndex(q, scope, limit = 1500, onMore) {
  if (worker) {
    const id = ++seq;
    moreCb.clear();
    if (onMore) moreCb.set(id, onMore);
    return new Promise((res) => { pending.set(id, res); worker.postMessage({ type: 'query', id, q, scope, limit }); });
  }
  if (engine) {
    const r = engine.query(q, scope, limit);
    if (!r.complete && onMore) { const id = ++seq; const my = id; setTimeout(() => engine.fullScan(q, scope, limit, () => seq !== my, (full) => { if (full.total !== r.total) onMore(full); }), 350); }
    return Promise.resolve({ ...r, ready: indexState.ready });
  }
  return Promise.resolve({ results: [], total: 0, ready: false });
}
