// Färdiga inställningar för kända e-postleverantörer.
// auth: 'password' | 'apppassword' | 'oauth-google' | 'oauth-microsoft'
export const PROVIDERS = [
  {
    id: 'gmail', name: 'Gmail', domains: ['gmail.com', 'googlemail.com'], color: '#ea4335',
    imap: { host: 'imap.gmail.com', port: 993, security: 'tls' },
    pop3: { host: 'pop.gmail.com', port: 995, security: 'tls' },
    smtp: { host: 'smtp.gmail.com', port: 465, security: 'tls' },
    auth: ['apppassword', 'oauth-google'],
    help: 'Gmail kräver ett appspecifikt lösenord (Google-konto → Säkerhet → Tvåstegsverifiering → Applösenord) eller inloggning med Google (OAuth).',
    helpUrl: 'https://myaccount.google.com/apppasswords',
    gmail: true,
  },
  {
    id: 'outlook', name: 'Outlook.com / Hotmail / Live', domains: ['outlook.com', 'hotmail.com', 'hotmail.se', 'live.com', 'live.se', 'msn.com', 'outlook.se'], color: '#0078d4',
    imap: { host: 'outlook.office365.com', port: 993, security: 'tls' },
    pop3: { host: 'outlook.office365.com', port: 995, security: 'tls' },
    smtp: { host: 'smtp-mail.outlook.com', port: 587, security: 'starttls' },
    auth: ['oauth-microsoft', 'password'],
    help: 'Microsoft har stängt av vanliga lösenord för IMAP på Outlook.com. Logga in med Microsoft (OAuth) – du behöver ett eget klient-ID, se Inställningar → Avancerat.',
  },
  {
    id: 'office365', name: 'Microsoft 365 (jobb/skola)', domains: [], color: '#d83b01',
    imap: { host: 'outlook.office365.com', port: 993, security: 'tls' },
    pop3: { host: 'outlook.office365.com', port: 995, security: 'tls' },
    smtp: { host: 'smtp.office365.com', port: 587, security: 'starttls' },
    auth: ['oauth-microsoft', 'password'],
    help: 'Microsoft 365 kräver oftast inloggning med Microsoft (OAuth).',
  },
  {
    id: 'yahoo', name: 'Yahoo Mail', domains: ['yahoo.com', 'yahoo.se', 'ymail.com', 'rocketmail.com'], color: '#6001d2',
    imap: { host: 'imap.mail.yahoo.com', port: 993, security: 'tls' },
    pop3: { host: 'pop.mail.yahoo.com', port: 995, security: 'tls' },
    smtp: { host: 'smtp.mail.yahoo.com', port: 465, security: 'tls' },
    auth: ['apppassword'],
    help: 'Yahoo kräver ett applösenord (Kontosäkerhet → Generera applösenord).',
    helpUrl: 'https://login.yahoo.com/account/security',
  },
  {
    id: 'icloud', name: 'iCloud Mail', domains: ['icloud.com', 'me.com', 'mac.com'], color: '#3693f3',
    imap: { host: 'imap.mail.me.com', port: 993, security: 'tls' },
    smtp: { host: 'smtp.mail.me.com', port: 587, security: 'starttls' },
    auth: ['apppassword'],
    userIsLocalPart: false,
    help: 'iCloud kräver ett appspecifikt lösenord från appleid.apple.com → Inloggning och säkerhet.',
    helpUrl: 'https://appleid.apple.com/account/manage',
  },
  {
    id: 'aol', name: 'AOL Mail', domains: ['aol.com', 'aim.com'], color: '#3d6fe0',
    imap: { host: 'imap.aol.com', port: 993, security: 'tls' },
    pop3: { host: 'pop.aol.com', port: 995, security: 'tls' },
    smtp: { host: 'smtp.aol.com', port: 465, security: 'tls' },
    auth: ['apppassword'],
    help: 'AOL kräver ett applösenord.',
  },
  {
    id: 'gmx', name: 'GMX', domains: ['gmx.com', 'gmx.net', 'gmx.de', 'gmx.at', 'gmx.ch'], color: '#1c449b',
    imap: { host: 'imap.gmx.com', port: 993, security: 'tls' },
    pop3: { host: 'pop.gmx.com', port: 995, security: 'tls' },
    smtp: { host: 'mail.gmx.com', port: 587, security: 'starttls' },
    auth: ['password'],
    help: 'Aktivera POP3/IMAP i GMX webbinställningar först.',
  },
  {
    id: 'webde', name: 'WEB.DE', domains: ['web.de'], color: '#ffd800',
    imap: { host: 'imap.web.de', port: 993, security: 'tls' },
    pop3: { host: 'pop3.web.de', port: 995, security: 'tls' },
    smtp: { host: 'smtp.web.de', port: 587, security: 'starttls' },
    auth: ['password'],
  },
  {
    id: 'zoho', name: 'Zoho Mail', domains: ['zoho.com', 'zohomail.com', 'zohomail.eu'], color: '#e42527',
    imap: { host: 'imap.zoho.eu', port: 993, security: 'tls' },
    pop3: { host: 'pop.zoho.eu', port: 995, security: 'tls' },
    smtp: { host: 'smtp.zoho.eu', port: 465, security: 'tls' },
    auth: ['apppassword', 'password'],
    help: 'För zoho.com-konton utanför EU: byt .eu mot .com i servernamnen.',
  },
  {
    id: 'yandex', name: 'Yandex', domains: ['yandex.com', 'yandex.ru', 'ya.ru'], color: '#fc3f1d',
    imap: { host: 'imap.yandex.com', port: 993, security: 'tls' },
    pop3: { host: 'pop.yandex.com', port: 995, security: 'tls' },
    smtp: { host: 'smtp.yandex.com', port: 465, security: 'tls' },
    auth: ['apppassword'],
  },
  {
    id: 'mailru', name: 'Mail.ru', domains: ['mail.ru', 'inbox.ru', 'list.ru', 'bk.ru'], color: '#005ff9',
    imap: { host: 'imap.mail.ru', port: 993, security: 'tls' },
    pop3: { host: 'pop.mail.ru', port: 995, security: 'tls' },
    smtp: { host: 'smtp.mail.ru', port: 465, security: 'tls' },
    auth: ['apppassword'],
  },
  {
    id: 'fastmail', name: 'Fastmail', domains: ['fastmail.com', 'fastmail.fm'], color: '#0067b9',
    imap: { host: 'imap.fastmail.com', port: 993, security: 'tls' },
    pop3: { host: 'pop.fastmail.com', port: 995, security: 'tls' },
    smtp: { host: 'smtp.fastmail.com', port: 465, security: 'tls' },
    auth: ['apppassword'],
  },
  {
    id: 'proton', name: 'Proton Mail (via Bridge)', domains: ['proton.me', 'protonmail.com', 'pm.me'], color: '#6d4aff',
    imap: { host: '127.0.0.1', port: 1143, security: 'starttls' },
    smtp: { host: '127.0.0.1', port: 1025, security: 'starttls' },
    auth: ['password'],
    help: 'Proton Mail fungerar bara via Proton Mail Bridge på datorn. Använd lösenordet som Bridge visar.',
  },
  {
    id: 'mailbox', name: 'mailbox.org', domains: ['mailbox.org'], color: '#3cb371',
    imap: { host: 'imap.mailbox.org', port: 993, security: 'tls' },
    pop3: { host: 'pop3.mailbox.org', port: 995, security: 'tls' },
    smtp: { host: 'smtp.mailbox.org', port: 465, security: 'tls' },
    auth: ['password'],
  },
  {
    id: 'posteo', name: 'Posteo', domains: ['posteo.de', 'posteo.net'], color: '#f5b400',
    imap: { host: 'posteo.de', port: 993, security: 'tls' },
    pop3: { host: 'posteo.de', port: 995, security: 'tls' },
    smtp: { host: 'posteo.de', port: 465, security: 'tls' },
    auth: ['password'],
  },
  {
    id: 'one', name: 'one.com', domains: [], color: '#76b82a',
    imap: { host: 'imap.one.com', port: 993, security: 'tls' },
    pop3: { host: 'pop.one.com', port: 995, security: 'tls' },
    smtp: { host: 'send.one.com', port: 465, security: 'tls' },
    auth: ['password'],
  },
  {
    id: 'loopia', name: 'Loopia', domains: [], color: '#e2007a',
    imap: { host: 'mailcluster.loopia.se', port: 993, security: 'tls' },
    pop3: { host: 'mailcluster.loopia.se', port: 995, security: 'tls' },
    smtp: { host: 'mailcluster.loopia.se', port: 465, security: 'tls' },
    auth: ['password'],
  },
  {
    id: 'binero', name: 'Binero', domains: [], color: '#1a3e5c',
    imap: { host: 'imap.binero.se', port: 993, security: 'tls' },
    pop3: { host: 'pop3.binero.se', port: 995, security: 'tls' },
    smtp: { host: 'smtp.binero.se', port: 587, security: 'starttls' },
    auth: ['password'],
  },
  {
    id: 'custom-imap', name: 'Annan (IMAP)', domains: [], custom: 'imap', color: '#888',
    auth: ['password'],
  },
  {
    id: 'custom-pop3', name: 'Annan (POP3)', domains: [], custom: 'pop3', color: '#888',
    auth: ['password'],
  },
];

export function providerForEmail(email) {
  const d = String(email || '').split('@')[1];
  if (!d) return null;
  return PROVIDERS.find((p) => p.domains.includes(d.toLowerCase())) || null;
}

export function providerById(id) { return PROVIDERS.find((p) => p.id === id) || null; }
