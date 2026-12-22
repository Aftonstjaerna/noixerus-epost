// Lokal lagring i IndexedDB: meddelanden (huvuden + text för sökning), råa brev, mappar och adresser.
let dbp = null;

export const boxKey = (acc, folder) => acc + '\u0001' + folder;
export const msgKey = (acc, folder, uid) => acc + '\u0001' + folder + '\u0001' + uid;

export function openDb(name = 'noixerus-epost') {
  if (dbp) return dbp;
  dbp = openRaw(name).catch(async () => {
    // Uppgraderingen av den lokala databasen misslyckades (t.ex. avbruten i upgradeneeded).
    // Den lokala databasen är bara en kopia av servern, så den töms och byggs om från början.
    // Konton ligger i localStorage och påverkas inte.
    await new Promise((res) => { const d = indexedDB.deleteDatabase(name); d.onsuccess = d.onerror = d.onblocked = () => res(); });
    return openRaw(name);
  });
  return dbp;
}

function openRaw(name) {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(name, 4);
    r.onupgradeneeded = (ev) => {
      const db = r.result;
      if (ev.oldVersion < 1) {
        const m = db.createObjectStore('messages', { keyPath: 'key' });
        m.createIndex('box', 'box');
        m.createIndex('acc', 'accountId');
        m.createIndex('msgid', 'msgId');
        db.createObjectStore('bodies', { keyPath: 'key' });
        const f = db.createObjectStore('folders', { keyPath: 'key' });
        f.createIndex('acc', 'accountId');
        db.createObjectStore('contacts', { keyPath: 'address' });
        db.createObjectStore('kv', { keyPath: 'k' });
      }
      if (ev.oldVersion < 3) {
        // Version 3: index på (mapp, uid) så att de senaste breven kan hämtas utan att läsa hela mappen
        const ms = r.transaction.objectStore('messages');
        if (!ms.indexNames.contains('boxuid')) ms.createIndex('boxuid', ['box', 'uid']);
      }
      if (ev.oldVersion < 4) {
        // Version 4: liten lagring med bara olästa och flaggade brev, så att de vyerna och räknarna går direkt
        const mk = db.createObjectStore('marks', { keyPath: 'key' });
        mk.createIndex('box', 'box');
        mk.createIndex('accu', ['acc', 'u']);
        mk.createIndex('accf', ['acc', 'f']);
      }
      if (ev.oldVersion < 2) {
        // Version 2: brödtexten ligger i en egen lagring så att listor laddas snabbt
        const texts = db.createObjectStore('texts', { keyPath: 'key' });
        if (ev.oldVersion >= 1) {
          const ms = r.transaction.objectStore('messages');
          ms.openCursor().onsuccess = (e) => {
            const c = e.target.result;
            if (!c) return;
            const v = c.value;
            if (v.text) { texts.put({ key: v.key, text: v.text }); delete v.text; c.update(v); }
            c.continue();
          };
        }
      }
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function req(r) {
  return new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
async function tx(stores, mode, fn) {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const t = db.transaction(stores, mode);
    let result;
    t.oncomplete = () => resolve(result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
    Promise.resolve(fn(t)).then((v) => { result = v; }, (e) => { try { t.abort(); } catch (x) {} reject(e); });
  });
}

// Lyssnare för sökindexet: ('put', [poster med text]) / ('del', [nycklar])
const changeListeners = new Set();
export function onStoreChange(fn) { changeListeners.add(fn); return () => changeListeners.delete(fn); }
function changed(type, data) { for (const f of changeListeners) try { f(type, data); } catch (e) {} }

function mark(t, m) {
  const s = t.objectStore('marks');
  const u = m.flags && m.flags.includes('\\Seen') ? 0 : 1, f = m.flags && m.flags.includes('\\Flagged') ? 1 : 0;
  if (u || f) s.put({ key: m.key, box: m.box, acc: m.accountId, uid: m.uid, u, f }); else s.delete(m.key);
}
// Alla brev i en mapp, oavsett om numret är ett tal (IMAP) eller text (POP3 och lokala)
const boxRange = (b) => IDBKeyRange.bound([b], [b, []]);

export const store = {
  // Ändrar bara de angivna fälten i sparade brev. Skriver aldrig tillbaka gamla kopior.
  // list: [{key, patch}] där patch är ett objekt eller en funktion (post) => ändringar
  async patchMessages(list) {
    if (!list.length) return [];
    const out = [];
    await tx(['messages', 'texts', 'marks'], 'readwrite', (t) => {
      const s = t.objectStore('messages'), x = t.objectStore('texts');
      for (const { key, patch } of list) {
        const r = s.get(key);
        r.onsuccess = () => {
          const m = r.result;
          if (!m) return;
          const { text, ...p } = typeof patch === 'function' ? patch(m) : patch;
          Object.assign(m, p);
          s.put(m);
          if (text) x.put({ key, text });
          if (p.flags) mark(t, m);
          out.push(text ? { ...m, text } : m);
        };
      }
    });
    changed('put', out);
    return out;
  },
  // Numren på alla brev i mappen, lägst först. Läser bara nycklar, inte breven.
  async boxUids(acc, folder) {
    const keys = await tx(['messages'], 'readonly', (t) => req(t.objectStore('messages').index('boxuid').getAllKeys(boxRange(boxKey(acc, folder)))));
    return keys.map((k) => { const u = k.slice(k.lastIndexOf('\u0001') + 1); return /^\d+$/.test(u) ? Number(u) : u; });
  },
  async boxCount(acc, folder) {
    return tx(['messages'], 'readonly', (t) => req(t.objectStore('messages').index('box').count(boxKey(acc, folder))));
  },
  async boxMarks(acc, folder) {
    return tx(['marks'], 'readonly', (t) => req(t.objectStore('marks').index('box').getAll(boxKey(acc, folder))));
  },
  // Olästa ('u') eller flaggade ('f') brev i ett konto, utan mapparna i skip
  async marked(acc, kind, skip) {
    const l = await tx(['marks'], 'readonly', (t) => req(t.objectStore('marks').index('acc' + kind).getAll([acc, 1])));
    return (await this.getMany(l.filter((x) => !skip.has(x.box)).map((x) => x.key))).filter(Boolean);
  },
  // Går igenom ett kontos alla brev en gång i små bitar (fyller marks, hittar trasiga poster)
  async sweep(acc, onChunk, pause) {
    let last = null;
    for (;;) {
      const keys = await tx(['messages'], 'readonly', (t) => req(t.objectStore('messages').getAllKeys(IDBKeyRange.bound(last || acc + '\u0001', acc + '\u0001\uffff', !!last), 800)));
      if (!keys.length) return;
      last = keys[keys.length - 1];
      const recs = (await this.getMany(keys)).filter(Boolean);
      await tx(['marks'], 'readwrite', (t) => { for (const m of recs) if (!m.flags.includes('\\Seen') || m.flags.includes('\\Flagged')) mark(t, m); });
      await onChunk(recs);
      await pause();
    }
  },
  async putMessages(list) {
    if (!list.length) return;
    const clean = [];
    await tx(['messages', 'texts', 'marks'], 'readwrite', (t) => {
      const s = t.objectStore('messages'), tx2 = t.objectStore('texts');
      for (const m of list) {
        const { text } = m;
        const rec = {};
        for (const k in m) if (k !== 'text' && k[0] !== '_') rec[k] = m[k]; // fält med _ hör till gränssnittet
        s.put(rec);
        mark(t, rec);
        if (text) tx2.put({ key: m.key, text });
        clean.push(text ? { ...rec, text } : rec);
      }
    });
    changed('put', clean);
  },
  async getText(key) {
    const r = await tx(['texts'], 'readonly', (t) => req(t.objectStore('texts').get(key)));
    return r ? r.text : '';
  },
  async getMany(keys) {
    return tx(['messages'], 'readonly', (t) => Promise.all(keys.map((k) => req(t.objectStore('messages').get(k)))));
  },
  async countAccount(acc) {
    return tx(['messages'], 'readonly', (t) => req(t.objectStore('messages').index('acc').count(acc)));
  },
  async getMessage(key) {
    return tx(['messages'], 'readonly', (t) => req(t.objectStore('messages').get(key)));
  },
  async getBox(acc, folder) {
    return tx(['messages'], 'readonly', (t) => req(t.objectStore('messages').index('box').getAll(boxKey(acc, folder))));
  },
  // De n senaste breven i en mapp (högst uid först). Läser bara n poster, inte hela mappen.
  async getBoxTop(acc, folder, n) {
    const b = boxKey(acc, folder);
    return tx(['messages'], 'readonly', (t) => new Promise((res, rej) => {
      const out = [];
      const cur = t.objectStore('messages').index('boxuid').openCursor(boxRange(b), 'prev');
      cur.onsuccess = () => {
        const c = cur.result;
        if (!c || out.length >= n) return res(out);
        out.push(c.value);
        c.continue();
      };
      cur.onerror = () => rej(cur.error);
    }));
  },
  async getAccountMessages(acc) {
    return tx(['messages'], 'readonly', (t) => req(t.objectStore('messages').index('acc').getAll(acc)));
  },
  async allMessages() {
    return tx(['messages'], 'readonly', (t) => req(t.objectStore('messages').getAll()));
  },
  async byMsgId(id) {
    return tx(['messages'], 'readonly', (t) => req(t.objectStore('messages').index('msgid').getAll(id)));
  },
  async deleteMessages(keys) {
    if (!keys.length) return;
    await tx(['messages', 'bodies', 'texts', 'marks'], 'readwrite', (t) => {
      const s = t.objectStore('messages'), b = t.objectStore('bodies'), x = t.objectStore('texts'), y = t.objectStore('marks');
      for (const k of keys) { s.delete(k); b.delete(k); x.delete(k); y.delete(k); }
    });
    changed('del', keys);
  },
  async clearBox(acc, folder) {
    const keys = await tx(['messages'], 'readonly', (t) => req(t.objectStore('messages').index('box').getAllKeys(boxKey(acc, folder))));
    await this.deleteMessages(keys);
  },
  async clearAccount(acc) {
    const keys = await tx(['messages'], 'readonly', (t) => req(t.objectStore('messages').index('acc').getAllKeys(acc)));
    await this.deleteMessages(keys);
    const f = await this.getFolders(acc);
    await tx(['folders'], 'readwrite', (t) => { for (const x of f) t.objectStore('folders').delete(x.key); });
  },
  async putBody(key, raw) {
    await tx(['bodies'], 'readwrite', (t) => t.objectStore('bodies').put({ key, raw }));
  },
  // Vilka av nycklarna har redan sparat råbrev? (en transaktion)
  async hasBodies(keys) {
    const out = new Set();
    if (!keys.length) return out;
    await tx(['bodies'], 'readonly', (t) => Promise.all(keys.map((k) => req(t.objectStore('bodies').count(k)).then((n) => { if (n) out.add(k); }))));
    return out;
  },
  async getBody(key) {
    const r = await tx(['bodies'], 'readonly', (t) => req(t.objectStore('bodies').get(key)));
    return r ? r.raw : null;
  },
  async putFolders(list) {
    await tx(['folders'], 'readwrite', (t) => { for (const f of list) t.objectStore('folders').put(f); });
  },
  async deleteFolder(key) {
    await tx(['folders'], 'readwrite', (t) => t.objectStore('folders').delete(key));
  },
  async getFolders(acc) {
    return tx(['folders'], 'readonly', (t) => req(t.objectStore('folders').index('acc').getAll(acc)));
  },
  async addContacts(list) {
    if (!list.length) return;
    await tx(['contacts'], 'readwrite', async (t) => {
      const s = t.objectStore('contacts');
      for (const c of list) {
        if (!c.address) continue;
        const a = c.address.toLowerCase();
        const old = await req(s.get(a));
        s.put({ address: a, name: c.name || (old && old.name) || '', count: ((old && old.count) || 0) + 1, last: Date.now() });
      }
    });
  },
  async contacts() {
    return tx(['contacts'], 'readonly', (t) => req(t.objectStore('contacts').getAll()));
  },
  async kvGet(k) {
    const r = await tx(['kv'], 'readonly', (t) => req(t.objectStore('kv').get(k)));
    return r ? r.v : undefined;
  },
  async kvSet(k, v) {
    await tx(['kv'], 'readwrite', (t) => t.objectStore('kv').put({ k, v }));
  },
};
