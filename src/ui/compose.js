// Skapar utkaststillstånd för nya brev, svar och vidarebefordringar, och bestämmer var de öppnas.
import DOMPurify from 'dompurify';
import { getAccounts, getAccount } from '../core/accounts.js';
import { mail } from '../core/mail.js';
import { store } from '../core/store.js';
import { platform } from '../core/platform.js';
import { randomId } from '../core/bytes.js';
import { textToHtml, parseAddresses } from '../core/mime.js';
import { getSettings, effective } from './settings.js';
import { app, bump, errToast } from './state.js';
import { esc, fmtFull, addrStr } from './util.js';

export function defaultAccount() {
  const v = app.view;
  if (v.accountId && getAccount(v.accountId)) return getAccount(v.accountId);
  return getAccounts().find((a) => a.enabled) || getAccounts()[0];
}

function sigHtml(acc) {
  if (!acc || !acc.signature) return '';
  const s = acc.signature;
  return '<div class="noix-sig">-- <br>' + (/<[a-z][\s\S]*>/i.test(s) ? DOMPurify.sanitize(s) : textToHtml(s)) + '</div>';
}
function sigText(acc) { return acc && acc.signature ? '\n-- \n' + acc.signature.replace(/<[^>]+>/g, '') : ''; }

export function newDraft(patch = {}) {
  const s = getSettings();
  const acc = patch.accountId ? getAccount(patch.accountId) : defaultAccount();
  const format = patch.format || s.composeFormat;
  return {
    id: 'c' + randomId(5),
    accountId: acc ? acc.id : null,
    to: [], cc: [], bcc: [],
    subject: '',
    format,
    html: format === 'html' ? '<p><br></p>' + (sigHtml(acc) ? '<p><br></p>' + sigHtml(acc) : '') : '',
    text: format === 'text' ? '\n' + sigText(acc) : '',
    attachments: [],
    showCc: false, showBcc: false,
    priority: '', receipt: false,
    ...patch,
  };
}

function quoteHeader(m) {
  const s = getSettings();
  return (s.quoteHeader || 'Den {datum} skrev {namn}:').replace('{datum}', fmtFull(m.date)).replace('{namn}', m.fromName || m.fromAddr).replace('{adress}', m.fromAddr);
}

function prefix(p, subj) {
  const re = new RegExp('^\\s*' + p + '\\s*:', 'i');
  return re.test(subj || '') ? subj : `${p}: ${subj || ''}`;
}

// Hittar vilket av mina konton/adresser brevet skickades till
function myAccountFor(m) {
  const acc = getAccount(m.accountId);
  return acc || defaultAccount();
}

export async function replyDraft(m, mode) {
  let parsed;
  try { ({ parsed } = await mail.openMessage(m)); } catch (e) { errToast(e); return null; }
  const acc = myAccountFor(m);
  const s = getSettings();
  const mine = new Set(getAccounts().map((a) => a.email.toLowerCase()));
  const format = s.composeFormat;
  const origHtml = parsed.html ? DOMPurify.sanitize(parsed.html, { FORBID_TAGS: ['style', 'script'], FORCE_BODY: true }) : textToHtml(parsed.text || '');
  const origText = parsed.text || '';
  let to = [], cc = [], subject, html, text, attachments = [];
  const head = quoteHeader(m);
  if (mode === 'forward') {
    subject = prefix('VB', m.subject);
    const fh = ['---------- Vidarebefordrat meddelande ----------', `Från: ${addrStr({ name: m.fromName, address: m.fromAddr })}`, `Datum: ${fmtFull(m.date)}`, `Ämne: ${m.subject}`, `Till: ${(m.to || []).map(addrStr).join(', ')}`];
    html = `<p><br></p>${sigHtml(acc)}<p><br></p><div>${fh.map(esc).join('<br>')}<br><br>${origHtml}</div>`;
    text = `\n${sigText(acc)}\n\n${fh.join('\n')}\n\n${origText}`;
    attachments = (parsed.attachments || []).filter((a) => a.disposition === 'attachment' || !a.contentId).map((a) => ({ filename: a.filename || 'bilaga', contentType: a.mimeType, content: new Uint8Array(a.content) }));
  } else {
    subject = prefix('SV', m.subject);
    const replyTo = m.replyTo && m.replyTo.length ? m.replyTo : [{ name: m.fromName, address: m.fromAddr }];
    to = replyTo;
    if (mode === 'all') {
      const seen = new Set([...to.map((a) => a.address.toLowerCase()), ...mine]);
      for (const a of [...(m.to || []), ...(m.cc || [])]) {
        if (!a.address || seen.has(a.address.toLowerCase())) continue;
        seen.add(a.address.toLowerCase());
        cc.push(a);
      }
      // om jag själv skickade originalet: svara till dess mottagare
      if (mine.has((m.fromAddr || '').toLowerCase())) { to = m.to || []; }
    } else if (mine.has((m.fromAddr || '').toLowerCase())) to = m.to || to;
    const quoted = `<p>${esc(head)}</p><blockquote type="cite">${origHtml}</blockquote>`;
    const qText = head + '\n' + origText.split('\n').map((l) => '> ' + l).join('\n');
    if (s.replyPosition === 'bottom') {
      html = `${quoted}<p><br></p>${sigHtml(acc)}`;
      text = `${qText}\n\n${sigText(acc)}`;
    } else {
      html = `<p><br></p>${sigHtml(acc)}<p><br></p>${quoted}`;
      text = `\n${sigText(acc)}\n\n${qText}`;
    }
  }
  const refs = [m.references, m.msgId].filter(Boolean).join(' ').trim();
  return newDraft({
    accountId: acc && acc.id, to, cc, subject, format, html: format === 'html' ? html : '', text: format === 'text' ? text : '',
    attachments, inReplyTo: mode === 'forward' ? undefined : m.msgId, references: mode === 'forward' ? undefined : refs,
    answeredKey: m.key, forwarded: mode === 'forward', showCc: cc.length > 0,
  });
}

export async function draftFromExisting(m) {
  const { parsed } = await mail.openMessage(m);
  return newDraft({
    accountId: m.accountId,
    to: (parsed.to || []).map((a) => ({ name: a.name, address: a.address })),
    cc: (parsed.cc || []).map((a) => ({ name: a.name, address: a.address })),
    bcc: (parsed.bcc || []).map((a) => ({ name: a.name, address: a.address })),
    subject: parsed.subject || '',
    format: parsed.html ? 'html' : 'text',
    html: parsed.html ? DOMPurify.sanitize(parsed.html, { FORCE_BODY: true }) : '',
    text: parsed.html ? '' : parsed.text || '',
    attachments: (parsed.attachments || []).map((a) => ({ filename: a.filename || 'bilaga', contentType: a.mimeType, content: new Uint8Array(a.content) })),
    draftKey: m.key,
    showCc: !!(parsed.cc && parsed.cc.length),
  });
}

export function mailtoDraft(href) {
  const u = href.replace(/^mailto:/i, '');
  const [addr, q] = u.split('?');
  const p = new URLSearchParams(q || '');
  return newDraft({ to: parseAddresses(decodeURIComponent(addr || '')), subject: p.get('subject') || '', text: p.get('body') || '', html: p.get('body') ? textToHtml(p.get('body')) : undefined, cc: parseAddresses(p.get('cc') || '') });
}

// Öppna utkast på rätt ställe enligt inställningar och layout
export function openComposer(draft) {
  if (!draft) return;
  if (!draft.accountId) { errToast(new Error('Lägg till ett e-postkonto först.')); return; }
  const s = getSettings();
  const e = effective(s, app.mobile);
  let where = s.composeIn;
  if (where === 'auto') where = app.mobile ? 'inline' : e.layout === 'mdi' ? 'mdi' : platform.window && platform.window.openWindow ? 'window' : 'inline';
  if (where === 'window' && e.layout === 'mdi') where = 'mdi';
  if (where === 'window' && platform.window && platform.window.openWindow) {
    store.kvSet('compose.' + draft.id, draft)
      .then(() => platform.window.openWindow({ compose: draft.id }, { width: 820, height: 680, title: 'Nytt brev' }))
      .catch(() => { app.composers = [...app.composers, draft]; bump(); });
    return;
  }
  if (where === 'mdi') {
    const n = app.mdi.length;
    app.mdi = [...app.mdi, { id: draft.id, type: 'compose', draft, x: 60 + n * 24, y: 40 + n * 24, w: 640, h: 480, z: Date.now() }];
    bump();
    return;
  }
  app.composers = [...app.composers.filter((c) => c.id !== draft.id), draft];
  app.mobileScreen = 'compose';
  bump();
}

export function closeComposer(id) {
  app.composers = app.composers.filter((c) => c.id !== id);
  app.mdi = app.mdi.filter((w) => w.id !== id);
  if (app.mobileScreen === 'compose') app.mobileScreen = app.openKey ? 'message' : 'list';
  bump();
}
