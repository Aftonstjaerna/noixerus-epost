// Sökmotor med ordindex i minnet. Körs i en bakgrundstråd (search-worker.js).
//
// Varje brev blir en normaliserad text (rubriker + hela brödtexten). Alla ord läggs i ett
// ordindex så att en sökning bara behöver titta på de brev som innehåller ett ord som
// börjar med det du skrivit – det går på några millisekunder även med tiotusentals brev.
// Därefter görs en fullständig genomsökning (full = true) som även hittar ord inne i
// sammansatta ord, t.ex. "faktura" i "elfaktura".
import { parseQuery, matches } from './search.js';

export function norm(s) {
  return String(s || '').toLowerCase().replace(/\s+/g, ' ');
}

const TOKEN_RE = /[\p{L}\p{N}]+/gu;
function tokens(s) {
  const out = new Set();
  for (const m of s.matchAll(TOKEN_RE)) { const t = m[0]; if (t.length >= 2 && t.length <= 40) out.add(t); }
  return out;
}

function headOf(m) {
  return norm([m.subject, m.fromName, m.fromAddr, m.toStr, m.ccStr, m.attNames, (m.labels || []).join(' ')].join(' '));
}

// Utdrag runt första träffen i brödtexten (om den inte redan syns i början)
function excerpt(d, words) {
  const body = d.hay.slice(d.headLen + 1);
  let pos = -1;
  for (const w of words) { const i = body.indexOf(w); if (i >= 0 && (pos < 0 || i < pos)) pos = i; }
  if (pos < 120) return null;
  const start = Math.max(0, body.lastIndexOf(' ', pos - 50) + 1);
  return '…' + body.slice(start, start + 200);
}

const now = () => (typeof performance !== 'undefined' ? performance : Date).now();

export class SearchEngine {
  constructor() {
    this.docs = new Map();     // key -> doc {id, m, hay, headLen}
    this.byId = [];            // id -> doc (null när borttagen)
    this.post = new Map();     // ord -> [id, id, ...]
    this.buckets = new Map();  // två första bokstäverna -> Set(ord)
    this.ctx = { accounts: {}, folders: {} };
    this.last = null;
  }

  get size() { return this.docs.size; }

  setCtx(ctx) { this.ctx = ctx || this.ctx; this.last = null; }

  _indexTokens(id, str) {
    for (const t of tokens(str)) {
      let p = this.post.get(t);
      if (!p) {
        p = [];
        this.post.set(t, p);
        const b = t.slice(0, 2);
        let set = this.buckets.get(b);
        if (!set) this.buckets.set(b, (set = new Set()));
        set.add(t);
      }
      if (p[p.length - 1] !== id) p.push(id);
    }
  }

  upsert(recs) {
    for (const r of recs) {
      if (!r || !r.key) continue;
      const { text, ...m } = r;
      const old = this.docs.get(r.key);
      const head = headOf(m);
      let body, newBody = false;
      if (text) { body = norm(text); newBody = !old || old.hay.slice(old.headLen + 1) !== body; }
      else if (old) body = old.hay.slice(old.headLen + 1);
      else { body = norm(m.snippet || ''); newBody = true; }
      const id = old ? old.id : this.byId.length;
      const d = { id, m, hay: head + '\n' + body, headLen: head.length };
      this.docs.set(r.key, d);
      this.byId[id] = d;
      // ordindex: nya ord läggs till (inaktuella poster sorteras bort vid kontrollen)
      if (!old || newBody) this._indexTokens(id, d.hay);
      else if (old.hay.slice(0, old.headLen) !== head) this._indexTokens(id, head);
    }
    this.last = null;
  }

  remove(keys) {
    for (const k of keys) {
      const d = this.docs.get(k);
      if (!d) continue;
      this.docs.delete(k);
      this.byId[d.id] = null;
    }
    this.last = null;
  }

  // Kandidater via ordindexet: brev med ett ord som börjar som sökordet. null = går inte
  _candidates(value) {
    const toks = [...tokens(value)];
    if (!toks.length) return null;
    let best = null;
    for (const t of toks) {
      const set = this.buckets.get(t.slice(0, 2));
      const ids = new Set();
      if (set) for (const w of set) if (w.startsWith(t)) for (const id of this.post.get(w)) ids.add(id);
      if (!best || ids.size < best.size) best = ids;
      if (best.size === 0) break;
    }
    return best;
  }

  // Fullständig genomsökning i små bitar så att nya sökningar inte behöver vänta.
  // isStale() avbryter. Anropar done(resultat) när allt är genomsökt.
  fullScan(q, scope, limit, isStale, done) {
    const t0 = now();
    const terms = parseQuery(q);
    const ctx = { accountName: (m) => this.ctx.accounts[m.accountId] || '', folderName: (m) => this.ctx.folders[m.box] || m.folder };
    const boxes = scope && scope.boxes ? new Set(scope.boxes) : null;
    const excl = scope && scope.exclude ? new Set(scope.exclude) : null;
    const all = [...this.docs.values()];
    const hits = [];
    let i = 0;
    const step = () => {
      if (isStale()) return;
      const end = Math.min(all.length, i + 3000);
      for (; i < end; i++) {
        const d = all[i];
        const m = d.m;
        if (boxes && !boxes.has(m.box)) continue;
        if (excl && excl.has(m.box)) continue;
        if (scope && scope.flag === 'unread' && m.flags.includes('\\Seen')) continue;
        if (scope && scope.flag === 'flagged' && !m.flags.includes('\\Flagged')) continue;
        if (matches(m, terms, ctx, d.hay)) hits.push(d);
      }
      if (i < all.length) { setTimeout(step, 0); return; }
      this.last = { q, scope: JSON.stringify(scope), hits, complete: true };
      done(this._finish(hits, terms, limit, t0, true));
    };
    setTimeout(step, 0);
  }

  _finish(hits, terms, limit, t0, complete) {
    hits.sort((a, b) => b.m.date - a.m.date);
    const words = terms.filter((t) => !t.neg && !t.field && t.value).map((t) => t.value);
    const seen = new Set();
    const out = [];
    for (const d of hits) {
      const id = d.m.msgId ? d.m.accountId + '|' + d.m.msgId : d.m.key;
      if (seen.has(id)) continue;
      seen.add(id);
      if (out.length < limit) {
        const ex = words.length ? excerpt(d, words) : null;
        out.push(ex ? { ...d.m, _excerpt: ex } : d.m);
      }
    }
    return { results: out, total: seen.size, ms: Math.round(now() - t0), indexed: this.docs.size, complete };
  }

  // scope: null = allt, {boxes: [...]}, {flag: 'unread'|'flagged', exclude: [...boxes]}
  query(q, scope = null, limit = 1500, full = false) {
    const t0 = now();
    const terms = parseQuery(q);
    const scopeKey = JSON.stringify(scope);
    const ctx = {
      accountName: (m) => this.ctx.accounts[m.accountId] || '',
      folderName: (m) => this.ctx.folders[m.box] || m.folder,
    };
    const boxes = scope && scope.boxes ? new Set(scope.boxes) : null;
    const excl = scope && scope.exclude ? new Set(scope.exclude) : null;
    const inScope = (m) => !(boxes && !boxes.has(m.box)) && !(excl && excl.has(m.box))
      && !(scope && scope.flag === 'unread' && m.flags.includes('\\Seen'))
      && !(scope && scope.flag === 'flagged' && !m.flags.includes('\\Flagged'));

    // 1. Välj vilka brev som behöver kontrolleras
    let pool = null, usedIndex = false;
    const L = this.last;
    const extends_ = !!(L && L.scope === scopeKey && q.startsWith(L.q) && !/(^|\s)-/.test(q) && (!full || L.complete));
    if (extends_) { pool = L.hits; usedIndex = !L.complete; }
    else if (!full) {
      for (const t of terms) {
        if (t.neg || !t.value || (t.field && !['from', 'to', 'cc', 'subject', 'filename'].includes(t.field))) continue;
        const c = this._candidates(t.value);
        if (!c) continue;
        if (!pool || c.size < pool.size) pool = c;
        usedIndex = true;
      }
      if (pool) pool = [...pool].map((id) => this.byId[id]);
    }
    const iter = pool || this.docs.values();

    // 2. Kontrollera varje kandidat ordentligt
    const hits = [];
    for (const d of iter) {
      if (!d || this.byId[d.id] !== d) continue;
      if (!inScope(d.m)) continue;
      if (matches(d.m, terms, ctx, d.hay)) hits.push(d);
    }
    const complete = full || !usedIndex;
    this.last = { q, scope: scopeKey, hits, complete };

    return this._finish(hits, terms, limit, t0, complete);
  }
}
