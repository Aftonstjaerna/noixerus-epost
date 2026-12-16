// Postmotorn: håller anslutningar, synkar mappar och brev, skickar, flyttar, tar bort.
import { ImapClient, tstr, structureHasAttachment, searchArg } from './imap.js';
import { SmtpClient } from './smtp.js';
import { Pop3Client } from './pop3.js';
import { store, msgKey, boxKey } from './store.js';
import { parseMessage, htmlToText, makeSnippet, buildMessage } from './mime.js';
import { getAccount, getAccounts, getSecret, setSecret, saveAccount, isGmail, autoSavesSent } from './accounts.js';
import { oauthRefresh } from './oauth.js';
import { parseQuery, toImapSearch } from './search.js';
import { platform } from './platform.js';
import { enc, sleep } from './bytes.js';
import PostalMime from 'postal-mime';

const HEADER_FIELDS = 'FROM TO CC SUBJECT DATE MESSAGE-ID IN-REPLY-TO REFERENCES REPLY-TO CONTENT-TYPE X-PRIORITY LIST-UNSUBSCRIBE';

export const ROLES = ['inbox', 'drafts', 'sent', 'archive', 'junk', 'trash', 'all', 'flagged', 'important'];
export const ROLE_NAMES = { inbox: 'Inkorg', drafts: 'Utkast', sent: 'Skickat', archive: 'Arkiv', junk: 'Skräppost', trash: 'Papperskorg', all: 'Alla brev', flagged: 'Stjärnmärkt', important: 'Viktigt' };

const NAME_ROLES = [
  ['sent', /^(sent|sent items|sent mail|sent messages|skickat|skickade|skickade objekt|skickade brev|skickad e-post|gesendet|envoyés|elementos enviados)$/i],
  ['drafts', /^(drafts?|utkast|entwürfe|brouillons|borradores)$/i],
  ['trash', /^(trash|deleted|deleted items|deleted messages|bin|papperskorg|papperskorgen|borttaget|borttagna|borttagna objekt|papierkorb|corbeille|papelera)$/i],
  ['junk', /^(junk|junk e-mail|junk email|spam|bulk mail|skräppost|skräp|skräpost|spam-post)$/i],
  ['archive', /^(archive|archives|arkiv|arkiverat|archiv)$/i],
];

function roleOf(f) {
  if (/^inbox$/i.test(f.path)) return 'inbox';
  const fl = f.flags.map((x) => x.toLowerCase());
  for (const r of ['sent', 'drafts', 'trash', 'junk', 'archive', 'all', 'flagged', 'important']) if (fl.includes('\\' + r)) return r;
  const leaf = f.path.split(f.delimiter || '/').pop();
  for (const [r, re] of NAME_ROLES) if (re.test(leaf)) return r;
  return null;
}

class Emitter {
  constructor() { this.l = new Map(); }
  on(ev, fn) { if (!this.l.has(ev)) this.l.set(ev, new Set()); this.l.get(ev).add(fn); return () => this.l.get(ev).delete(fn); }
  emit(ev, ...a) { const s = this.l.get(ev); if (s) for (const f of s) try { f(...a); } catch (e) { console.error(e); } }
}

export const POP_FOLDERS = [
  { path: 'INBOX', name: 'Inkorg', role: 'inbox' },
  { path: 'Utkast', name: 'Utkast', role: 'drafts' },
  { path: 'Skickat', name: 'Skickat', role: 'sent' },
  { path: 'Arkiv', name: 'Arkiv', role: 'archive' },
  { path: 'Skräppost', name: 'Skräppost', role: 'junk' },
  { path: 'Papperskorg', name: 'Papperskorg', role: 'trash' },
];

const FAST = '#snabb';

class MailService extends Emitter {
  constructor() {
    super();
    this.clients = new Map(); // accId -> Promise<ImapClient>
    this.folders = new Map(); // accId -> [folder]
    this.status = new Map(); // accId -> {state, error, lastSync}
    this.timers = new Map();
    this.locks = new Map();
    this.logs = [];
    this.indexStatus = new Map(); // accId -> {phase, headers, texts, total, complete}
    this.indexing = new Set();
  }

  log(line) {
    this.logs.push(new Date().toISOString().slice(11, 19) + ' ' + line.replace(/(LOGIN \S+ )\S+/, '$1***').replace(/(AUTH(ENTICATE)? \S+ )\S+/i, '$1***'));
    if (this.logs.length > 400) this.logs.splice(0, 100);
  }

  setStatus(id, patch) {
    this.status.set(id, { ...(this.status.get(id) || {}), ...patch });
    this.emit('status', id);
  }

  // Seriekörning per konto så att två synkar inte krockar
  bodyCache = new Map();
  inflight = new Map();

  async lock(id, fn) {
    const prev = this.locks.get(id) || Promise.resolve();
    const p = prev.then(fn, fn);
    this.locks.set(id, p.catch(() => {}));
    return p;
  }

  async credentials(acc, forSmtp = false) {
    const s = getSecret(acc.id);
    if (acc.auth && acc.auth.startsWith('oauth-')) {
      const kind = acc.auth === 'oauth-google' ? 'google' : 'microsoft';
      if (!s.accessToken || !s.expires || s.expires < Date.now()) {
        if (!s.refreshToken) throw new Error('Kontot behöver loggas in igen (OAuth).');
        const client = (globalThis.__noixSettings && globalThis.__noixSettings.oauth && globalThis.__noixSettings.oauth[kind]) || {};
        const t = await oauthRefresh(kind, client, s.refreshToken);
        setSecret(acc.id, t);
        if (t.refreshToken !== s.refreshToken) await saveAccount(acc);
      }
      const t = getSecret(acc.id);
      return { user: acc.incoming.user || acc.email, accessToken: t.accessToken };
    }
    if (forSmtp && acc.smtp && !acc.smtp.sameAuth) return { user: acc.smtp.user, pass: s.smtpPass };
    return { user: forSmtp ? acc.smtp.user || acc.incoming.user || acc.email : acc.incoming.user || acc.email, pass: s.pass };
  }

  async imap(acc, slot = '') {
    const ck = acc.id + slot;
    let p = this.clients.get(ck);
    if (p) {
      try { const c = await p; if (c.connected) return c; } catch (e) {}
    }
    p = (async () => {
      const cred = await this.credentials(acc);
      const c = new ImapClient({ ...acc.incoming, ...cred, log: (l) => this.log(`[${acc.email}] ${l.slice(0, 300)}`) });
      await c.connect();
      return c;
    })();
    this.clients.set(ck, p);
    try { return await p; } catch (e) { this.clients.delete(ck); throw e; }
  }

  async disconnect(id) {
    for (const k of [id, id + FAST]) {
      const p = this.clients.get(k);
      this.clients.delete(k);
      if (p) try { (await p).logout(); } catch (e) {}
    }
  }

  // Kör fn(client) och försök igen en gång med ny anslutning om den gamla dött
  async withImap(acc, fn, slot = '') {
    try {
      return await fn(await this.imap(acc, slot));
    } catch (e) {
      if (e && (e.status === 'NO' || e.status === 'BAD') ) throw e;
      const ck = acc.id + slot;
      const p = this.clients.get(ck); this.clients.delete(ck);
      if (p) try { (await p).logout(); } catch (e2) {}
      return fn(await this.imap(acc, slot));
    }
  }

  // ---------- Mappar ----------
  async loadFolders(acc) {
    if (!this.indexStatus.has(acc.id)) {
      const st = await store.kvGet('index:' + acc.id).catch(() => null);
      if (st) this.indexStatus.set(acc.id, st);
    }
    if (acc.type === 'pop3') {
      const f = POP_FOLDERS.map((x) => ({ ...x, key: acc.id + '|' + x.path, accountId: acc.id, delimiter: '/', flags: [], local: true }));
      this.folders.set(acc.id, f);
      return f;
    }
    let f = await store.getFolders(acc.id);
    if (f.length) this.folders.set(acc.id, f);
    return f;
  }

  getFolders(accId) { return this.folders.get(accId) || []; }

  folderByRole(acc, role) {
    const fs = this.getFolders(acc.id);
    return fs.find((f) => (acc.roleOverrides && acc.roleOverrides[role]) === f.path) || fs.find((f) => f.role === role);
  }

  async syncFolderList(acc) {
    const list = await this.withImap(acc, (c) => c.list());
    const old = new Map(this.getFolders(acc.id).map((f) => [f.path, f]));
    const out = [];
    for (const f of list) {
      const prev = old.get(f.path) || {};
      const leaf = f.path.split(f.delimiter).pop();
      out.push({
        ...prev,
        key: acc.id + '|' + f.path,
        accountId: acc.id,
        path: f.path,
        name: leaf,
        delimiter: f.delimiter,
        flags: f.flags,
        noselect: f.noselect,
        role: roleOf(f),
        depth: f.path.split(f.delimiter).length - 1,
      });
    }
    // Gmails "[Gmail]"-förälder är bara en behållare
    for (const k of old.keys()) if (!out.find((f) => f.path === k)) await store.deleteFolder(acc.id + '|' + k);
    await store.putFolders(out);
    this.folders.set(acc.id, out);
    this.emit('folders', acc.id);
    return out;
  }

  async refreshCounts(acc, paths) {
    const fs = this.getFolders(acc.id);
    const targets = paths ? fs.filter((f) => paths.includes(f.path)) : fs.filter((f) => !f.noselect && !(acc.hiddenFolders || []).includes(f.path));
    await this.withImap(acc, async (c) => {
      for (const f of targets) {
        try {
          const st = await c.status(f.path);
          f.total = st.messages; f.unseen = st.unseen;
        } catch (e) {}
      }
    });
    await store.putFolders(fs);
    this.emit('folders', acc.id);
  }

  // ---------- Synk av brev ----------
  async recordFromFetch(acc, folder, f, uidValidity) {
    let h = {};
    if (f.header) {
      try {
        const hb = new Uint8Array(f.header.length + 4);
        hb.set(f.header); hb.set(enc.encode('\r\n\r\n'), f.header.length);
        h = await PostalMime.parse(hb);
      } catch (e) { h = {}; }
    }
    const ct = (h.headers || []).find((x) => x.key === 'content-type');
    const prio = (h.headers || []).find((x) => x.key === 'x-priority');
    const unsub = (h.headers || []).find((x) => x.key === 'list-unsubscribe');
    const date = h.date ? Date.parse(h.date) : f.internalDate ? Date.parse(f.internalDate) : Date.now();
    const to = h.to || [];
    const cc = h.cc || [];
    const hasAtt = f.bodystructure ? structureHasAttachment(f.bodystructure) : /multipart\/mixed/i.test(ct ? ct.value : '');
    return {
      key: msgKey(acc.id, folder, f.uid),
      box: boxKey(acc.id, folder),
      accountId: acc.id,
      folder,
      uid: f.uid,
      uidValidity,
      subject: h.subject || '',
      fromName: (h.from && h.from.name) || '',
      fromAddr: (h.from && h.from.address) || '',
      to: to.map((a) => ({ name: a.name, address: a.address })),
      cc: cc.map((a) => ({ name: a.name, address: a.address })),
      replyTo: (h.replyTo || []).map((a) => ({ name: a.name, address: a.address })),
      toStr: to.map((a) => (a.name ? a.name + ' ' : '') + (a.address || '')).join(', '),
      ccStr: cc.map((a) => (a.name ? a.name + ' ' : '') + (a.address || '')).join(', '),
      date: isNaN(date) ? Date.now() : date,
      flags: f.flags || [],
      labels: (f.labels || []).filter((l) => !/^\\(Inbox|Sent|Draft|Important|Starred)$/i.test(l)),
      gmLabels: f.labels || [],
      thrid: f.thrid || null,
      size: f.size || 0,
      hasAtt,
      msgId: h.messageId || '',
      inReplyTo: h.inReplyTo || '',
      references: h.references || '',
      priority: prio && /^\s*[12]/.test(prio.value) ? 'high' : '',
      unsubscribe: unsub ? unsub.value : '',
      snippet: '',
      text: '',
      attNames: '',
      bodyState: 0, // 0 = inte hämtad, 1 = hämtad
    };
  }

  fetchItems(acc) {
    return `UID FLAGS RFC822.SIZE INTERNALDATE BODYSTRUCTURE BODY.PEEK[HEADER.FIELDS (${HEADER_FIELDS})]` + (isGmail(acc) ? ' X-GM-LABELS X-GM-THRID' : '');
  }

  async syncBox(acc, path, opts = {}) {
    if (acc.type === 'pop3') return path === 'INBOX' ? this.syncPop(acc) : null;
    return this.lock(acc.id, async () => {
      this.setStatus(acc.id, { state: 'sync', folder: path });
      try {
        const res = await this.withImap(acc, async (c) => {
          const info = await c.select(path);
          let cached = await store.getBox(acc.id, path);
          if (cached.length && cached[0].uidValidity !== info.uidValidity) {
            await store.clearBox(acc.id, path);
            cached = [];
          }
          const known = new Map(cached.map((m) => [m.uid, m]));
          const maxUid = cached.reduce((n, m) => Math.max(n, m.uid), 0);
          const limit = opts.count || acc.syncCount || 500;
          let fresh = [];
          if (info.exists > 0) {
            if (!cached.length) {
              const from = Math.max(1, info.exists - limit + 1);
              fresh = await c.fetch(`${from}:*`, this.fetchItems(acc), false);
            } else {
              if (!info.uidNext || info.uidNext > maxUid + 1) {
                fresh = (await c.fetch(`${maxUid + 1}:*`, this.fetchItems(acc))).filter((f) => f.uid > maxUid);
              }
            }
          }
          this.log(`[${acc.email}] ${path}: lokalt högsta uid ${maxUid}, serverns UIDNEXT ${info.uidNext}, nya ${fresh.length}`);
          // flaggor + borttagna för de cachade
          const updates = [];
          const removed = [];
          if (cached.length) {
            // vid vanlig koll räcker de 1500 senaste; vid fullständig synk (opts.full) kontrolleras allt
            const sortedUids = cached.map((m) => m.uid).sort((a, b) => b - a);
            // Gmail är snällt: bara de 300 senaste kontrolleras, och ingen full genomgång
            const gm = isGmail(acc);
            const minUid = opts.full && !gm ? sortedUids[sortedUids.length - 1] : sortedUids[Math.min(sortedUids.length, gm ? 300 : 1500) - 1];
            const fl = info.exists ? await c.fetch(`${minUid}:${maxUid}`, 'UID FLAGS' + (isGmail(acc) ? ' X-GM-LABELS' : '')) : [];
            const seen = new Set();
            for (const f of fl) {
              seen.add(f.uid);
              const m = known.get(f.uid);
              if (!m) continue;
              const nf = f.flags || [];
              const nl = f.labels ? f.labels.filter((l) => !/^\\(Inbox|Sent|Draft|Important|Starred)$/i.test(l)) : m.labels;
              if (nf.join() !== m.flags.join() || (f.labels && nl.join() !== (m.labels || []).join())) {
                updates.push({ ...m, flags: nf, labels: nl, gmLabels: f.labels || m.gmLabels });
              }
            }
            for (const m of cached) if (m.uid >= minUid && !seen.has(m.uid)) removed.push(m.key);
          }
          const records = [];
          for (const f of fresh) if (f.uid && !known.has(f.uid)) records.push(await this.recordFromFetch(acc, path, f, info.uidValidity));
          await store.putMessages([...records, ...updates]);
          await store.deleteMessages(removed);
          // räkna olästa
          const fobj = this.getFolders(acc.id).find((x) => x.path === path);
          if (fobj) {
            const all = await store.getBox(acc.id, path);
            fobj.total = info.exists;
            fobj.unseen = all.filter((m) => !m.flags.includes('\\Seen')).length;
            fobj.lastSync = Date.now();
            await store.putFolders([fobj]);
          }
          return { added: records, changed: updates.length + removed.length };
        });
        this.setStatus(acc.id, { state: 'ok', error: null, lastSync: Date.now(), folder: null });
        if (res.added.length || res.changed) this.emit('messages', acc.id, path);
        if (res.added.length) store.addContacts(res.added.map((m) => ({ name: m.fromName, address: m.fromAddr }))).catch(() => {});
        // hämta texter i bakgrunden
        if (opts.bodies !== false) this.fetchBodies(acc, path).catch((e) => this.log('Kropp: ' + e.message));
        return res;
      } catch (e) {
        this.setStatus(acc.id, { state: 'error', error: e.message, folder: null });
        throw e;
      }
    });
  }

  // Hämtar hela brev för de senaste (för förhandsvisning och fritextsökning)
  async fetchBodies(acc, path) {
    const all = (await store.getBox(acc.id, path)).sort((a, b) => b.date - a.date);
    const maxSize = (globalThis.__noixSettings && globalThis.__noixSettings.maxBodyKB || 600) * 1024;
    const gm = isGmail(acc);
    const todo = all.filter((m) => !m.bodyState && m.size < maxSize).slice(0, gm ? 30 : (acc.bodyCount || 150));
    const step = gm ? 5 : 15;
    for (let i = 0; i < todo.length; i += step) {
      if (gm && i > 0) await new Promise((r) => setTimeout(r, 3000));
      const batch = todo.slice(i, i + step);
      const got = await this.lock(acc.id, () => this.withImap(acc, async (c) => {
        await c.select(path);
        return c.fetch(batch.map((m) => m.uid).join(','), 'UID BODY.PEEK[]');
      }));
      const upd = [];
      for (const f of got) {
        const m = batch.find((x) => x.uid === f.uid);
        if (!m || !f.source) continue;
        await store.putBody(m.key, f.source);
        upd.push(await this.enrich(m, f.source));
      }
      await store.putMessages(upd);
      if (upd.length) this.emit('bodies', acc.id, path);
    }
  }

  async enrich(m, raw, partial, parsed) {
    try {
      const p = parsed || await parseMessage(raw);
      const text = p.text || htmlToText(p.html);
      m.snippet = makeSnippet(text);
      m.text = text.slice(0, 60000);
      const atts = (p.attachments || []).filter((a) => a.disposition === 'attachment' || (a.filename && !a.contentId) || (a.filename && !/^image\//.test(a.mimeType)));
      m.attNames = atts.map((a) => a.filename).join(' ');
      if (atts.length) m.hasAtt = true;
    } catch (e) {}
    m.bodyState = 1;
    return m;
  }

  // Hämtar råbrevet (minne → lokal databas → server) och tolkar det.
  // Brev hämtas över en egen snabb anslutning så att de aldrig behöver vänta på synk/indexering.
  cachedMessage(key) {
    const c = this.bodyCache.get(key);
    if (!c || c.then) return null;
    this.bodyCache.delete(key); this.bodyCache.set(key, c); // LRU
    return c;
  }

  _cache(key, val) {
    this.bodyCache.set(key, val);
    while (this.bodyCache.size > 60) this.bodyCache.delete(this.bodyCache.keys().next().value);
  }

  openMessage(m) {
    const hit = this.bodyCache.get(m.key);
    if (hit) return hit.then ? hit : Promise.resolve(hit);
    const p = (async () => {
      let raw = await store.getBody(m.key);
      if (!raw) {
        await this.loadBodies([m], true);
        raw = await store.getBody(m.key);
        if (!raw) throw new Error('Kunde inte hämta brevet – det kan ha flyttats eller tagits bort.');
      }
      const parsed = await parseMessage(raw);
      const out = { raw, parsed };
      this._cache(m.key, out);
      return out;
    })();
    this.bodyCache.set(m.key, p);
    p.catch(() => { if (this.bodyCache.get(m.key) === p) this.bodyCache.delete(m.key); });
    return p;
  }

  // Hämtar flera brev i ett enda FETCH per mapp och sparar dem lokalt
  async loadBodies(msgs, urgent) {
    const have = await store.hasBodies(msgs.map((m) => m.key));
    const need = msgs.filter((m) => !have.has(m.key) && !this.inflight.has(m.key));
    const waits = msgs.filter((m) => this.inflight.has(m.key)).map((m) => this.inflight.get(m.key));
    for (const g of this.groupByBox(need)) {
      if (g.acc.type === 'pop3') continue;
      const byUid = new Map(g.msgs.map((m) => [Number(m.uid), m]));
      const run = () => this.lock(g.acc.id + FAST, () => this.withImap(g.acc, async (c) => {
        await c.select(g.folder, true);
        const got = await c.fetch([...byUid.keys()].join(','), 'UID BODY.PEEK[]');
        const upd = [];
        for (const f of got) {
          const m = byUid.get(Number(f.uid));
          if (!m || !f.source) continue;
          await store.putBody(m.key, f.source);
          if (m.bodyState !== 1) {
            const parsed = await parseMessage(f.source).catch(() => null);
            const u = await this.enrich({ ...m }, f.source, false, parsed);
            upd.push(u); Object.assign(m, { snippet: u.snippet, hasAtt: u.hasAtt, attNames: u.attNames, bodyState: 1 });
            if (parsed && !this.bodyCache.has(m.key)) this._cache(m.key, { raw: f.source, parsed });
          }
        }
        if (upd.length) await store.putMessages(upd);
      }, FAST));
      const p = run();
      for (const m of g.msgs) this.inflight.set(m.key, p);
      p.finally(() => { for (const m of g.msgs) if (this.inflight.get(m.key) === p) this.inflight.delete(m.key); }).catch(() => {});
      waits.push(p);
    }
    if (urgent) await Promise.all(waits);
    else await Promise.allSettled(waits);
  }

  // Förhämtar och förtolkar brev runt det man läser, så nästa/föregående öppnas direkt
  prefetch(msgs) {
    const list = msgs.filter((m) => m && !this.bodyCache.has(m.key) && (!m.size || m.size < 3_000_000));
    if (!list.length) return;
    this.loadBodies(list, false).then(() => {
      for (const m of list) this.openMessage(m).catch(() => {});
    }).catch(() => {});
  }

  // ---------- Åtgärder ----------
  groupByBox(msgs) {
    const g = new Map();
    for (const m of msgs) {
      const k = m.accountId + '\u0001' + m.folder;
      if (!g.has(k)) g.set(k, { acc: getAccount(m.accountId), folder: m.folder, msgs: [] });
      g.get(k).msgs.push(m);
    }
    return [...g.values()].filter((x) => x.acc);
  }

  async setFlag(msgs, flag, on) {
    // Uppdatera lokalt direkt. Olästa räknas om med en differens i stället för att läsa hela mappen.
    const delta = new Map();
    const upd = msgs.map((m) => {
      const had = m.flags.includes(flag);
      if (flag === '\\Seen' && had !== on) {
        const k = m.accountId + '\n' + m.folder;
        delta.set(k, (delta.get(k) || 0) + (on ? -1 : 1));
      }
      return { ...m, flags: on ? [...new Set([...m.flags, flag])] : m.flags.filter((f) => f !== flag) };
    });
    await store.putMessages(upd);
    msgs.forEach((m, i) => (m.flags = upd[i].flags));
    this.emit('flags');
    for (const [k, d] of delta) {
      const [accId, folder] = k.split('\n');
      const f = this.getFolders(accId).find((x) => x.path === folder);
      if (f) f.unseen = Math.max(0, (f.unseen || 0) + d);
    }
    if (delta.size) this.emit('folders');
    // Servern skrivs över en egen snabb anslutning, så att den inte väntar på synk
    for (const g of this.groupByBox(msgs)) {
      if (g.acc.type === 'pop3') continue;
      this.lock(g.acc.id + FAST, () => this.withImap(g.acc, async (c) => {
        await c.select(g.folder);
        await c.store(g.msgs.map((m) => m.uid), on ? '+FLAGS' : '-FLAGS', [flag]);
      }, FAST)).catch((e) => this.emit('error', 'Kunde inte ändra flagga: ' + e.message));
    }
  }

  async updateUnseenCounts(msgs) {
    for (const g of this.groupByBox(msgs)) {
      const f = this.getFolders(g.acc.id).find((x) => x.path === g.folder);
      if (!f) continue;
      const all = await store.getBox(g.acc.id, g.folder);
      f.unseen = all.filter((m) => !m.flags.includes('\\Seen')).length;
    }
    this.emit('folders');
  }

  async setLabels(msgs, add, remove) {
    for (const g of this.groupByBox(msgs)) {
      if (!isGmail(g.acc)) continue;
      await this.lock(g.acc.id, () => this.withImap(g.acc, async (c) => {
        await c.select(g.folder);
        if (add.length) await c.storeLabels(g.msgs.map((m) => m.uid), '+', add);
        if (remove.length) await c.storeLabels(g.msgs.map((m) => m.uid), '-', remove);
      }));
      const upd = g.msgs.map((m) => ({ ...m, labels: [...new Set([...(m.labels || []), ...add])].filter((l) => !remove.includes(l)) }));
      await store.putMessages(upd);
    }
    this.emit('messages');
  }

  // Flytta till mapp (dest = sökväg i samma konto, eller roll som 'trash')
  async move(msgs, dest, opts = {}) {
    for (const g of this.groupByBox(msgs)) {
      let target = dest;
      if (ROLES.includes(dest)) {
        const f = this.folderByRole(g.acc, dest);
        if (!f) {
          if (dest === 'archive' && isGmail(g.acc)) { await this.gmailArchive(g); continue; }
          throw new Error(`Kontot ${g.acc.email} saknar mappen ${ROLE_NAMES[dest]}.`);
        }
        target = f.path;
      }
      if (target === g.folder) continue;
      if (g.acc.type === 'pop3') {
        const bodies = [], texts = [];
        for (const m of g.msgs) { bodies.push(await store.getBody(m.key).catch(() => null)); texts.push(await store.getText(m.key).catch(() => '')); }
        await store.deleteMessages(g.msgs.map((m) => m.key));
        const moved = g.msgs.map((m, i) => ({ ...m, text: texts[i] || undefined, folder: target, box: boxKey(g.acc.id, target), key: msgKey(g.acc.id, target, m.uid) }));
        await store.putMessages(moved);
        for (let i = 0; i < moved.length; i++) if (bodies[i]) await store.putBody(moved[i].key, bodies[i]);
        this.emit('messages', g.acc.id, g.folder);
        continue;
      }
      await store.deleteMessages(g.msgs.map((m) => m.key));
      this.emit('messages', g.acc.id, g.folder);
      await this.lock(g.acc.id, () => this.withImap(g.acc, async (c) => {
        await c.select(g.folder);
        await c.move(g.msgs.map((m) => m.uid), target);
      })).catch((e) => { this.emit('error', 'Kunde inte flytta: ' + e.message); this.syncBox(g.acc, g.folder).catch(() => {}); });
      this.syncBox(g.acc, target, { bodies: false }).catch(() => {});
    }
    this.updateUnseenCounts(msgs);
  }

  async gmailArchive(g) {
    await store.deleteMessages(g.msgs.map((m) => m.key));
    await this.lock(g.acc.id, () => this.withImap(g.acc, async (c) => {
      await c.select(g.folder);
      await c.store(g.msgs.map((m) => m.uid), '+FLAGS', ['\\Deleted']);
      await c.expunge(g.msgs.map((m) => m.uid));
    }));
  }

  async copy(msgs, dest) {
    for (const g of this.groupByBox(msgs)) {
      if (g.acc.type === 'pop3') continue;
      await this.lock(g.acc.id, () => this.withImap(g.acc, async (c) => {
        await c.select(g.folder);
        await c.copy(g.msgs.map((m) => m.uid), dest);
      }));
      this.syncBox(g.acc, dest, { bodies: false }).catch(() => {});
    }
  }

  // Ta bort: flytta till papperskorgen, eller radera för gott om de redan ligger där
  async remove(msgs, permanent = false) {
    for (const g of this.groupByBox(msgs)) {
      const trash = this.folderByRole(g.acc, 'trash');
      if (!permanent && trash && trash.path !== g.folder) { await this.move(g.msgs, trash.path); continue; }
      await store.deleteMessages(g.msgs.map((m) => m.key));
      if (g.acc.type === 'pop3') {
        if (g.acc.deleteOnServerWhenDeleted) await this.popDelete(g.acc, g.msgs.map((m) => m.popUid || m.uid));
        continue;
      }
      await this.lock(g.acc.id, () => this.withImap(g.acc, async (c) => {
        await c.select(g.folder);
        await c.store(g.msgs.map((m) => m.uid), '+FLAGS', ['\\Deleted']);
        await c.expunge(g.msgs.map((m) => m.uid));
      })).catch((e) => this.emit('error', 'Kunde inte ta bort: ' + e.message));
    }
    this.emit('messages');
    this.updateUnseenCounts(msgs);
  }

  async emptyFolder(acc, path) {
    const all = await store.getBox(acc.id, path);
    await store.clearBox(acc.id, path);
    if (acc.type !== 'pop3') {
      await this.lock(acc.id, () => this.withImap(acc, async (c) => {
        const info = await c.select(path);
        if (info.exists) {
          await c.cmd(['STORE 1:* +FLAGS.SILENT (\\Deleted)']);
          await c.expunge();
        }
      }));
    }
    this.emit('messages', acc.id, path);
    return all.length;
  }

  async markFolderRead(acc, path) {
    const all = (await store.getBox(acc.id, path)).filter((m) => !m.flags.includes('\\Seen'));
    await this.setFlag(all, '\\Seen', true);
    if (acc.type !== 'pop3') {
      await this.lock(acc.id, () => this.withImap(acc, async (c) => {
        await c.select(path);
        const uids = await c.search(['UNSEEN']);
        await c.store(uids, '+FLAGS', ['\\Seen']);
      })).catch(() => {});
    }
  }

  async createFolder(acc, path) {
    await this.lock(acc.id, () => this.withImap(acc, (c) => c.create(path)));
    await this.syncFolderList(acc);
  }
  async renameFolder(acc, from, to) {
    await this.lock(acc.id, () => this.withImap(acc, (c) => c.rename(from, to)));
    await store.clearBox(acc.id, from);
    await this.syncFolderList(acc);
  }
  async deleteFolder(acc, path) {
    await this.lock(acc.id, () => this.withImap(acc, (c) => c.deleteMailbox(path)));
    await store.clearBox(acc.id, path);
    await this.syncFolderList(acc);
  }

  // ---------- Sökning på servern ----------
  async serverSearch(acc, path, query) {
    const terms = parseQuery(query);
    return this.lock(acc.id, () => this.withImap(acc, async (c) => {
      const info = await c.select(path, true);
      let uids;
      if (isGmail(acc) && c.caps.has('X-GM-EXT-1')) {
        uids = await c.search(['X-GM-RAW ', searchArg(query)]);
      } else {
        uids = await c.search(toImapSearch(terms, (v) => searchArg(v)));
      }
      uids = uids.sort((a, b) => b - a).slice(0, 300);
      if (!uids.length) return [];
      const cached = new Map((await store.getBox(acc.id, path)).map((m) => [m.uid, m]));
      const missing = uids.filter((u) => !cached.has(u));
      const recs = [];
      if (missing.length) {
        const got = await c.fetch(missing.join(','), this.fetchItems(acc));
        for (const f of got) recs.push(await this.recordFromFetch(acc, path, f, info.uidValidity));
        await store.putMessages(recs);
      }
      c.selected = null; // EXAMINE -> nästa gång SELECT igen
      return uids.map((u) => cached.get(u) || recs.find((r) => r.uid === u)).filter(Boolean);
    }));
  }

  // ---------- POP3 ----------
  async popClient(acc) {
    const cred = await this.credentials(acc);
    const c = new Pop3Client({ ...acc.incoming, ...cred, log: (l) => this.log(`[${acc.email}] ${l.slice(0, 200)}`) });
    await c.connect();
    return c;
  }

  async syncPop(acc) {
    return this.lock(acc.id, async () => {
      this.setStatus(acc.id, { state: 'sync', folder: 'INBOX' });
      let c;
      try {
        c = await this.popClient(acc);
        const list = await c.uidl();
        const known = new Set((await store.kvGet('pop:' + acc.id)) || []);
        const fresh = list.filter((x) => !known.has(x.uid));
        const first = known.size === 0;
        const toGet = first ? fresh.slice(-(acc.syncCount || 300)) : fresh;
        const added = [];
        for (const it of toGet) {
          const raw = await c.retr(it.num);
          const p = await parseMessage(raw);
          const localUid = 'p' + it.uid.replace(/[^A-Za-z0-9._-]/g, '_');
          const m = {
            key: msgKey(acc.id, 'INBOX', localUid), box: boxKey(acc.id, 'INBOX'), accountId: acc.id, folder: 'INBOX',
            uid: localUid, popUid: it.uid, uidValidity: 1,
            subject: p.subject || '', fromName: (p.from && p.from.name) || '', fromAddr: (p.from && p.from.address) || '',
            to: (p.to || []).map((a) => ({ name: a.name, address: a.address })), cc: (p.cc || []).map((a) => ({ name: a.name, address: a.address })),
            replyTo: (p.replyTo || []).map((a) => ({ name: a.name, address: a.address })),
            toStr: (p.to || []).map((a) => (a.name || '') + ' ' + a.address).join(', '), ccStr: (p.cc || []).map((a) => (a.name || '') + ' ' + a.address).join(', '),
            date: p.date ? Date.parse(p.date) || Date.now() : Date.now(), flags: [], labels: [], size: raw.length,
            hasAtt: false, msgId: p.messageId || '', inReplyTo: p.inReplyTo || '', references: p.references || '',
          };
          await store.putBody(m.key, raw);
          await this.enrich(m, raw);
          added.push(m);
          known.add(it.uid);
          if (!acc.leaveOnServer) await c.dele(it.num);
        }
        // markera även de som hoppades över vid första synk som kända
        for (const it of fresh) known.add(it.uid);
        await store.putMessages(added);
        await store.kvSet('pop:' + acc.id, [...known]);
        await c.quit();
        const f = this.getFolders(acc.id).find((x) => x.path === 'INBOX');
        if (f) f.unseen = (await store.getBox(acc.id, 'INBOX')).filter((m) => !m.flags.includes('\\Seen')).length;
        this.setStatus(acc.id, { state: 'ok', error: null, lastSync: Date.now(), folder: null });
        if (added.length) { this.emit('messages', acc.id, 'INBOX'); store.addContacts(added.map((m) => ({ name: m.fromName, address: m.fromAddr }))).catch(() => {}); }
        return { added, changed: 0 };
      } catch (e) {
        if (c) c.quit();
        this.setStatus(acc.id, { state: 'error', error: e.message, folder: null });
        throw e;
      }
    });
  }

  async popDelete(acc, popUids) {
    const c = await this.popClient(acc);
    try {
      const list = await c.uidl();
      for (const it of list) if (popUids.includes(it.uid)) await c.dele(it.num);
    } finally { await c.quit(); }
  }

  // ---------- Skicka ----------
  async send(acc, msg) {
    const cred = await this.credentials(acc, true);
    const from = { name: acc.fromName || '', address: acc.email };
    const built = buildMessage({ ...msg, from });
    const rcpt = [...(msg.to || []), ...(msg.cc || []), ...(msg.bcc || [])].map((a) => a.address);
    if (!rcpt.length) throw new Error('Ange minst en mottagare.');
    const s = new SmtpClient({ ...acc.smtp, ...cred, log: (l) => this.log(`[smtp ${acc.email}] ${l.slice(0, 200)}`) });
    await s.connect();
    try { await s.send(acc.email, rcpt, built.raw); } finally { s.quit(); }
    store.addContacts([...(msg.to || []), ...(msg.cc || []), ...(msg.bcc || [])]).catch(() => {});
    // kopia i Skickat
    if (acc.saveSent !== false && !autoSavesSent(acc)) {
      const withBcc = buildMessage({ ...msg, from, includeBcc: true, messageId: built.messageId });
      if (acc.type === 'pop3') {
        const uid = 'l' + Date.now();
        const m = await this.localRecord(acc, 'Skickat', uid, withBcc.raw, ['\\Seen']);
        await store.putMessages([m]);
      } else {
        const sent = this.folderByRole(acc, 'sent');
        if (sent) {
          await this.lock(acc.id, () => this.withImap(acc, (c) => c.append(sent.path, withBcc.raw, ['\\Seen']))).catch((e) => this.emit('error', 'Brevet skickades men kunde inte sparas i Skickat: ' + e.message));
          this.syncBox(acc, sent.path, { bodies: false }).catch(() => {});
        }
      }
    }
    // markera originalet som besvarat
    if (msg.answeredKey) {
      const orig = await store.getMessage(msg.answeredKey);
      if (orig) this.setFlag([orig], msg.forwarded ? '$Forwarded' : '\\Answered', true).catch(() => {});
    }
    this.emit('sent', acc.id);
    return built.messageId;
  }

  async localRecord(acc, folder, uid, raw, flags) {
    const p = await parseMessage(raw);
    const m = {
      key: msgKey(acc.id, folder, uid), box: boxKey(acc.id, folder), accountId: acc.id, folder, uid, uidValidity: 1,
      subject: p.subject || '', fromName: (p.from && p.from.name) || '', fromAddr: (p.from && p.from.address) || '',
      to: (p.to || []).map((a) => ({ name: a.name, address: a.address })), cc: (p.cc || []).map((a) => ({ name: a.name, address: a.address })),
      toStr: (p.to || []).map((a) => (a.name || '') + ' ' + a.address).join(', '), ccStr: '',
      date: Date.now(), flags, labels: [], size: raw.length, hasAtt: false, msgId: p.messageId || '',
    };
    await store.putBody(m.key, raw);
    return this.enrich(m, raw);
  }

  // Spara utkast. Returnerar {key} så att nästa sparning kan ersätta det.
  async saveDraft(acc, msg, oldKey) {
    const from = { name: acc.fromName || '', address: acc.email };
    const built = buildMessage({ ...msg, from, includeBcc: true });
    if (oldKey) {
      const old = await store.getMessage(oldKey);
      if (old) await this.remove([old], true).catch(() => {});
    }
    if (acc.type === 'pop3') {
      const m = await this.localRecord(acc, 'Utkast', 'd' + Date.now(), built.raw, ['\\Seen', '\\Draft']);
      await store.putMessages([m]);
      this.emit('messages', acc.id, 'Utkast');
      return m.key;
    }
    const drafts = this.folderByRole(acc, 'drafts');
    if (!drafts) throw new Error('Hittar ingen utkastmapp för ' + acc.email);
    const r = await this.lock(acc.id, () => this.withImap(acc, (c) => c.append(drafts.path, built.raw, ['\\Seen', '\\Draft'])));
    await this.syncBox(acc, drafts.path, { bodies: false }).catch(() => {});
    return r && r.uid ? msgKey(acc.id, drafts.path, r.uid) : null;
  }

  // ---------- Fullständig indexering: ladda ner rubriker och text för ALLA brev ----------
  indexFolders(acc) {
    const fs = this.getFolders(acc.id).filter((f) => !f.noselect && !(acc.hiddenFolders || []).includes(f.path));
    if (isGmail(acc)) {
      // i Gmail finns allt i "Alla brev"; papperskorg och skräppost ligger utanför
      const pick = fs.filter((f) => ['all', 'trash', 'junk', 'inbox', 'sent'].includes(f.role));
      return pick.length ? pick : fs;
    }
    return fs;
  }

  setIndex(acc, patch) {
    this.indexStatus.set(acc.id, { ...(this.indexStatus.get(acc.id) || {}), ...patch });
    this.emit('index', acc.id);
  }

  async indexAccount(acc) {
    if (!acc.enabled || acc.type === 'pop3' || this.indexing.has(acc.id)) return;
    if (globalThis.__noixSettings && globalThis.__noixSettings.indexAll === false) { this.setIndex(acc, { complete: false, phase: 'av' }); return; }
    this.indexing.add(acc.id);
    const pause = () => sleep(40);
    let headers = 0, texts = 0, totalMsgs = 0;
    try {
      const folders = this.indexFolders(acc);
      this.setIndex(acc, { phase: 'rubriker', complete: false, folders: folders.length, headers, texts });
      for (const f of folders) {
        // 1. rubriker för alla äldre brev
        const cached = await store.getBox(acc.id, f.path);
        const have = new Set(cached.map((m) => m.uid));
        const minUid = cached.reduce((n, m) => Math.min(n, m.uid), Infinity);
        const { uids, uidValidity, exists } = await this.lock(acc.id, () => this.withImap(acc, async (c) => {
          const info = await c.select(f.path);
          if (!info.exists) return { uids: [], uidValidity: info.uidValidity, exists: 0 };
          if (minUid <= 1) return { uids: [], uidValidity: info.uidValidity, exists: info.exists };
          const u = await c.search([minUid === Infinity ? 'ALL' : `UID 1:${minUid - 1}`]).catch(() => []);
          return { uids: u, uidValidity: info.uidValidity, exists: info.exists };
        }));
        totalMsgs += exists;
        if (cached.length && cached[0].uidValidity !== uidValidity) continue; // vanlig synk tar hand om det
        const missing = uids.filter((u) => !have.has(u)).sort((a, b) => b - a);
        for (let i = 0; i < missing.length; i += 300) {
          const chunk = missing.slice(i, i + 300);
          const got = await this.lock(acc.id, () => this.withImap(acc, async (c) => {
            await c.select(f.path);
            return c.fetch(chunk.join(','), this.fetchItems(acc));
          }));
          const recs = [];
          for (const x of got) if (x.uid) recs.push(await this.recordFromFetch(acc, f.path, x, uidValidity));
          await store.putMessages(recs);
          headers += recs.length;
          this.setIndex(acc, { headers, total: totalMsgs });
          this.emit('messages', acc.id, f.path);
          await pause();
        }
      }
      // 2. brödtext för alla brev som saknar den
      this.setIndex(acc, { phase: 'text', total: totalMsgs });
      for (const f of folders) {
        const todo = (await store.getBox(acc.id, f.path)).filter((m) => !m.bodyState).sort((a, b) => b.date - a.date);
        for (let i = 0; i < todo.length; i += 25) {
          const batch = todo.slice(i, i + 25);
          const got = await this.lock(acc.id, () => this.withImap(acc, async (c) => {
            await c.select(f.path);
            return c.fetch(batch.map((m) => m.uid).join(','), 'UID BODY.PEEK[]<0.262144>');
          })).catch(() => []);
          const upd = [];
          for (const x of got) {
            const m = batch.find((y) => y.uid === x.uid);
            if (!m || !x.source) continue;
            upd.push(await this.enrich({ ...m }, x.source, x.source.length < (m.size || 0)));
          }
          // brev som inte gick att hämta markeras så att de inte försöks igen hela tiden
          for (const m of batch) if (!upd.find((u) => u.key === m.key)) upd.push({ ...m, bodyState: 2 });
          await store.putMessages(upd);
          texts += upd.length;
          this.setIndex(acc, { texts });
          await pause();
        }
      }
      this.setIndex(acc, { phase: 'klart', complete: true, finished: Date.now() });
      store.kvSet('index:' + acc.id, this.indexStatus.get(acc.id)).catch(() => {});
    } catch (e) {
      this.log(`[${acc.email}] Indexering avbröts: ${e.message}`);
      this.setIndex(acc, { phase: 'fel', error: e.message });
    } finally {
      this.indexing.delete(acc.id);
    }
  }

  // ---------- Bakgrundskoll ----------
  async fullSync(acc, { notify = false, manual = false } = {}) {
    if (!acc.enabled) return;
    if (isGmail(acc) && !manual) {
      const st = this.status.get(acc.id);
      if (st && st.lastSync && Date.now() - st.lastSync < 15 * 60e3) return;
    }
    try {
      if (acc.type === 'pop3') {
        await this.loadFolders(acc);
        const r = await this.syncPop(acc);
        if (notify) this.notifyNew(acc, r.added);
        return;
      }
      if (!this.getFolders(acc.id).length) await this.loadFolders(acc);
      if (!this.getFolders(acc.id).length || !this._listed?.has(acc.id)) {
        await this.syncFolderList(acc);
        (this._listed ||= new Set()).add(acc.id);
        this.refreshCounts(acc).catch(() => {});
      }
      const inbox = this.folderByRole(acc, 'inbox');
      if (inbox) {
        const r = await this.syncBox(acc, inbox.path, { full: !this._fullDone?.has(acc.id) });
        (this._fullDone ||= new Set()).add(acc.id);
        if (notify) this.notifyNew(acc, r.added);
      }
      this._retry?.delete(acc.id);
      this.emit('messages', acc.id, inbox ? inbox.path : null);
      const st = this.indexStatus.get(acc.id);
      if (!st || (!st.complete && st.phase !== 'rubriker' && st.phase !== 'text') || (st.complete && Date.now() - st.finished > 6 * 3600e3)) {
        setTimeout(() => this.indexAccount(acc), 3000);
      }
    } catch (e) {
      this.log(`[${acc.email}] FEL ${e.message}`);
      // Fel ska synas: markeringen i mappfältet och ett meddelande vid Hämta post
      this.setStatus(acc.id, { state: 'error', error: e.message, folder: null });
      this.emit('error', `${acc.email}: ${e.message}`);
      if (!manual) this.scheduleRetry(acc, notify);
    }
  }

  // Försök igen efter 1, 2, 3 och 5 minuter efter ett misslyckat automatiskt synk
  scheduleRetry(acc, notify) {
    this._retry ||= new Map();
    const n = (this._retry.get(acc.id) || 0) + 1;
    if (n > 4) return;
    this._retry.set(acc.id, n);
    const wait = [1, 2, 3, 5][n - 1] * 60e3;
    setTimeout(() => this.fullSync(getAccount(acc.id) || acc, { notify }), wait);
  }

  // Vakthund: om ett konto inte synkats på länge (sömn, nätbyte, timer som pausats) görs en synk.
  watchdog() {
    for (const acc of getAccounts()) {
      if (!acc.enabled || acc.type === 'pop3' || !acc.checkMinutes) continue;
      const st = this.status.get(acc.id) || {};
      if (st.state === 'sync') continue;
      if (st.state === 'error' && (this._retry?.get(acc.id) || 0) >= 4) continue; // ge upp, användaren får felet i gränssnittet
      const stale = Date.now() - (st.lastSync || 0) > Math.max(15, acc.checkMinutes * 3) * 60e3;
      if (stale) { this.log(`[${acc.email}] vakthund: ingen lyckad synk på länge, synkar nu`); this.fullSync(getAccount(acc.id) || acc, { notify: true }); }
    }
  }

  notifyNew(acc, added) {
    const fresh = (added || []).filter((m) => !m.flags.includes('\\Seen'));
    if (!fresh.length) return;
    this.emit('newmail', acc, fresh);
  }

  startTimers() {
    for (const t of this.timers.values()) clearInterval(t);
    this.timers.clear();
    if (this._watchdog) clearInterval(this._watchdog);
    this._watchdog = setInterval(() => this.watchdog(), 60e3);
    for (const acc of getAccounts()) {
      if (!acc.enabled || !acc.checkMinutes) continue;
      this.timers.set(acc.id, setInterval(() => this.fullSync(getAccount(acc.id) || acc, { notify: true }), Math.max(1, acc.checkMinutes) * 60000));
    }
  }

  async syncAll(notify = false, manual = false) {
    await Promise.all(getAccounts().filter((a) => a.enabled).map((a) => this.fullSync(a, { notify, manual })));
  }

  // Testa inställningar innan kontot sparas
  async testAccount(acc, secret) {
    const s = { ...getSecret(acc.id), ...secret };
    const saved = getSecret(acc.id);
    setSecret(acc.id, s);
    try {
      const cred = await this.credentials(acc);
      if (acc.type === 'pop3') {
        const c = new Pop3Client({ ...acc.incoming, ...cred });
        await c.connect(); await c.stat(); await c.quit();
      } else {
        const c = new ImapClient({ ...acc.incoming, ...cred });
        await c.connect(); await c.logout();
      }
      const scred = await this.credentials(acc, true);
      const sm = new SmtpClient({ ...acc.smtp, ...scred });
      await sm.connect(); await sm.quit();
      return true;
    } finally {
      if (!secret.keep) setSecret(acc.id, saved);
    }
  }
}

export const mail = new MailService();
