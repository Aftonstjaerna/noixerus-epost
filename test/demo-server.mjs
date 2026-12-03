// Testservrar med svenska exempelbrev för att prova gränssnittet
import { createRequire } from 'node:module';
import { SMTPServer } from 'smtp-server';
const require = createRequire(import.meta.url);
const hoodiecrow = require('hoodiecrow-imap');

const day = 864e5;
const now = Date.now();
const d = (ago) => new Date(now - ago).toUTCString().replace('GMT', '+0000');
let n = 0;
const mk = (from, subj, body, ago, { html, flags = [], extra = '', reply, att, to = 'Noixerus Testsson <test@noixerus.se>' } = {}) => {
  n++;
  const id = `<demo${n}@exempel.se>`;
  const enc = (s) => /[^\x00-\x7f]/.test(s) ? '=?UTF-8?B?' + Buffer.from(s).toString('base64') + '?=' : s;
  const encAddr = (a) => a.replace(/^([^<]+)</, (m, nm) => enc(nm.trim()) + ' <');
  let h = `From: ${encAddr(from)}\r\nTo: ${encAddr(to)}\r\nSubject: ${enc(subj)}\r\nDate: ${d(ago)}\r\nMessage-ID: ${id}\r\nMIME-Version: 1.0\r\n${reply ? `In-Reply-To: ${reply}\r\nReferences: ${reply}\r\n` : ''}${extra}`;
  let raw;
  if (att) {
    raw = h + `Content-Type: multipart/mixed; boundary="B"\r\n\r\n--B\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from(body).toString('base64')}\r\n--B\r\nContent-Type: ${att.type}; name="${att.name}"\r\nContent-Disposition: attachment; filename="${att.name}"\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from(att.data).toString('base64')}\r\n--B--\r\n`;
  } else if (html) {
    raw = h + `Content-Type: multipart/alternative; boundary="A"\r\n\r\n--A\r\nContent-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from(body).toString('base64')}\r\n--A\r\nContent-Type: text/html; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from(html).toString('base64')}\r\n--A--\r\n`;
  } else raw = h + `Content-Type: text/plain; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${Buffer.from(body).toString('base64')}\r\n`;
  return { raw, flags, internaldate: new Date(now - ago), id };
};

const news = `<div style="font-family:Arial;max-width:600px;margin:auto"><div style="background:#0b6e4f;color:#fff;padding:24px;border-radius:8px 8px 0 0"><h1 style="margin:0">Veckans erbjudanden</h1><p>Handla smart i december</p></div><div style="padding:20px;border:1px solid #ddd;border-top:0"><h2>Julmust 1,5 l – 19,90 kr</h2><p>Gäller torsdag–söndag. Max 6 per hushåll.</p><img src="https://exempel.se/bild.jpg" width="300" alt="Bild"><p><a href="https://exempel.se/erbjudanden" style="background:#0b6e4f;color:#fff;padding:10px 18px;border-radius:6px;text-decoration:none">Se alla erbjudanden</a></p></div></div>`;
const t1 = mk('Åsa Lindqvist <asa.lindqvist@fridautbildning.se>', 'Planering inför nationella proven', 'Hej!\n\nKan vi ses på torsdag efter lunch och gå igenom planeringen inför de nationella proven i matematik? Jag har gjort ett utkast till schema för rättningen.\n\nHälsningar\nÅsa', 3 * day);
const inbox = [
  mk('Kalle Persson <kalle.persson@exempel.se>', 'Fikat på fredag', 'Hej!\n\nPåminnelse om att det är din tur att ta med fika på fredag. Kanelbullar brukar gå hem 😊\n\n/Kalle', 40 * 60e3),
  mk('ICA Kvantum <nyhetsbrev@ica-exempel.se>', 'Veckans erbjudanden – julmust och skinka', 'Veckans erbjudanden. Julmust 19,90 kr.', 3 * 3600e3, { html: news, extra: 'List-Unsubscribe: <https://exempel.se/avsluta>\r\n' }),
  mk('Skolverket <info@skolverket-exempel.se>', 'Nytt bedömningsstöd i matematik åk 7–9', 'Nu finns nytt bedömningsstöd publicerat för matematik i årskurs 7–9. Läs mer på webbplatsen.', 5 * 3600e3, { flags: ['\\Seen'] }),
  mk('Maria Ek <maria.ek@exempel.se>', 'Kvitto och underlag till resan', 'Hej,\n\nHär kommer kvittot från bussbolaget som en bilaga.\n\nMvh Maria', 9 * 3600e3, { att: { name: 'kvitto-buss.pdf', type: 'application/pdf', data: '%PDF-1.4 testdata' }, flags: ['\\Flagged'] }),
  mk('Erik Sjöberg <erik@sjoberg-exempel.se>', 'Re: Planering inför nationella proven', 'Låter bra, jag kan också vara med på torsdag!\n\n> Kan vi ses på torsdag efter lunch?', 1.2 * day, { reply: t1.id }),
  mk('Microsoft-kontoteamet <konto@microsoft-exempel.com>', 'Ny inloggning på ditt konto', 'Vi har upptäckt en ny inloggning från Windows 11 i Göteborg, Sverige.', 1.5 * day, { flags: ['\\Seen'] }),
  mk('Lisa Nordin <lisa.nordin@fridautbildning.se>', 'Matteprovet åk 9 – facit klart', 'Hej!\n\nFacit till provet om linjära funktioner är klart. Jag har lagt det i den delade mappen.\n\nLisa', 2 * day, { flags: ['\\Seen', '\\Answered'] }),
  t1,
  mk('Postnord <info@postnord-exempel.se>', 'Ditt paket är på väg', 'Ditt paket med kolli-ID 00340 är på väg och beräknas levereras imorgon.', 3.4 * day, { flags: ['\\Seen'] }),
  mk('Föräldraföreningen <styrelse@foreningen-exempel.se>', 'Julmarknad den 14 december', 'Välkommen till årets julmarknad! Vi behöver hjälp med lotterier och glöggförsäljning.', 4 * day, { flags: ['\\Seen'] }),
  mk('Anders Holm <anders.holm@exempel.se>', 'Bilder från studieresan', 'Här kommer några bilder från resan till Universeum!', 5 * day, { flags: ['\\Seen'], att: { name: 'universeum.jpg', type: 'image/jpeg', data: 'JFIF testbild' } }),
  mk('Biblioteket <bibliotek@stad-exempel.se>', 'Påminnelse: lånetid går ut', 'Lånetiden för "Matematikens historia" går ut om tre dagar.', 6 * day, { flags: ['\\Seen'] }),
  mk('Sara Wikström <sara@wikstrom-exempel.se>', 'Middag på lördag?', 'Hej! Vill ni komma på middag på lördag vid sju? Vi bjuder på älggryta.', 7 * day, { flags: ['\\Seen'] }),
  mk('GitHub <noreply@github-exempel.com>', '[noixerus] Ny version publicerad', 'Version 0.1 av Noixerus E-post har publicerats.', 8 * day, { flags: ['\\Seen'] }),
  mk('Tågbolaget <biljett@tag-exempel.se>', 'Din biljett Göteborg–Stockholm', 'Avgång 07:12 från Göteborg C, vagn 4, plats 32.', 10 * day, { flags: ['\\Seen'] }),
];
for (let i = 0; i < 40; i++) inbox.push(mk(`Nyhetsbrev ${i + 1} <nyheter${i}@exempel.se>`, `Månadsbrev nummer ${i + 1}`, 'Äldre brev för att fylla listan. Lorem ipsum dolor sit amet.', (12 + i) * day, { flags: ['\\Seen'] }));

const storage = {
  INBOX: { messages: inbox },
  '': { separator: '/', folders: {
    Skickat: { 'special-use': '\\Sent', messages: [mk('Noixerus Testsson <test@noixerus.se>', 'Re: Fikat på fredag', 'Jag tar med kanelbullar!', 30 * 60e3, { flags: ['\\Seen'], to: 'Kalle Persson <kalle.persson@exempel.se>' })] },
    Utkast: { 'special-use': '\\Drafts', messages: [] },
    Papperskorg: { 'special-use': '\\Trash', messages: [] },
    'Skr&AOQ-ppost': { 'special-use': '\\Junk', messages: [mk('Vinnare <win@spam-exempel.biz>', 'Du har vunnit 1 000 000 kr!!!', 'Klicka här.', 2 * day)] },
    Arkiv: { 'special-use': '\\Archive', messages: [] },
    Jobbet: { messages: [], folders: { Prov: { messages: [mk('Lisa Nordin <lisa.nordin@fridautbildning.se>', 'Provresultat åk 7', 'Resultaten är inlagda.', 9 * day, { flags: ['\\Seen'] })] }, Schema: { messages: [] } } },
    Kvitton: { messages: [] },
  } },
};
const server = hoodiecrow({ plugins: ['ID', 'STARTTLS', 'SPECIAL-USE', 'MOVE', 'UIDPLUS', 'LITERALPLUS', 'IDLE'], storage });
server.listen(Number(process.env.IMAP_PORT || 11143), () => console.log('IMAP på', process.env.IMAP_PORT || 11143));
const smtp = new SMTPServer({ authOptional: true, disabledCommands: ['STARTTLS'], onAuth(a, s, cb) { cb(null, { user: a.username }); }, onData(stream, s, cb) { stream.on('data', () => {}); stream.on('end', () => { console.log('SMTP: tog emot brev till', s.envelope.rcptTo.map((r) => r.address).join(', ')); cb(); }); } });
smtp.listen(Number(process.env.SMTP_PORT || 11025), () => console.log('SMTP på', process.env.SMTP_PORT || 11025));
