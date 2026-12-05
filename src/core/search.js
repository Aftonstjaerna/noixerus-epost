// Sökning: tolkar en sökfråga och matchar mot lokalt sparade brev.
// Stöd: ord, "fraser", -utesluten, från: till: kopia: ämne: har:bilaga är:oläst är:flaggad
// före: efter: datum:idag/igår/vecka/månad  i:mapp  etikett:  konto:  större:1M  mindre:100k
// Engelska varianter (from: to: subject: has:attachment is:unread before: after: in: label:) fungerar också.

const ALIASES = {
  'från': 'from', from: 'from', av: 'from',
  till: 'to', to: 'to',
  kopia: 'cc', cc: 'cc',
  'ämne': 'subject', amne: 'subject', subject: 'subject',
  har: 'has', has: 'has',
  'är': 'is', ar: 'is', is: 'is',
  'före': 'before', fore: 'before', before: 'before',
  efter: 'after', after: 'after',
  datum: 'date', date: 'date',
  i: 'in', in: 'in', mapp: 'in',
  etikett: 'label', label: 'label',
  konto: 'account', account: 'account',
  'större': 'larger', storre: 'larger', larger: 'larger',
  mindre: 'smaller', smaller: 'smaller',
  bilaga: 'filename', filename: 'filename', fil: 'filename',
};

const hayCache = new WeakMap();
const shortCache = new Map();
function shortRe(v) {
  let r = shortCache.get(v);
  if (!r) { r = new RegExp('(^|[^\\p{L}\\p{N}])' + v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'u'); shortCache.set(v, r); }
  return r;
}
export function norm(s) { return String(s || '').toLowerCase(); }

export function parseQuery(q) {
  const terms = [];
  const re = /(-)?(?:([a-zåäöA-ZÅÄÖ]+):)?(?:"([^"]*)"|(\S+))/g;
  let m;
  while ((m = re.exec(q))) {
    const neg = !!m[1];
    let field = m[2] ? ALIASES[norm(m[2])] : null;
    let value = m[3] != null ? m[3] : m[4];
    if (m[2] && !field) { value = m[2] + ':' + value; field = null; } // okänt fält => vanligt ord
    if (!value && value !== '') continue;
    terms.push({ neg, field, value: norm(value), phrase: m[3] != null });
  }
  return terms;
}

function parseSize(s) {
  const m = /^(\d+(?:[.,]\d+)?)\s*([kmg]?)b?$/i.exec(s);
  if (!m) return 0;
  const n = parseFloat(m[1].replace(',', '.'));
  return n * ({ '': 1, k: 1024, m: 1048576, g: 1073741824 }[m[2].toLowerCase()]);
}

function parseDate(s) {
  const now = new Date();
  const d0 = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  switch (s) {
    case 'idag': case 'today': return [d0, d0 + 864e5];
    case 'igår': case 'igar': case 'yesterday': return [d0 - 864e5, d0];
    case 'vecka': case 'week': return [d0 - 7 * 864e5, d0 + 864e5];
    case 'månad': case 'manad': case 'month': return [d0 - 31 * 864e5, d0 + 864e5];
    case 'år': case 'ar': case 'year': return [d0 - 365 * 864e5, d0 + 864e5];
  }
  const t = Date.parse(s.length === 7 ? s + '-01' : s.length === 4 ? s + '-01-01' : s);
  if (isNaN(t)) return null;
  const end = s.length === 4 ? Date.parse(String(Number(s) + 1) + '-01-01') : s.length === 7 ? new Date(new Date(t).getFullYear(), new Date(t).getMonth() + 1, 1).getTime() : t + 864e5;
  return [t, end];
}

// m: meddelandeposten från store. ctx: {folderName(m), accountName(m)}
export function matches(m, terms, ctx = {}, hayStr) {
  for (const t of terms) {
    let ok;
    const v = t.value;
    switch (t.field) {
      case 'from': ok = norm(m.fromName).includes(v) || norm(m.fromAddr).includes(v); break;
      case 'to': ok = norm(m.toStr).includes(v); break;
      case 'cc': ok = norm(m.ccStr).includes(v); break;
      case 'subject': ok = norm(m.subject).includes(v); break;
      case 'has': ok = /^(bilaga|bilagor|attachment|fil)/.test(v) ? !!m.hasAtt : /^(stjärna|flagga|star)/.test(v) ? m.flags.includes('\\Flagged') : false; break;
      case 'is':
        if (/^(oläst|olast|unread|ny)/.test(v)) ok = !m.flags.includes('\\Seen');
        else if (/^(läst|last|read)/.test(v)) ok = m.flags.includes('\\Seen');
        else if (/^(flaggad|flagged|stjärna|starred|viktig)/.test(v)) ok = m.flags.includes('\\Flagged');
        else if (/^(besvarad|answered|replied)/.test(v)) ok = m.flags.includes('\\Answered');
        else ok = false;
        break;
      case 'before': { const d = parseDate(v); ok = d ? m.date < d[0] : true; break; }
      case 'after': { const d = parseDate(v); ok = d ? m.date >= d[1] - 864e5 : true; break; }
      case 'date': { const d = parseDate(v); ok = d ? m.date >= d[0] && m.date < d[1] : true; break; }
      case 'in': ok = norm(m.folder).includes(v) || norm(ctx.folderName ? ctx.folderName(m) : '').includes(v); break;
      case 'label': ok = (m.labels || []).some((l) => norm(l).includes(v)); break;
      case 'account': ok = norm(ctx.accountName ? ctx.accountName(m) : m.accountId).includes(v); break;
      case 'larger': ok = (m.size || 0) > parseSize(v); break;
      case 'smaller': ok = (m.size || 0) < parseSize(v); break;
      case 'filename': ok = norm(m.attNames).includes(v); break;
      default: {
        let hay = hayStr || hayCache.get(m);
        if (!hay) { hay = norm([m.subject, m.fromName, m.fromAddr, m.toStr, m.ccStr, m.attNames, m.text || m.snippet].join('\n')); hayCache.set(m, hay); }
        // korta sökord (t.ex. "3") måste stå i början av ett ord
        ok = v.length <= 2 ? shortRe(v).test(hay) : hay.includes(v);
      }
    }
    if (t.neg ? ok : !ok) return false;
  }
  return true;
}

// Markera sökträffar i en text (returnerar delar för UI)
export function highlightTerms(terms) {
  return terms.filter((t) => !t.neg && (!t.field || ['from', 'to', 'subject'].includes(t.field)) && t.value).map((t) => t.value);
}

// Översätt till IMAP SEARCH för sökning på servern. Returnerar array av strängar/literaler via argFn
export function toImapSearch(terms, argFn) {
  const out = [];
  const add = (...p) => { if (out.length) out.push(' '); out.push(...p); };
  const imapDate = (t) => { const d = new Date(t); return `${d.getDate()}-${['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]}-${d.getFullYear()}`; };
  for (const t of terms) {
    const neg = t.neg ? 'NOT ' : '';
    switch (t.field) {
      case 'from': add(neg + 'FROM ', argFn(t.value)); break;
      case 'to': add(neg + 'TO ', argFn(t.value)); break;
      case 'cc': add(neg + 'CC ', argFn(t.value)); break;
      case 'subject': add(neg + 'SUBJECT ', argFn(t.value)); break;
      case 'is':
        if (/^(oläst|olast|unread|ny)/.test(t.value)) add(t.neg ? 'SEEN' : 'UNSEEN');
        else if (/^(läst|last|read)/.test(t.value)) add(t.neg ? 'UNSEEN' : 'SEEN');
        else if (/^(flaggad|flagged|stjärna|starred|viktig)/.test(t.value)) add(t.neg ? 'UNFLAGGED' : 'FLAGGED');
        break;
      case 'before': { const d = parseDate(t.value); if (d) add(neg + 'BEFORE ' + imapDate(d[0])); break; }
      case 'after': { const d = parseDate(t.value); if (d) add(neg + 'SINCE ' + imapDate(d[1] - 864e5)); break; }
      case 'date': { const d = parseDate(t.value); if (d) add(neg + 'SINCE ' + imapDate(d[0]) + ' BEFORE ' + imapDate(d[1])); break; }
      case 'larger': add(neg + 'LARGER ' + Math.floor(parseSize(t.value))); break;
      case 'smaller': add(neg + 'SMALLER ' + Math.floor(parseSize(t.value))); break;
      case null: case undefined: add(neg + 'TEXT ', argFn(t.value)); break;
      default: break;
    }
  }
  if (!out.length) out.push('ALL');
  return out;
}
