// OAuth2 (PKCE + loopback) för Google och Microsoft. Klient-ID anges av användaren under Inställningar → Avancerat.
import { platform } from './platform.js';
import { b64encode, randomBytes, enc, utf8 } from './bytes.js';

// Standard-klient-ID för Microsoft (appregistrering i Entra). Används om inget eget angetts under Inställningar.
export const MS_DEFAULT_CLIENT_ID = 'ed2f960f-28c0-46bb-8d10-0bc030f563bb';

export const OAUTH = {
  google: {
    authUrl: 'https://accounts.google.com/o/oauth2/v2/auth',
    tokenUrl: 'https://oauth2.googleapis.com/token',
    scope: 'https://mail.google.com/',
    extra: { access_type: 'offline', prompt: 'consent' },
  },
  microsoft: {
    authUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/authorize',
    tokenUrl: 'https://login.microsoftonline.com/common/oauth2/v2.0/token',
    scope: 'offline_access https://outlook.office.com/IMAP.AccessAsUser.All https://outlook.office.com/POP.AccessAsUser.All https://outlook.office.com/SMTP.Send',
    extra: { prompt: 'select_account' },
  },
};

const b64url = (b) => b64encode(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function sha256(str) {
  return new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(str)));
}

function form(obj) {
  return Object.entries(obj).filter(([, v]) => v != null && v !== '').map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v)).join('&');
}

// Startar inloggning i webbläsaren och väntar på svaret. Returnerar {accessToken, refreshToken, expires}
export async function oauthLogin(kind, client, loginHint) {
  const cfg = OAUTH[kind];
  const clientId = (client && client.clientId) || (kind === 'microsoft' ? MS_DEFAULT_CLIENT_ID : '');
  if (!clientId) throw new Error('Inget klient-ID för ' + (kind === 'google' ? 'Google' : 'Microsoft') + '. Lägg in det under Inställningar → Avancerat.');
  const verifier = b64url(randomBytes(32));
  const challenge = b64url(await sha256(verifier));
  const state = b64url(randomBytes(12));
  const server = await platform.net.listen({ host: '127.0.0.1', port: 0 });
  const redirect = `http://127.0.0.1:${server.port}/`;
  const url = cfg.authUrl + '?' + form({
    client_id: clientId, response_type: 'code', redirect_uri: redirect, scope: cfg.scope,
    code_challenge: challenge, code_challenge_method: 'S256', state, login_hint: loginHint, ...cfg.extra,
  });
  const codePromise = new Promise((resolve, reject) => {
    const timer = setTimeout(() => { server.close(); reject(new Error('Inloggningen tog för lång tid.')); }, 5 * 60000);
    server.onConnection((raw) => {
      let buf = '';
      raw.onData((b) => {
        buf += utf8(b);
        if (!buf.includes('\r\n')) return;
        const m = /^GET ([^ ]+) HTTP/.exec(buf);
        const q = new URLSearchParams(m ? (m[1].split('?')[1] || '') : '');
        const ok = q.get('code') && q.get('state') === state;
        const html = `<!doctype html><meta charset="utf-8"><title>Noixerus E-post</title><body style="font-family:sans-serif;text-align:center;padding:60px"><h2>${ok ? 'Klart! Du kan stänga det här fönstret och gå tillbaka till Noixerus E-post.' : 'Inloggningen avbröts.'}</h2></body>`;
        const body = enc.encode(html);
        raw.write(enc.encode(`HTTP/1.1 200 OK\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: ${body.length}\r\nConnection: close\r\n\r\n`));
        raw.write(body);
        setTimeout(() => raw.close(), 200);
        if (!m || m[1].startsWith('/favicon')) return;
        clearTimeout(timer);
        server.close();
        if (ok) resolve(q.get('code'));
        else reject(new Error(q.get('error_description') || q.get('error') || 'Inloggningen avbröts.'));
      });
      raw.onClose(() => {});
    });
  });
  platform.openExternal(url);
  const code = await codePromise;
  const r = await platform.http.request({
    method: 'POST', url: cfg.tokenUrl,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form({ client_id: clientId, client_secret: client.clientSecret, code, code_verifier: verifier, grant_type: 'authorization_code', redirect_uri: redirect }),
  });
  const j = JSON.parse(r.text || '{}');
  if (!j.access_token) throw new Error('Kunde inte hämta åtkomstnyckel: ' + (j.error_description || j.error || r.status));
  return { accessToken: j.access_token, refreshToken: j.refresh_token, expires: Date.now() + (j.expires_in || 3600) * 1000 - 60000 };
}

export async function oauthRefresh(kind, client, refreshToken) {
  const cfg = OAUTH[kind];
  const r = await platform.http.request({
    method: 'POST', url: cfg.tokenUrl,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form({ client_id: (client && client.clientId) || (kind === 'microsoft' ? MS_DEFAULT_CLIENT_ID : ''), client_secret: client.clientSecret, refresh_token: refreshToken, grant_type: 'refresh_token', scope: kind === 'microsoft' ? cfg.scope : undefined }),
  });
  const j = JSON.parse(r.text || '{}');
  if (!j.access_token) throw new Error('Inloggningen har gått ut – logga in igen (' + (j.error_description || j.error || r.status) + ')');
  return { accessToken: j.access_token, refreshToken: j.refresh_token || refreshToken, expires: Date.now() + (j.expires_in || 3600) * 1000 - 60000 };
}
