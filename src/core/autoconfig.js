// Hittar serverinställningar automatiskt via Mozillas ISPDB och domänens autoconfig-fil.
import { platform } from './platform.js';

function pick(xml, tag) {
  const m = new RegExp(`<${tag}>([^<]*)</${tag}>`, 'i').exec(xml);
  return m ? m[1].trim() : '';
}

function parseServers(xml, kind) {
  const re = new RegExp(`<${kind}Server type="(imap|pop3|smtp)">([\\s\\S]*?)</${kind}Server>`, 'gi');
  const out = [];
  let m;
  while ((m = re.exec(xml))) {
    const body = m[2];
    const sock = pick(body, 'socketType').toUpperCase();
    out.push({
      type: m[1].toLowerCase(),
      host: pick(body, 'hostname'),
      port: Number(pick(body, 'port')),
      security: sock === 'SSL' ? 'tls' : sock === 'STARTTLS' ? 'starttls' : 'none',
      username: pick(body, 'username'),
      oauth: /OAuth2/i.test(body),
    });
  }
  return out;
}

export async function autoconfig(email) {
  const domain = String(email).split('@')[1];
  if (!domain || !platform.http) return null;
  const urls = [
    `https://autoconfig.thunderbird.net/v1.1/${encodeURIComponent(domain)}`,
    `https://autoconfig.${domain}/mail/config-v1.1.xml?emailaddress=${encodeURIComponent(email)}`,
    `https://${domain}/.well-known/autoconfig/mail/config-v1.1.xml`,
  ];
  for (const url of urls) {
    try {
      const r = await platform.http.request({ method: 'GET', url, timeout: 8000 });
      if (r.status !== 200 || !/clientConfig/i.test(r.text)) continue;
      const inc = parseServers(r.text, 'incoming');
      const out = parseServers(r.text, 'outgoing');
      const fill = (s) => s && { ...s, username: (s.username || '').replace('%EMAILADDRESS%', email).replace('%EMAILLOCALPART%', email.split('@')[0]).replace('%EMAILDOMAIN%', domain) };
      return {
        name: pick(r.text, 'displayName') || domain,
        imap: fill(inc.find((s) => s.type === 'imap' && s.security !== 'none') || inc.find((s) => s.type === 'imap')),
        pop3: fill(inc.find((s) => s.type === 'pop3' && s.security !== 'none') || inc.find((s) => s.type === 'pop3')),
        smtp: fill(out.find((s) => s.security !== 'none') || out[0]),
      };
    } catch (e) { /* prova nästa */ }
  }
  // gissning
  return {
    name: domain,
    guess: true,
    imap: { host: 'imap.' + domain, port: 993, security: 'tls', username: email },
    pop3: { host: 'pop.' + domain, port: 995, security: 'tls', username: email },
    smtp: { host: 'smtp.' + domain, port: 465, security: 'tls', username: email },
  };
}
