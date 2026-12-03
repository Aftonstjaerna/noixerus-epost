// Plattformsbrygga. Fylls i av electron/preload, Android-pluginen eller Node (tester).
// platform.net.connect(opts) -> raw socket (se conn.js)
// platform.net.listen({host, port}) -> {port, onConnection(fn(raw, remoteAddr)), close()}
// platform.net.localAddresses() -> ['192.168.1.5', ...]
// platform.http.request({method, url, headers, body}) -> {status, headers, text}
// platform.secure.encrypt(str) / decrypt(str) -> str
// platform.openExternal(url), platform.saveFile(name, Uint8Array, mime), platform.notify(title, body)
// platform.window.{minimize, maximize, close, isMaximized, openWindow(query)}
export const platform = {
  name: 'okänd',
  net: null,
  http: null,
  secure: {
    async encrypt(s) { return 'plain:' + s; },
    async decrypt(s) { return s.startsWith('plain:') ? s.slice(6) : s; },
  },
  openExternal(url) { window.open(url, '_blank'); },
  async saveFile(name, bytes, mime) {
    const blob = new Blob([bytes], { type: mime || 'application/octet-stream' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  },
  notify(title, body) {
    try { if (window.Notification && Notification.permission === 'granted') new Notification(title, { body }); } catch (e) {}
  },
  window: null,
  isMobile: false,
  deviceName: 'Enhet',
};

export function setPlatform(p) {
  Object.assign(platform, p);
}
