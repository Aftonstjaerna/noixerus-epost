// Postmotorn: håller anslutningar, synkar mappar och brev, skickar, flyttar, tar bort.
import { ImapClient, structureHasAttachment, searchArg, seqSet } from './imap.js';
import { Lane, PRIO } from './lane.js';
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

const FAST = '#snabb';  // egen anslutning för det användaren gör (öppna, flagga, flytta)
const PUSH = '#push';   // egen anslutning som väntar på nya brev

const cleanLabels = (l) => l.filter((x) => !/^\\(Inbox|Sent|Draft|Important|Starred)$/i.test(x));
const sameSet = (a, b) => a.length === b.length && a.every((x) => x === '\\Recent' || b.includes(x));
const broken = (m) => !m.subject && !m.fromAddr && !m.fromName && !m.msgId && !m.fixed;
// Delar upp brev i portioner efter antal och storlek
function* portions(list, count, bytes, cap = Infinity) {
  let part = [], n = 0;
  for (const m of list) {
    const size = Math.min(cap, m.size || 0);
    if (part.length && (part.length >= count || n + size > bytes)) { yield part; part = []; n = 0; }
    part.push(m); n += size;
  }
  if (part.length) yield part;
}

class MailService extends Emitter {
  constructor() {
    super();
    this.clients = new Map(); // accId -> Promise<ImapClient>
    this.folders = new Map(); // accId -> [folder]
    this.status = new Map(); // accId -> {state, error, lastSync}
    this.timers = new Map();
    this.lanes = new Map();
    this.waiting = new Map();  // begärda synkar som inte startat
    this.fullAt = new Map();
    this.bodyRun = new Set();
    this.listed = new Set();
    this.watchers = new Map();
    this.leaving = new Set();  // brev som håller på att flyttas; en samtidig synk får inte ta tillbaka dem
    this._retry = new Map();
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

  lane(id) {
    let l = this.lanes.get(id);
    if (!l) this.lanes.set(id, (l = new Lane()));
    return l;
  }
  lock(id, fn, prio) { return this.lane(id).run(fn, prio); }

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
    this.watchers.delete(id);
    for (const k of [id, id + FAST, id + PUSH]) {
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
      labels: cleanLabels(f.labels || []),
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

  // ---------- Synk av brev ----------
  // Flera begäran om samma mapp slås ihop till en
  syncBox(acc, path, opts = {}) {
    if (acc.type === 'pop3') return path === 'INBOX' ? this.syncPop(acc, opts) : Promise.resolve(null);
    const k = acc.id + '\n' + path;
    const w = this.waiting.get(k);
    if (w) {
      w.opts = { ...w.opts, ...opts, notify: w.opts.notify || opts.notify, full: w.opts.full || opts.full };
      if (opts.prio > w.job.prio) w.job.prio = opts.prio;
      return w.job.promise;
    }
    const entry = { opts };
    this.waiting.set(k, entry);
    entry.job = this.lane(acc.id).add(() => { this.waiting.delete(k); return this._syncBox(acc, path, entry.opts); }, opts.prio || PRIO.sync);
    return entry.job.promise;
  }

  async _syncBox(acc, path, opts) {
    const gm = isGmail(acc);
    this.setStatus(acc.id, { state: 'sync', folder: path });
    try {
      const res = await this.withImap(acc, async (c) => {
        const info = await c.select(path, false, true);
        const fobj = this.getFolders(acc.id).find((x) => x.path === path);
        let top = await store.getBoxTop(acc.id, path, gm ? 200 : 400);
        if (top.length && info.uidValidity && top[0].uidValidity !== info.uidValidity) { await store.clearBox(acc.id, path); top = []; }
        const first = !top.length;
        const maxUid = first ? 0 : top[0].uid;
        const added = [];
        const take = async (list) => {
          const recs = [];
          for (const f of list) if (f.uid > maxUid && f.header && !this.leaving.has(msgKey(acc.id, path, f.uid))) recs.push(await this.recordFromFetch(acc, path, f, info.uidValidity));
          await store.putMessages(recs);
          added.push(...recs);
        };

        // 1. nya brev
        if (info.exists && first) {
          const from = Math.max(1, info.exists - (opts.count || acc.syncCount || 500) + 1);
          await take(await c.fetch(`${from}:*`, this.fetchItems(acc), false));
        } else if (info.exists && (!info.uidNext || info.uidNext > maxUid + 1)) {
          if (info.uidNext && info.uidNext - maxUid > 500) {
            // Länge sedan sist: hämta i ordning, äldst först, så att ett avbrott inte lämnar luckor
            const uids = (await c.search([`UID ${maxUid + 1}:*`])).filter((u) => u > maxUid).sort((a, b) => a - b);
            for (let i = 0; i < uids.length; i += 250) await take(await c.fetch(seqSet(uids.slice(i, i + 250)), this.fetchItems(acc)));
          } else await take(await c.fetch(`${maxUid + 1}:*`, this.fetchItems(acc)));
        }

        // 2. ändrade flaggor och borttagna bland de senaste
        const patches = [], removed = [];
        let delta = added.filter((m) => !m.flags.includes('\\Seen')).length;
        if (top.length) {
          const min = top[top.length - 1].uid;
          const got = new Map((await c.fetch(`${min}:${maxUid}`, 'UID FLAGS' + (gm ? ' X-GM-LABELS' : ''))).map((f) => [f.uid, f]));
          if (got.size || !info.exists) for (const m of top) {
            const f = got.get(m.uid);
            const wasNew = !m.flags.includes('\\Seen');
            if (!f) { removed.push(m.key); if (wasNew) delta--; continue; }
            const flags = f.flags || [];
            const labels = f.labels ? cleanLabels(f.labels) : null;
            if (sameSet(flags, m.flags) && (!labels || sameSet(labels, m.labels || []))) continue;
            patches.push({ key: m.key, patch: labels ? { flags, labels, gmLabels: f.labels } : { flags } });
            delta += (flags.includes('\\Seen') ? 0 : 1) - (wasNew ? 1 : 0);
          }
        }

        // 3. hela mappen då och då: tre billiga sökningar i stället för att läsa alla brev
        const fk = acc.id + '\n' + path;
        let unseen = null;
        if (opts.full || Date.now() - (this.fullAt.get(fk) || 0) > 30 * 60e3) {
          this.fullAt.set(fk, Date.now());
          const server = info.exists ? await c.search(['ALL']) : [];
          if (server.length || !info.exists) {
            const onServer = new Set(server);
            const gone = new Set(removed);
            const local = new Set();
            let minLocal = Infinity;
            for (const u of await store.boxUids(acc.id, path)) {
              local.add(u); if (u < minLocal) minLocal = u;
              if (!onServer.has(u)) gone.add(msgKey(acc.id, path, u));
            }
            removed.length = 0; removed.push(...gone);
            const holes = server.filter((u) => u > minLocal && !local.has(u) && !this.leaving.has(msgKey(acc.id, path, u))).slice(-2000);
            for (let i = 0; i < holes.length; i += 250) {
              const recs = [];
              for (const f of await c.fetch(seqSet(holes.slice(i, i + 250)), this.fetchItems(acc))) if (f.header) recs.push(await this.recordFromFetch(acc, path, f, info.uidValidity));
              await store.putMessages(recs);
              if (recs.length) patches.touched = true;
            }
            const newU = new Set(info.exists ? await c.search(['UNSEEN']) : []);
            const newF = new Set(info.exists ? await c.search(['FLAGGED']) : []);
            unseen = newU.size;
            const oldU = new Set(), oldF = new Set();
            for (const x of await store.boxMarks(acc.id, path)) { if (x.u) oldU.add(x.uid); if (x.f) oldF.add(x.uid); }
            const fix = (uid, flag, on) => { if (local.has(uid) && onServer.has(uid)) patches.push({ key: msgKey(acc.id, path, uid), patch: (m) => ({ flags: on ? [...new Set([...m.flags, flag])] : m.flags.filter((x) => x !== flag) }) }); };
            for (const u of oldU) if (!newU.has(u)) fix(u, '\\Seen', true);
            for (const u of newU) if (!oldU.has(u)) fix(u, '\\Seen', false);
            for (const u of oldF) if (!newF.has(u)) fix(u, '\\Flagged', false);
            for (const u of newF) if (!oldF.has(u)) fix(u, '\\Flagged', true);
          }
        }

        const changed = await store.patchMessages(patches);
        await store.deleteMessages(removed);
        const fixed = await this.repair(acc, c, path, top.filter((m) => broken(m) && !removed.includes(m.key)), info.uidValidity);
        if (fobj) {
          fobj.total = info.exists;
          fobj.unseen = unseen != null ? unseen : Math.max(0, (first ? 0 : fobj.unseen || 0) + delta);
          fobj.lastSync = Date.now();
          await store.putFolders([fobj]);
        }
        this.log(`[${acc.email}] ${path}: ${added.length} nya, ${changed.length} ändrade, ${removed.length} borta, ${fixed} lagade (senast ${maxUid}, servern ${info.uidNext})`);
        return { added, first, changed: changed.length + removed.length + fixed + (patches.touched ? 1 : 0), onlyFlags: !added.length && !removed.length && !fixed && !patches.touched ? changed : null };
      });
      this.setStatus(acc.id, { state: 'ok', error: null, lastSync: Date.now(), folder: null });
      this._retry.delete(acc.id);
      if (res.onlyFlags) { if (res.onlyFlags.length) this.emit('patch', res.onlyFlags.map((m) => ({ key: m.key, patch: { flags: m.flags, labels: m.labels } })), 'flags'); }
      else if (res.added.length || res.changed) this.emit('messages', acc.id, path);
      if (res.added.length || res.changed) this.emit('folders', acc.id);
      if (res.added.length) store.addContacts(res.added.map((m) => ({ name: m.fromName, address: m.fromAddr }))).catch(() => {});
      if (opts.notify && !res.first) this.notifyNew(acc, res.added);
      if (opts.bodies !== false) this.fetchBodies(acc, path).catch((e) => this.log('Kropp: ' + e.message));
      return res;
    } catch (e) {
      this.setStatus(acc.id, { state: 'error', error: e.message, folder: null });
      throw e;
    }
  }

  // Äldre versioner kunde skriva över brev med tomma fält ("okänd", "inget ämne"). De hämtas om här.
  async repair(acc, c, path, list, uidValidity) {
    let n = 0;
    for (let i = 0; i < list.length; i += 200) {
      const part = new Map(list.slice(i, i + 200).map((m) => [m.uid, m]));
      const upd = [];
      for (const f of await c.fetch(seqSet([...part.keys()]), this.fetchItems(acc))) {
        const m = part.get(f.uid);
        if (!m || !f.header) continue;
        const { snippet, text, attNames, bodyState, hasAtt, ...r } = await this.recordFromFetch(acc, path, f, uidValidity || m.uidValidity);
        upd.push({ key: m.key, patch: { ...r, hasAtt: hasAtt || m.hasAtt, fixed: 1 } });
      }
      await store.patchMessages(upd);
      n += upd.length;
    }
    return n;
  }

  // Hämtar hela brev för de senaste (för förhandsvisning och fritextsökning), i små portioner
  async fetchBodies(acc, path) {
    const k = acc.id + '\n' + path;
    if (this.bodyRun.has(k)) return;
    this.bodyRun.add(k);
    try {
      const gm = isGmail(acc);
      const maxSize = ((globalThis.__noixSettings && globalThis.__noixSettings.maxBodyKB) || 600) * 1024;
      const todo = (await store.getBoxTop(acc.id, path, gm ? 60 : acc.bodyCount || 150)).filter((m) => !m.bodyState && m.size < maxSize).slice(0, gm ? 30 : 1000);
      let first = true;
      for (const batch of portions(todo, gm ? 5 : 12, 800e3)) {
        if (gm && !first) await sleep(3000);
        first = false;
        const upd = [];
        await this.lane(acc.id).run(() => this.withImap(acc, async (c) => {
          await c.select(path);
          for (const f of await c.fetch(seqSet(batch.map((m) => m.uid)), 'UID BODY.PEEK[]')) {
            const m = batch.find((x) => x.uid === f.uid);
            if (!m) continue;
            await store.putBody(m.key, f.source);
            upd.push({ key: m.key, patch: await this.textPatch(m, f.source) });
          }
        }), PRIO.bodies);
        await this.applyText(upd);
      }
    } finally { this.bodyRun.delete(k); }
  }

  async applyText(upd) {
    if (!upd.length) return;
    await store.patchMessages(upd);
    this.emit('patch', upd.map(({ key, patch }) => ({ key, patch: { snippet: patch.snippet, hasAtt: patch.hasAtt, attNames: patch.attNames, bodyState: patch.bodyState } })), 'text');
  }

  // Räknar ut förhandsvisning, söktext och bilagor för ett brev. Ändrar inget annat i posten.
  async textPatch(m, raw, parsed) {
    const out = { bodyState: 1 };
    try {
      const p = parsed || await parseMessage(raw);
      const text = p.text || htmlToText(p.html);
      out.snippet = makeSnippet(text);
      out.text = text.slice(0, 60000);
      const atts = (p.attachments || []).filter((a) => a.disposition === 'attachment' || (a.filename && !a.contentId) || (a.filename && !/^image\//.test(a.mimeType)));
      out.attNames = atts.map((a) => a.filename).join(' ');
      out.hasAtt = !!(m.hasAtt || atts.length);
    } catch (e) {}
    return out;
  }

  async enrich(m, raw) { return Object.assign(m, await this.textPatch(m, raw)); }

  // ---------- Öppna brev ----------
  // Minne → lokal databas → server. Servern nås över en egen anslutning och ett brev som
  // användaren öppnar går alltid före förhämtningen.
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

  openMessage(m, prio = PRIO.open) {
    const hit = this.bodyCache.get(m.key);
    if (hit) { const j = this.inflight.get(m.key); if (j && prio > j.prio) j.prio = prio; return hit.then ? hit : Promise.resolve(hit); }
    const p = (async () => {
      let raw = await store.getBody(m.key);
      if (!raw) {
        await this.loadBody(m, prio);
        raw = await store.getBody(m.key);
        if (!raw) throw new Error('Kunde inte hämta brevet – det kan ha flyttats eller tagits bort.');
      }
      const out = { raw, parsed: await parseMessage(raw) };
      this._cache(m.key, out);
      return out;
    })();
    this.bodyCache.set(m.key, p);
    p.catch(() => { if (this.bodyCache.get(m.key) === p) this.bodyCache.delete(m.key); });
    return p;
  }

  loadBody(m, prio) {
    const old = this.inflight.get(m.key);
    if (old) { if (prio > old.prio) old.prio = prio; return old.promise; }
    const acc = getAccount(m.accountId);
    if (!acc || acc.type === 'pop3') return Promise.resolve();
    const job = this.lane(acc.id + FAST).add(() => this.withImap(acc, async (c) => {
      await c.select(m.folder, true);
      const f = (await c.fetch(String(m.uid), 'UID BODY.PEEK[]')).find((x) => x.uid === Number(m.uid));
      if (!f) return;
      await store.putBody(m.key, f.source);
      if (m.bodyState !== 1) await this.applyText([{ key: m.key, patch: await this.textPatch(m, f.source) }]);
    }, FAST), prio);
    this.inflight.set(m.key, job);
    job.promise.catch(() => {}).then(() => this.inflight.delete(m.key));
    return job.promise;
  }

  // Förhämtar brev runt det man läser, så att nästa och föregående öppnas direkt
  prefetch(msgs) {
    for (const m of msgs) if (m && !this.bodyCache.has(m.key) && !(m.size > 1_500_000)) this.openMessage(m, PRIO.prefetch).catch(() => {});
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

  bumpUnseen(msgs, fn) {
    let any = false;
    for (const m of msgs) {
      const d = fn(m);
      if (!d) continue;
      const f = this.getFolders(m.accountId).find((x) => x.path === m.folder);
      if (f) { f.unseen = Math.max(0, (f.unseen || 0) + d); any = true; }
    }
    if (any) this.emit('folders');
  }

  async setFlag(msgs, flag, on) {
    const upd = msgs.filter((m) => m.flags.includes(flag) !== on);
    if (!upd.length) return;
    const next = (m) => ({ flags: on ? [...new Set([...m.flags, flag])] : m.flags.filter((f) => f !== flag) });
    if (flag === '\\Seen') this.bumpUnseen(upd, () => (on ? -1 : 1));
    // Syns direkt i gränssnittet, sparas sedan lokalt och på servern
    this.emit('patch', upd.map((m) => ({ key: m.key, patch: next(m) })), 'flags');
    const groups = this.groupByBox(upd);
    await store.patchMessages(upd.map((m) => ({ key: m.key, patch: next })));
    for (const g of groups) {
      if (g.acc.type === 'pop3') continue;
      this.lane(g.acc.id + FAST).run(() => this.withImap(g.acc, async (c) => {
        await c.select(g.folder);
        await c.store(g.msgs.map((m) => m.uid), on ? '+FLAGS' : '-FLAGS', [flag]);
      }, FAST), PRIO.action).catch((e) => this.emit('error', 'Kunde inte ändra flagga: ' + e.message));
    }
  }

  async setLabels(msgs, add, remove) {
    for (const g of this.groupByBox(msgs)) {
      if (!isGmail(g.acc)) continue;
      await this.lock(g.acc.id, () => this.withImap(g.acc, async (c) => {
        await c.select(g.folder);
        if (add.length) await c.storeLabels(g.msgs.map((m) => m.uid), '+', add);
        if (remove.length) await c.storeLabels(g.msgs.map((m) => m.uid), '-', remove);
      }), PRIO.action);
      await store.patchMessages(g.msgs.map((m) => ({ key: m.key, patch: (x) => ({ labels: [...new Set([...(x.labels || []), ...add])].filter((l) => !remove.includes(l)) }) })));
    }
    this.emit('messages');
  }

  // Flytta till mapp (dest = sökväg i samma konto, eller roll som 'trash').
  // Ger tillbaka en lista som undo() kan använda för att flytta tillbaka breven.
  async move(msgs, dest) {
    const undo = [];
    this.bumpUnseen(msgs, (m) => (m.flags.includes('\\Seen') ? 0 : -1));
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
        undo.push({ acc: g.acc, from: g.folder, to: target, uids: g.msgs.map((m) => m.uid), local: moved });
        continue;
      }
      this.leave(g.msgs);
      await store.deleteMessages(g.msgs.map((m) => m.key));
      try {
        const uids = await this.lane(g.acc.id + FAST).run(() => this.withImap(g.acc, async (c) => {
          await c.select(g.folder);
          return c.move(g.msgs.map((m) => m.uid), target);
        }, FAST), PRIO.action);
        if (uids && uids.length === g.msgs.length) undo.push({ acc: g.acc, from: g.folder, to: target, uids });
      } catch (e) {
        this.emit('error', 'Kunde inte flytta: ' + e.message);
        for (const m of g.msgs) this.leaving.delete(m.key);
        await store.putMessages(g.msgs);
        this.emit('messages', g.acc.id, g.folder);
      }
      this.syncBox(g.acc, target, { bodies: false }).catch(() => {});
    }
    return undo;
  }

  leave(msgs) {
    for (const m of msgs) this.leaving.add(m.key);
    setTimeout(() => { for (const m of msgs) this.leaving.delete(m.key); }, 60e3);
  }

  async undo(list) {
    for (const u of list) {
      if (u.local) { await this.move(u.local, u.from); continue; }
      await store.deleteMessages(u.uids.map((x) => msgKey(u.acc.id, u.to, x)));
      await this.lane(u.acc.id + FAST).run(() => this.withImap(u.acc, async (c) => {
        await c.select(u.to, false, true);
        await c.move(u.uids, u.from);
      }, FAST), PRIO.action);
      await this.syncBox(u.acc, u.from, { prio: PRIO.action });
    }
  }

  async gmailArchive(g) {
    await store.deleteMessages(g.msgs.map((m) => m.key));
    await this.lock(g.acc.id, () => this.withImap(g.acc, async (c) => {
      await c.select(g.folder);
      await c.store(g.msgs.map((m) => m.uid), '+FLAGS', ['\\Deleted']);
      await c.expunge(g.msgs.map((m) => m.uid));
    }), PRIO.action);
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
    const undo = [];
    for (const g of this.groupByBox(msgs)) {
      const trash = this.folderByRole(g.acc, 'trash');
      if (!permanent && trash && trash.path !== g.folder) { undo.push(...await this.move(g.msgs, trash.path)); continue; }
      this.bumpUnseen(g.msgs, (m) => (m.flags.includes('\\Seen') ? 0 : -1));
      this.leave(g.msgs);
      await store.deleteMessages(g.msgs.map((m) => m.key));
      if (g.acc.type === 'pop3') {
        if (g.acc.deleteOnServerWhenDeleted) await this.popDelete(g.acc, g.msgs.map((m) => m.popUid || m.uid));
        continue;
      }
      await this.lane(g.acc.id + FAST).run(() => this.withImap(g.acc, async (c) => {
        await c.select(g.folder);
        await c.store(g.msgs.map((m) => m.uid), '+FLAGS', ['\\Deleted']);
        await c.expunge(g.msgs.map((m) => m.uid));
      }, FAST), PRIO.action).catch((e) => this.emit('error', 'Kunde inte ta bort: ' + e.message));
    }
    return undo;
  }

  async emptyFolder(acc, path) {
    const count = await store.boxCount(acc.id, path);
    await store.clearBox(acc.id, path);
    const fo = this.getFolders(acc.id).find((x) => x.path === path);
    if (fo) { fo.unseen = 0; fo.total = 0; }
    if (acc.type !== 'pop3') {
      await this.lock(acc.id, () => this.withImap(acc, async (c) => {
        const info = await c.select(path, false, true);
        if (info.exists) {
          await c.cmd(['STORE 1:* +FLAGS.SILENT (\\Deleted)']);
          await c.expunge();
        }
      }));
    }
    this.emit('messages', acc.id, path);
    return count;
  }

  async markFolderRead(acc, path) {
    const keys = (await store.boxMarks(acc.id, path)).filter((x) => x.u).map((x) => x.key);
    const list = keys.map((key) => ({ key, patch: (m) => ({ flags: [...new Set([...m.flags, '\\Seen'])] }) }));
    for (let i = 0; i < list.length; i += 500) await store.patchMessages(list.slice(i, i + 500));
    const f = this.getFolders(acc.id).find((x) => x.path === path);
    if (f) { f.unseen = 0; await store.putFolders([f]); }
    this.emit('messages', acc.id, path); this.emit('folders', acc.id);
    if (acc.type !== 'pop3') {
      await this.lock(acc.id, () => this.withImap(acc, async (c) => {
        await c.select(path, false, true);
        await c.store(await c.search(['UNSEEN']), '+FLAGS', ['\\Seen']);
      }), PRIO.action);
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
      const cached = new Map((await store.getMany(uids.map((u) => msgKey(acc.id, path, u)))).filter(Boolean).map((m) => [m.uid, m]));
      const missing = uids.filter((u) => !cached.has(u));
      const recs = [];
      if (missing.length) {
        const got = await c.fetch(seqSet(missing), this.fetchItems(acc));
        for (const f of got) if (missing.includes(f.uid)) recs.push(await this.recordFromFetch(acc, path, f, info.uidValidity));
        await store.putMessages(recs);
      }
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

  async syncPop(acc, { notify } = {}) {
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
        if (f) f.unseen = (await store.boxMarks(acc.id, 'INBOX')).filter((x) => x.u).length;
        if (notify && !first) this.notifyNew(acc, added);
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
    this.indexing.add(acc.id);
    const pause = () => sleep(60);
    const bg = (fn) => this.lane(acc.id).run(() => this.withImap(acc, fn), PRIO.index);
    let headers = 0, texts = 0, totalMsgs = 0;
    try {
      await this.tidy(acc, pause, bg);
      if (globalThis.__noixSettings && globalThis.__noixSettings.indexAll === false) { this.setIndex(acc, { complete: false, phase: 'av' }); return; }
      const folders = this.indexFolders(acc);
      this.setIndex(acc, { phase: 'rubriker', complete: false, folders: folders.length, headers, texts });
      // 1. rubriker för alla äldre brev
      for (const f of folders) {
        const have = await store.boxUids(acc.id, f.path);
        const minUid = have.reduce((n, u) => Math.min(n, u), Infinity);
        const { uids, uidValidity, exists } = await bg(async (c) => {
          const info = await c.select(f.path);
          if (!info.exists || minUid <= 1) return { uids: [], uidValidity: info.uidValidity, exists: info.exists };
          return { uids: await c.search([minUid === Infinity ? 'ALL' : `UID 1:${minUid - 1}`]).catch(() => []), uidValidity: info.uidValidity, exists: info.exists };
        });
        totalMsgs += exists;
        const top = await store.getBoxTop(acc.id, f.path, 1);
        if (top.length && top[0].uidValidity !== uidValidity) continue; // vanlig synk tar hand om det
        const known = new Set(have);
        const missing = uids.filter((u) => !known.has(u)).sort((a, b) => b - a);
        for (let i = 0; i < missing.length; i += 200) {
          const got = await bg(async (c) => { await c.select(f.path); return c.fetch(seqSet(missing.slice(i, i + 200)), this.fetchItems(acc)); });
          const recs = [];
          for (const x of got) if (x.uid && !known.has(x.uid)) recs.push(await this.recordFromFetch(acc, f.path, x, uidValidity));
          await store.putMessages(recs);
          headers += recs.length;
          this.setIndex(acc, { headers, total: totalMsgs });
          this.emit('older', acc.id, f.path);
          await pause();
        }
      }
      // 2. brödtext för alla brev som saknar den, nyast först
      this.setIndex(acc, { phase: 'text', total: totalMsgs });
      for (const f of folders) {
        const uids = (await store.boxUids(acc.id, f.path)).reverse();
        for (let i = 0; i < uids.length; i += 500) {
          const todo = (await store.getMany(uids.slice(i, i + 500).map((u) => msgKey(acc.id, f.path, u)))).filter((m) => m && !m.bodyState);
          for (const batch of portions(todo, 20, 800e3, 262144)) {
            const got = await bg(async (c) => { await c.select(f.path); return c.fetch(seqSet(batch.map((m) => m.uid)), 'UID BODY.PEEK[]<0.262144>'); });
            const upd = [];
            for (const x of got) { const m = batch.find((y) => y.uid === x.uid); if (m) upd.push({ key: m.key, patch: await this.textPatch(m, x.source) }); }
            // brev som inte gick att hämta markeras så att de inte försöks igen hela tiden
            const done = new Set(upd.map((u) => u.key));
            for (const m of batch) if (!done.has(m.key)) upd.push({ key: m.key, patch: { bodyState: 2 } });
            await this.applyText(upd);
            texts += upd.length;
            this.setIndex(acc, { texts });
            await pause();
          }
          await sleep(0);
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

  // Görs en gång per konto efter uppgraderingen: listar olästa och flaggade, och lagar tomma poster
  async tidy(acc, pause, bg) {
    if (await store.kvGet('tidy1:' + acc.id)) return;
    const bad = new Map();
    await store.sweep(acc.id, async (recs) => {
      for (const m of recs) if (broken(m)) { if (!bad.has(m.folder)) bad.set(m.folder, []); bad.get(m.folder).push(m); }
    }, pause);
    this.emit('older', acc.id);
    let n = 0;
    for (const [path, list] of bad) {
      for (let i = 0; i < list.length; i += 200) n += await bg(async (c) => { const info = await c.select(path); return this.repair(acc, c, path, list.slice(i, i + 200), info.uidValidity); });
      this.emit('messages', acc.id, path);
    }
    this.log(`[${acc.email}] genomgång klar, ${n} brev lagade`);
    await store.kvSet('tidy1:' + acc.id, Date.now());
  }

  // ---------- Bakgrundskoll ----------
  async fullSync(acc, { notify = false, manual = false } = {}) {
    if (!acc.enabled) return;
    if (isGmail(acc) && !manual) {
      const st = this.status.get(acc.id);
      if (st && st.lastSync && Date.now() - st.lastSync < 15 * 60e3) return;
    }
    try {
      if (!this.getFolders(acc.id).length) await this.loadFolders(acc);
      if (acc.type === 'pop3') { await this.syncPop(acc, { notify }); return; }
      let inbox = this.folderByRole(acc, 'inbox');
      const prio = manual ? PRIO.action : PRIO.sync;
      // Känd inkorg hämtas först så att nya brev syns direkt; mapplistan får vänta
      if (inbox) await this.syncBox(acc, inbox.path, { notify, prio });
      if (!this.listed.has(acc.id)) {
        await this.syncFolderList(acc);
        this.listed.add(acc.id);
        if (!inbox) { inbox = this.folderByRole(acc, 'inbox'); if (inbox) await this.syncBox(acc, inbox.path, { notify, prio }); }
        this.refreshCounts(acc).catch(() => {});
      }
      this.watch(acc);
      const st = this.indexStatus.get(acc.id);
      if (!st || !st.complete || Date.now() - st.finished > 6 * 3600e3) setTimeout(() => this.indexAccount(getAccount(acc.id) || acc), 4000);
    } catch (e) {
      this.log(`[${acc.email}] FEL ${e.message}`);
      this.setStatus(acc.id, { state: 'error', error: e.message, folder: null });
      // Bara när användaren själv bett om post visas ett meddelande. Annars räcker märket vid kontot.
      if (manual) this.emit('error', `${acc.email}: ${e.message}`);
      this.scheduleRetry(acc, notify);
    }
  }

  // Försöker igen efter 15 s, 1, 2 och sedan var 5:e minut tills det går
  scheduleRetry(acc, notify) {
    const old = this._retry.get(acc.id) || { n: 0 };
    clearTimeout(old.t);
    const n = old.n + 1;
    const wait = [15, 60, 120, 300][Math.min(n, 4) - 1] * 1000;
    this._retry.set(acc.id, { n, t: setTimeout(() => { const a = getAccount(acc.id); if (a) this.fullSync(a, { notify }); }, wait) });
  }

  // Håller en egen anslutning öppen där servern säger till direkt när det kommer ett brev (IMAP IDLE)
  async watch(acc) {
    if (this.watchers.has(acc.id) || acc.type === 'pop3' || !acc.checkMinutes) return;
    const tok = {};
    this.watchers.set(acc.id, tok);
    let fail = 0;
    while (this.watchers.get(acc.id) === tok) {
      const a = getAccount(acc.id);
      const inbox = a && a.enabled && this.folderByRole(a, 'inbox');
      if (!inbox) break;
      try {
        const c = await this.imap(a, PUSH);
        if (!c.caps.has('IDLE')) { this.log(`[${a.email}] servern saknar push, kollar var ${a.checkMinutes}:e minut`); await this.drop(a.id + PUSH); break; }
        await c.select(inbox.path, true);
        this.setStatus(a.id, { push: true });
        if (fail) { fail = 0; this.syncBox(a, inbox.path, { notify: true }).catch(() => {}); }
        if (await c.idle(8 * 60e3)) await this.syncBox(a, inbox.path, { notify: true }).catch(() => {});
      } catch (e) {
        fail++;
        this.setStatus(acc.id, { push: false });
        await this.drop(acc.id + PUSH);
        await sleep(Math.min(300, 5 * 2 ** fail) * 1000);
      }
    }
    if (this.watchers.get(acc.id) === tok) this.watchers.delete(acc.id);
  }

  async drop(ck) {
    const p = this.clients.get(ck);
    this.clients.delete(ck);
    if (p) try { const c = await p; c.conn && c.conn.close(); } catch (e) {}
  }

  // Datorn har vaknat eller bytt nät: gamla anslutningar är döda. Släng dem och hämta på nytt.
  async wake(reason) {
    this.log('Ansluter på nytt: ' + reason);
    for (const ck of [...this.clients.keys()]) this.drop(ck);
    for (const st of this.status.values()) if (st.push) st.push = false;
    await sleep(800);
    await this.syncAll(true);
  }

  // Fönstret visas igen: hämta bara från konton som inte nyss kollats
  refreshStale(sec = 90) {
    for (const a of getAccounts()) {
      const st = this.status.get(a.id) || {};
      if (a.enabled && st.state !== 'sync' && Date.now() - (st.lastSync || 0) > sec * 1000) this.fullSync(a, { notify: true });
    }
  }

  notifyNew(acc, added) {
    const fresh = (added || []).filter((m) => !m.flags.includes('\\Seen'));
    if (fresh.length) this.emit('newmail', acc, fresh);
  }

  startTimers() {
    for (const t of this.timers.values()) clearInterval(t);
    this.timers.clear();
    for (const acc of getAccounts()) {
      if (!acc.enabled || !acc.checkMinutes) continue;
      this.timers.set(acc.id, setInterval(() => this.fullSync(getAccount(acc.id) || acc, { notify: true }), Math.max(1, acc.checkMinutes) * 60000));
    }
    if (this._wakeTimer) return;
    // Om klockan hoppat har datorn sovit
    let last = Date.now();
    this._wakeTimer = setInterval(() => { const now = Date.now(); if (now - last > 75e3) this.wake('datorn har sovit'); last = now; }, 15e3);
    if (typeof window !== 'undefined' && window.addEventListener) window.addEventListener('online', () => this.wake('nätet är tillbaka'));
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
