// Plattformsadapter för Android (Capacitor + egen Java-plugin "NoixNative")
import { registerPlugin, CapacitorHttp } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { b64encode, b64decode } from '../core/bytes.js';

export async function androidPlatform() {
  const N = registerPlugin('NoixNative');
  const U = registerPlugin('NoixUpdate');
  const socks = new Map();   // id -> {data, close, error, queue}
  const servers = new Map(); // sid -> fn
  const handlerFor = (id) => {
    if (!socks.has(id)) socks.set(id, { queue: [] });
    return socks.get(id);
  };
  await N.addListener('sock', (m) => {
    const h = handlerFor(m.id);
    if (!h.data) { h.queue.push(m); return; }
    if (m.type === 'data') h.data(b64decode(m.data));
    else if (m.type === 'close') { h.close(h.err); socks.delete(m.id); }
    else if (m.type === 'error') h.err = new Error(m.error);
  });
  await N.addListener('srv', (m) => { const f = servers.get(m.sid); if (f) f(m.id, m.remote); });

  const rawFor = (id) => {
    const h = handlerFor(id);
    let onData = () => {}, onClose = () => {};
    h.data = (d) => onData(d);
    h.close = (e) => onClose(e);
    const flush = () => { const q = h.queue; h.queue = []; for (const m of q) { if (m.type === 'data') h.data(b64decode(m.data)); else if (m.type === 'close') h.close(h.err); else if (m.type === 'error') h.err = new Error(m.error); } };
    return {
      onData(f) { onData = f; flush(); },
      onClose(f) { onClose = f; },
      write(b) { N.write({ id, data: b64encode(b) }); },
      async startTls(host) { await N.startTls({ id, host }); },
      close() { N.close({ id }); },
    };
  };

  const info = await N.info();
  let lastBars = '';
  return {
    name: 'Android',
    deviceName: info.device || 'Android',
    update: {
      check: async () => { const r = await U.check(); return r && r.version ? r : null; },
      install: (info) => U.install({ url: info.url, sha256: info.sha256 }),
    },
    isMobile: true,
    net: {
      async connect({ host, port, tls }) {
        try { const r = await N.connect({ host, port, tls: !!tls }); return rawFor(r.id); }
        catch (e) { throw new Error(e.message || String(e)); }
      },
      async listen({ host, port }) {
        const r = await N.listen({ host: host || '0.0.0.0', port: port || 0 });
        let cb = () => {};
        servers.set(r.sid, (id, remote) => cb(rawFor(id), remote));
        return { port: r.port, onConnection(f) { cb = f; }, close() { N.unlisten({ sid: r.sid }); servers.delete(r.sid); } };
      },
      async localAddresses() { return (await N.addresses()).list || []; },
    },
    http: {
      async request({ method = 'GET', url, headers = {}, body }) {
        try {
          const r = await CapacitorHttp.request({ method, url, headers, data: body, responseType: 'text' });
          return { status: r.status, text: typeof r.data === 'string' ? r.data : JSON.stringify(r.data) };
        } catch (e) { return { status: 0, text: '', error: e.message }; }
      },
    },
    secure: {
      async encrypt(s) { return 'ks:' + (await N.encrypt({ text: s })).data; },
      async decrypt(s) {
        if (s.startsWith('ks:')) return (await N.decrypt({ data: s.slice(3) })).text;
        if (s.startsWith('plain:')) return s.slice(6);
        return s;
      },
    },
    openExternal: (url) => N.openUrl({ url }),
    async saveFile(name, bytes, mime) {
      const r = await N.saveDownload({ name, data: b64encode(bytes), mime: mime || 'application/octet-stream' });
      const { toast } = await import('../ui/state.js');
      toast('Sparad i Hämtade filer: ' + (r.name || name));
    },
    async openFile(name, bytes) {
      await N.openFile({ name, data: b64encode(bytes) });
    },
    notify: (title, body) => N.showNotification({ title, body }).catch(() => {}),
    requestCamera: () => N.requestCamera().catch(() => {}),
    setThemeColor: (vars, dark, screen = 'list') => {
      const key = JSON.stringify([vars.title, vars.read, vars.bg, vars.list, dark, screen]);
      if (key === lastBars) return; lastBars = key;
      const pick = (...c) => c.find((x) => /^#[0-9a-f]{6}$/i.test(x || '')) || (dark ? '#000000' : '#ffffff');
      const top = screen === 'list' ? pick(vars.title, vars.bg, vars.accent) : pick(vars.read, vars.list, vars.bg);
      return N.setBars({ color: top, bottom: screen === 'list' ? pick(vars.list, vars.bg, vars.title) : top, dark }).catch(() => {});
    },
    // Statusraden: on = dölj nu. mode/under sparas som start-läge.
    setFullscreen: (on, opts = {}) => N.setFullscreen({ on: !!on, ...opts }).then((r) => { if (r && r.sat != null) document.documentElement.style.setProperty('--sat', r.sat + 'px'); }).catch(() => {}),
    onFocusSync(fn) {
      document.addEventListener('visibilitychange', () => { if (!document.hidden) fn(); });
    },
    onBack(fn) { CapApp.addListener('backButton', () => { if (!fn()) CapApp.minimizeApp(); }); },
    window: null,
  };
}
