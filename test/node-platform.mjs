// Plattformsbrygga för Node (tester). Samma API som Electron-varianten.
import net from 'node:net';
import tls from 'node:tls';
import os from 'node:os';
import 'fake-indexeddb/auto';
import { setPlatform } from '../src/core/platform.js';

const mem = {};
globalThis.localStorage = { getItem: (k) => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: (k) => { delete mem[k]; } };

export function wrap(sock) {
  let dataCb = () => {}, closeCb = () => {};
  let s = sock;
  const attach = (x) => {
    x.on('data', (b) => dataCb(new Uint8Array(b)));
    x.on('close', () => closeCb());
    x.on('error', (e) => closeCb(e));
  };
  attach(s);
  return {
    onData(f) { dataCb = f; }, onClose(f) { closeCb = f; },
    write(b) { s.write(Buffer.from(b)); },
    startTls(host) {
      return new Promise((res, rej) => {
        s.removeAllListeners('data'); s.removeAllListeners('close'); s.removeAllListeners('error');
        const t = tls.connect({ socket: s, servername: host, rejectUnauthorized: false }, () => res());
        t.once('error', rej);
        s = t; attach(t);
      });
    },
    close() { s.destroy(); },
  };
}

setPlatform({
  name: 'node',
  net: {
    connect({ host, port, tls: useTls }) {
      return new Promise((res, rej) => {
        const s = useTls ? tls.connect({ host, port, servername: host, rejectUnauthorized: false }) : net.connect({ host, port });
        s.once(useTls ? 'secureConnect' : 'connect', () => res(wrap(s)));
        s.once('error', rej);
      });
    },
    listen({ host = '0.0.0.0', port = 0 }) {
      return new Promise((res) => {
        let cb = () => {};
        const srv = net.createServer((s) => cb(wrap(s), s.remoteAddress));
        srv.listen(port, host, () => res({ port: srv.address().port, onConnection(f) { cb = f; }, close() { srv.close(); } }));
      });
    },
    localAddresses() {
      return Object.values(os.networkInterfaces()).flat().filter((i) => i && i.family === 'IPv4' && !i.internal).map((i) => i.address);
    },
  },
  http: {
    async request({ method = 'GET', url, headers, body }) {
      const r = await fetch(url, { method, headers, body });
      return { status: r.status, text: await r.text() };
    },
  },
});
globalThis.window = globalThis;
