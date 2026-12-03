// Lokal lagring i IndexedDB: meddelanden (huvuden + text för sökning), råa brev, mappar och adresser.
let dbp = null;

export const boxKey = (acc, folder) => acc + '\u0001' + folder;
export const msgKey = (acc, folder, uid) => acc + '\u0001' + folder + '\u0001' + uid;

export function openDb(name = 'noixerus-epost') {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const r = indexedDB.open(name, 1);
    r.onupgradeneeded = () => {
      const db = r.result;
      const m = db.createObjectStore('messages', { keyPath: 'key' });
      m.createIndex('box', 'box');
      m.createIndex('acc', 'accountId');
      m.createIndex('msgid', 'msgId');
      db.createObjectStore('bodies', { keyPath: 'key' });
      const f = db.createObjectStore('folders', { keyPath: 'key' });
      f.createIndex('acc', 'accountId');
      db.createObjectStore('contacts', { keyPath: 'address' });
      db.createObjectStore('kv', { keyPath: 'k' });
    };
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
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

export const store = {
  async putMessages(list) {
    if (!list.length) return;
    await tx(['messages'], 'readwrite', (t) => { const s = t.objectStore('messages'); for (const m of list) s.put(m); });
  },
  async getMessage(key) {
    return tx(['messages'], 'readonly', (t) => req(t.objectStore('messages').get(key)));
  },
  async getBox(acc, folder) {
    return tx(['messages'], 'readonly', (t) => req(t.objectStore('messages').index('box').getAll(boxKey(acc, folder))));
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
  async updateMessage(key, patch) {
    return tx(['messages'], 'readwrite', async (t) => {
      const s = t.objectStore('messages');
      const m = await req(s.get(key));
      if (m) { Object.assign(m, patch); s.put(m); }
      return m;
    });
  },
  async deleteMessages(keys) {
    if (!keys.length) return;
    await tx(['messages', 'bodies'], 'readwrite', (t) => {
      const s = t.objectStore('messages'), b = t.objectStore('bodies');
      for (const k of keys) { s.delete(k); b.delete(k); }
    });
  },
  async clearBox(acc, folder) {
    const keys = (await this.getBox(acc, folder)).map((m) => m.key);
    await this.deleteMessages(keys);
  },
  async clearAccount(acc) {
    const keys = (await this.getAccountMessages(acc)).map((m) => m.key);
    await this.deleteMessages(keys);
    const f = await this.getFolders(acc);
    await tx(['folders'], 'readwrite', (t) => { for (const x of f) t.objectStore('folders').delete(x.key); });
  },
  async putBody(key, raw) {
    await tx(['bodies'], 'readwrite', (t) => t.objectStore('bodies').put({ key, raw }));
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
