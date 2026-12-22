// Plattformsadapter för Electron (Windows, macOS och Linux) – pratar med preload.cjs
export function electronPlatform() {
  const N = window.noixNative;
  const rawFor = (id) => {
    let onData = () => {}, onClose = () => {};
    const buf = [];
    let closed = false, closeErr = null;
    N.sockOn(id, (d) => onData(d), () => { closed = true; onClose(closeErr); }, (e) => { closeErr = new Error(e); });
    return {
      onData(f) { onData = f; },
      onClose(f) { onClose = f; if (closed) f(closeErr); },
      write(b) { N.write(id, b); },
      startTls(host) { return N.startTls(id, host); },
      close() { N.close(id); },
    };
  };
  const p = {
    name: navigator.platform.includes('Mac') ? 'macOS' : navigator.platform.includes('Linux') ? 'Linux' : 'Windows',
    deviceName: navigator.platform.includes('Mac') ? 'Mac' : 'PC',
    net: {
      async connect(opts) {
        try { return rawFor(await N.connect(opts)); }
        catch (e) { throw new Error(String(e.message || e).replace(/^Error invoking remote method '[^']*': (Error: )?/, '')); }
      },
      async listen(opts) {
        const { sid, port } = await N.listen(opts);
        let cb = () => {};
        N.onServer(sid, (id, remote) => cb(rawFor(id), remote));
        return { port, onConnection(f) { cb = f; }, close() { N.unlisten(sid); } };
      },
      localAddresses: () => N.addresses(),
    },
    http: { request: (r) => N.http(r) },
    secure: { encrypt: (s) => N.encrypt(s), decrypt: (s) => N.decrypt(s) },
    openExternal: (u) => N.openExternal(u),
    saveFile: (name, bytes) => N.saveFile(name, bytes),
    openFile: (name, bytes) => N.openFile(name, bytes),
    print: (html) => N.print(html),
    notify(title, body) { try { new Notification(title, { body, silent: true }); } catch (e) {} },
    onOpenUrl(fn) { N.onMailto(fn); N.info().then((i) => i.mailto && fn(i.mailto)); },
    // Hämta post när fönstret visas eller får fokus igen (samma som på Android)
    onFocusSync(fn) {
      document.addEventListener('visibilitychange', () => { if (!document.hidden) fn(); });
      window.addEventListener('focus', () => fn());
    },
    window: {
      minimize: () => N.win('min'),
      maximize: () => N.win('max'),
      close: () => N.win('close'),
      quit: () => N.win('quit'),
      openWindow: (query, opts) => N.win('open', query, opts),
      setFrame: (f) => N.win('frame', f),
    },
    update: {
      check: () => N.updCheck(),
      install: (info) => N.updInstall(info),
    },
    isMobile: false,
  };
  p.init = async () => { const i = await N.info(); p.deviceName = i.device || p.deviceName; };
  return p;
}
