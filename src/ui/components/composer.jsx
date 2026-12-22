import { useEffect, useRef, useState } from 'preact/hooks';
import { Icon } from '../icons.jsx';
import { app, bump, toast, errToast, refreshList, confirmDlg, openMenu, promptDlg } from '../state.js';
import { getSettings } from '../settings.js';
import { getAccounts, getAccount } from '../../core/accounts.js';
import { mail } from '../../core/mail.js';
import { store } from '../../core/store.js';
import { parseAddresses, htmlToText, textToHtml } from '../../core/mime.js';
import { fmtSize, modKey, MOD } from '../util.js';
import { closeComposer } from '../compose.js';

let contactCache = null;
async function contacts() {
  if (!contactCache) contactCache = (await store.contacts()).sort((a, b) => b.count - a.count || b.last - a.last);
  return contactCache;
}

const validEmail = (s) => /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(s);

function AddrField({ label, value, onChange, autoFocus, extra }) {
  const [text, setText] = useState('');
  const [sugg, setSugg] = useState([]);
  const [idx, setIdx] = useState(0);
  const inp = useRef();
  useEffect(() => { if (autoFocus && inp.current) inp.current.focus(); }, []);
  const commit = (t = text) => {
    const list = parseAddresses(t.replace(/;/g, ','));
    if (list.length) onChange([...value, ...list]);
    setText(''); setSugg([]);
  };
  const onInput = async (e) => {
    const t = e.target.value;
    if (/[,;]\s*$/.test(t)) { commit(t.replace(/[,;]\s*$/, '')); return; }
    setText(t);
    const q = t.trim().toLowerCase();
    if (q.length < 1) { setSugg([]); return; }
    const c = await contacts();
    setSugg(c.filter((x) => x.address.includes(q) || (x.name || '').toLowerCase().includes(q)).slice(0, 8));
    setIdx(0);
  };
  const pick = (c) => { onChange([...value, { name: c.name, address: c.address }]); setText(''); setSugg([]); inp.current && inp.current.focus(); };
  const onKey = (e) => {
    if (sugg.length && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { e.preventDefault(); setIdx((idx + (e.key === 'ArrowDown' ? 1 : -1) + sugg.length) % sugg.length); return; }
    if (e.key === 'Enter' || e.key === 'Tab') {
      if (sugg.length && text) { e.preventDefault(); pick(sugg[idx]); return; }
      if (text.trim()) { if (e.key === 'Enter') e.preventDefault(); commit(); }
    }
    if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1));
  };
  return (
    <div class="cfield">
      <label>{label}</label>
      <div class="addr-input" onClick={() => inp.current && inp.current.focus()}>
        {value.map((a, i) => (
          <span class={'addr-chip' + (validEmail(a.address) ? '' : ' bad')} title={a.address}>
            {a.name || a.address}
            <button onClick={(e) => { e.stopPropagation(); onChange(value.filter((_, j) => j !== i)); }}>×</button>
          </span>
        ))}
        <input ref={inp} value={text} onInput={onInput} onKeyDown={onKey} onBlur={() => setTimeout(() => { if (text.trim()) commit(); setSugg([]); }, 150)}
          onPaste={(e) => { const t = e.clipboardData.getData('text'); if (/[,;\n]/.test(t)) { e.preventDefault(); commit(t.replace(/\n/g, ',')); } }} />
        {sugg.length ? (
          <div class="suggest">
            {sugg.map((c, i) => <div class={i === idx ? 'on' : ''} onMouseDown={(e) => { e.preventDefault(); pick(c); }}>{c.name ? <b>{c.name} </b> : null}<span class="muted">{c.address}</span></div>)}
          </div>
        ) : null}
      </div>
      {extra}
    </div>
  );
}

function FormatBar({ editor, onAttach }) {
  const ex = (cmd, val) => { editor.current && editor.current.focus(); document.execCommand(cmd, false, val); };
  const fonts = ['Arial', 'Calibri', 'Georgia', 'Helvetica', 'Segoe UI', 'Tahoma', 'Times New Roman', 'Trebuchet MS', 'Verdana', 'Courier New', 'Comic Sans MS'];
  return (
    <div class="fmtbar">
      <select onChange={(e) => { ex('fontName', e.target.value); e.target.selectedIndex = 0; }} title="Typsnitt">
        <option>Typsnitt</option>{fonts.map((f) => <option style={{ fontFamily: f }}>{f}</option>)}
      </select>
      <select onChange={(e) => { ex('fontSize', e.target.value); e.target.selectedIndex = 0; }} title="Storlek">
        <option>Storlek</option><option value="1">Mycket liten</option><option value="2">Liten</option><option value="3">Normal</option><option value="4">Stor</option><option value="5">Större</option><option value="6">Mycket stor</option>
      </select>
      <span class="sp" />
      <button title={`Fet (${MOD}B)`} onMouseDown={(e) => { e.preventDefault(); ex('bold'); }}><Icon name="bold" size={16} /></button>
      <button title={`Kursiv (${MOD}I)`} onMouseDown={(e) => { e.preventDefault(); ex('italic'); }}><Icon name="italic" size={16} /></button>
      <button title={`Understruken (${MOD}U)`} onMouseDown={(e) => { e.preventDefault(); ex('underline'); }}><Icon name="underline" size={16} /></button>
      <button title="Genomstruken" onMouseDown={(e) => { e.preventDefault(); ex('strikeThrough'); }}><Icon name="strike" size={16} /></button>
      <label title="Textfärg" style={{ display: 'flex', alignItems: 'center', padding: '0 4px' }}><Icon name="textColor" size={16} /><input type="color" style={{ width: '22px', height: '20px', border: 0, padding: 0, background: 'transparent' }} onInput={(e) => ex('foreColor', e.target.value)} /></label>
      <span class="sp" />
      <button title="Punktlista" onMouseDown={(e) => { e.preventDefault(); ex('insertUnorderedList'); }}><Icon name="listUl" size={16} /></button>
      <button title="Numrerad lista" onMouseDown={(e) => { e.preventDefault(); ex('insertOrderedList'); }}><Icon name="listOl" size={16} /></button>
      <button title="Citat" onMouseDown={(e) => { e.preventDefault(); ex('formatBlock', 'blockquote'); }}><Icon name="quote" size={16} /></button>
      <button title="Länk" onMouseDown={async (e) => { e.preventDefault(); const sel = window.getSelection(); const r = sel.rangeCount ? sel.getRangeAt(0) : null; const u = await promptDlg('Länkadress:', 'https://'); if (u) { editor.current.focus(); if (r) { sel.removeAllRanges(); sel.addRange(r); } ex('createLink', u); } }}><Icon name="link" size={16} /></button>
      <button title="Infoga bild" onMouseDown={(e) => { e.preventDefault(); onAttach(true); }}><Icon name="image" size={16} /></button>
      <button title="Ta bort formatering" onMouseDown={(e) => { e.preventDefault(); ex('removeFormat'); }}><Icon name="clear" size={16} /></button>
    </div>
  );
}

// Kompakt formateringsrad för mobilen – en rad som går att svepa i sidled, visas när man skriver i brödtexten
function MobileFormatBar({ editor, onAttach }) {
  const ex = (cmd, val) => { editor.current && editor.current.focus(); document.execCommand(cmd, false, val); };
  const B = ({ icon, cmd, val, title }) => <button title={title} onPointerDown={(e) => { e.preventDefault(); ex(cmd, val); }}><Icon name={icon} size={20} /></button>;
  return (
    <div class="mfmt">
      <B icon="bold" cmd="bold" title="Fet" />
      <B icon="italic" cmd="italic" title="Kursiv" />
      <B icon="underline" cmd="underline" title="Understruken" />
      <B icon="listUl" cmd="insertUnorderedList" title="Punktlista" />
      <B icon="listOl" cmd="insertOrderedList" title="Numrerad lista" />
      <B icon="quote" cmd="formatBlock" val="blockquote" title="Citat" />
      <button title="Större text" onPointerDown={(e) => { e.preventDefault(); ex('fontSize', '5'); }}><b style={{ fontSize: '17px' }}>A</b><b style={{ fontSize: '11px' }}>+</b></button>
      <button title="Normal text" onPointerDown={(e) => { e.preventDefault(); ex('fontSize', '3'); }}><b style={{ fontSize: '14px' }}>A</b></button>
      {['#e53935', '#1e88e5', '#43a047', '#000000'].map((c) => <button title="Textfärg" onPointerDown={(e) => { e.preventDefault(); ex('foreColor', c); }}><span class="mdot" style={{ background: c }} /></button>)}
      <button title="Länk" onPointerDown={async (e) => { e.preventDefault(); const sel = window.getSelection(); const r = sel.rangeCount ? sel.getRangeAt(0) : null; const u = await promptDlg('Länkadress:', 'https://'); if (u) { editor.current.focus(); if (r) { sel.removeAllRanges(); sel.addRange(r); } ex('createLink', u); } }}><Icon name="link" size={20} /></button>
      <button title="Infoga bild" onPointerDown={(e) => { e.preventDefault(); onAttach(true); }}><Icon name="image" size={20} /></button>
      <B icon="clear" cmd="removeFormat" title="Ta bort formatering" />
    </div>
  );
}

export function Composer({ draft, onDone, standalone }) {
  const s = getSettings();
  const [d, setD] = useState(draft);
  const [busy, setBusy] = useState(false);
  const [drag, setDrag] = useState(false);
  const editor = useRef();
  const fileInp = useRef();
  const imgMode = useRef(false);
  const dirty = useRef(false);
  const draftKey = useRef(draft.draftKey || null);
  const accounts = getAccounts().filter((a) => a.enabled);
  const acc = getAccount(d.accountId) || accounts[0];

  const upd = (patch) => { dirty.current = true; setD((x) => ({ ...x, ...patch })); };

  useEffect(() => {
    if (d.format === 'html' && editor.current) {
      editor.current.innerHTML = d.html || '<p><br></p>';
      if (d.to.length) { editor.current.focus(); const r = document.createRange(); r.setStart(editor.current, 0); r.collapse(true); const sel = window.getSelection(); sel.removeAllRanges(); sel.addRange(r); }
    }
  }, [d.format]);

  const current = () => ({ ...d, html: d.format === 'html' && editor.current ? editor.current.innerHTML : d.html });

  // autospar
  useEffect(() => {
    if (!s.autosaveSeconds) return;
    const t = setInterval(() => { if (dirty.current && !busy) saveDraft(true); }, s.autosaveSeconds * 1000);
    return () => clearInterval(t);
  }, [d]);

  const build = () => {
    const c = current();
    const html = c.format === 'html' ? c.html : null;
    let text = c.format === 'html' ? htmlToText(html) : c.text;
    const attachments = [...c.attachments];
    let finalHtml = html;
    if (html) {
      // inbäddade bilder (data:-URL) => cid-bilagor
      let n = 0;
      finalHtml = html.replace(/<img([^>]*?)src="data:([^;"]+);base64,([^"]+)"/g, (m0, pre, mime, b64) => {
        const cid = `bild${++n}.${Date.now()}@noixerus`;
        const bin = atob(b64); const bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        attachments.push({ filename: `bild${n}.${(mime.split('/')[1] || 'png').replace('jpeg', 'jpg')}`, contentType: mime, content: bytes, cid });
        return `<img${pre}src="cid:${cid}"`;
      });
      finalHtml = `<!doctype html><html><head><meta charset="utf-8"></head><body style="font-family:${s.fontCompose || 'Arial, sans-serif'};">${finalHtml}</body></html>`;
    }
    return { to: c.to, cc: c.cc, bcc: c.bcc, subject: c.subject, text, html: finalHtml, attachments, inReplyTo: c.inReplyTo, references: c.references, answeredKey: c.answeredKey, forwarded: c.forwarded, priority: c.priority, readReceipt: c.receipt };
  };

  const saveDraft = async (silent) => {
    try {
      const k = await mail.saveDraft(acc, build(), draftKey.current);
      draftKey.current = k;
      dirty.current = false;
      if (!silent) toast('Utkastet sparades');
    } catch (e) { if (!silent) errToast(e); }
  };

  const close = async (force) => {
    if (!force && dirty.current) {
      const keep = await confirmDlg('Vill du spara brevet som utkast innan du stänger?', 'Spara utkast');
      if (keep) await saveDraft(true);
    }
    onDone ? onDone() : closeComposer(d.id);
  };

  const send = async () => {
    if (!acc) return errToast(new Error('Inget konto att skicka från.'));
    const msg = build();
    const all = [...msg.to, ...msg.cc, ...msg.bcc];
    if (!all.length) return errToast(new Error('Ange minst en mottagare.'));
    const bad = all.find((a) => !validEmail(a.address));
    if (bad) return errToast(new Error(`Adressen "${bad.address}" ser inte rätt ut.`));
    if (!msg.subject && s.confirmNoSubject && !(await confirmDlg('Brevet saknar ämne. Skicka ändå?', 'Skicka'))) return;
    setBusy(true);
    try {
      await mail.send(acc, msg);
      if (draftKey.current) { const old = await store.getMessage(draftKey.current); if (old) mail.remove([old], true).catch(() => {}); }
      toast('Brevet har skickats');
      contactCache = null;
      dirty.current = false;
      refreshList();
      onDone ? onDone() : closeComposer(d.id);
    } catch (e) {
      errToast(e);
      setBusy(false);
    }
  };

  const addFiles = async (files, inline) => {
    const list = [...files];
    for (const f of list) {
      const content = new Uint8Array(await f.arrayBuffer());
      if (inline && d.format === 'html' && /^image\//.test(f.type)) {
        const url = await new Promise((r) => { const fr = new FileReader(); fr.onload = () => r(fr.result); fr.readAsDataURL(f); });
        editor.current.focus();
        document.execCommand('insertImage', false, url);
        dirty.current = true;
      } else {
        setD((x) => ({ ...x, attachments: [...x.attachments, { filename: f.name, contentType: f.type || 'application/octet-stream', content }] }));
        dirty.current = true;
      }
    }
  };

  const onKey = (e) => {
    if (e.key === 'Enter' && modKey(e) && s.ctrlEnterSends) { e.preventDefault(); send(); }
    if (e.key === 's' && modKey(e)) { e.preventDefault(); saveDraft(); }
    if (e.key === 'Escape' && !e.target.closest('.addr-input')) close();
  };

  const switchFormat = (f) => {
    if (f === d.format) return;
    if (f === 'text') upd({ format: 'text', text: htmlToText(editor.current ? editor.current.innerHTML : d.html) });
    else upd({ format: 'html', html: textToHtml(d.text) });
  };

  const total = d.attachments.reduce((n, a) => n + a.content.length, 0);
  const [bodyFocus, setBodyFocus] = useState(false);
  const optionsMenu = (e) => openMenu(e, [
    { label: 'Spara utkast', action: () => saveDraft() },
    '-',
    { label: 'Formaterad text', check: d.format === 'html', action: () => switchFormat('html') },
    { label: 'Ren text', check: d.format === 'text', action: () => switchFormat('text') },
    '-',
    { label: 'Hög prioritet', check: d.priority === 'high', action: () => upd({ priority: d.priority === 'high' ? '' : 'high' }) },
    { label: 'Begär läskvitto', check: !!d.receipt, action: () => upd({ receipt: !d.receipt }) },
    '-',
    { label: 'Kasta brevet', action: async () => { if (!dirty.current || await confirmDlg('Kasta brevet utan att spara?', 'Kasta')) close(true); } },
  ]);

  const attsView = d.attachments.length ? (
    <div class="catts">
      {d.attachments.map((a, i) => (
        <div class="att"><Icon name="attach" size={14} /><span class="nm">{a.filename}</span><span class="sz">{fmtSize(a.content.length)}</span>
          <button class="iconbtn" onClick={() => upd({ attachments: d.attachments.filter((_, j) => j !== i) })}><Icon name="close" size={12} /></button></div>
      ))}
      <span class="muted" style={{ alignSelf: 'center', fontSize: '.85em' }}>Totalt {fmtSize(total)}{total > 20 * 1048576 ? ' – många e-posttjänster tar inte emot så stora brev' : ''}</span>
    </div>
  ) : null;

  if (app.mobile) {
    const title = d.forwarded ? 'Vidarebefordra' : d.inReplyTo ? 'Svara' : 'Nytt brev';
    return (
      <div class="composer mcomposer" onKeyDown={onKey}>
        <div class="mc-top">
          <button class="mc-ic" onClick={() => close()} title="Tillbaka"><Icon name="back" size={22} /></button>
          <div class="mc-title">{title}</div>
          <button class="mc-ic" onClick={() => { imgMode.current = false; fileInp.current.click(); }} title="Bifoga"><Icon name="attach" size={22} /></button>
          <button class="mc-ic mc-send" disabled={busy} onClick={send} title="Skicka"><Icon name="send" size={22} /></button>
          <button class="mc-ic" onClick={optionsMenu} title="Mer"><Icon name="more" size={22} /></button>
        </div>
        <div class="mc-scroll">
          <div class="mc-fields">
            <label class="mc-row mc-from">
              <span class="mc-lab">Från</span>
              <span class="mc-val">{acc ? acc.email : '–'}</span>
              {accounts.length > 1 ? <Icon name="chevronDown" size={18} /> : null}
              {accounts.length > 1 ? <select value={acc && acc.id} onChange={(e) => upd({ accountId: e.target.value })}>{accounts.map((a) => <option value={a.id}>{a.fromName ? `${a.fromName} <${a.email}>` : a.email}</option>)}</select> : null}
            </label>
            <div class="mc-addr">
              <AddrField label="Till" value={d.to} onChange={(v) => upd({ to: v })} autoFocus={!d.to.length}
                extra={<button class={'mc-ic mc-more' + (d.showCc ? ' open' : '')} onClick={() => upd({ showCc: !d.showCc, showBcc: !d.showCc })} title="Kopia och dold kopia"><Icon name="chevronDown" size={20} /></button>} />
            </div>
            {d.showCc ? <div class="mc-addr"><AddrField label="Kopia" value={d.cc} onChange={(v) => upd({ cc: v })} /></div> : null}
            {d.showBcc ? <div class="mc-addr"><AddrField label="Dold" value={d.bcc} onChange={(v) => upd({ bcc: v })} /></div> : null}
            <div class="mc-row">
              <input class="mc-subject" placeholder="Ämne" value={d.subject} onInput={(e) => upd({ subject: e.target.value })} />
              {d.priority === 'high' ? <span style={{ color: 'var(--flag)', fontWeight: 800, padding: '0 6px' }}>!</span> : null}
            </div>
          </div>
          {attsView}
          {d.format === 'html'
            ? <div class="editor mc-body" ref={editor} contentEditable spellcheck={s.spellcheck} data-ph="Skriv ditt brev"
                onFocus={() => setBodyFocus(true)} onBlur={() => setTimeout(() => setBodyFocus(document.activeElement === editor.current), 120)}
                onInput={() => { dirty.current = true; }} onPaste={(e) => { const files = [...e.clipboardData.files]; if (files.length) { e.preventDefault(); addFiles(files, true); } }} />
            : <textarea class="editor mc-body" placeholder="Skriv ditt brev" spellcheck={s.spellcheck} value={d.text} onInput={(e) => upd({ text: e.target.value })} />}
        </div>
        {d.format === 'html' && bodyFocus ? <MobileFormatBar editor={editor} onAttach={(inline) => { imgMode.current = inline; fileInp.current.click(); }} /> : null}
        <input type="file" multiple ref={fileInp} style={{ display: 'none' }} onChange={(e) => { addFiles(e.target.files, imgMode.current); e.target.value = ''; }} />
      </div>
    );
  }

  return (
    <div class="composer" onKeyDown={onKey} style={{ position: 'relative' }}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDrag(false); }}
      onDrop={(e) => { e.preventDefault(); setDrag(false); addFiles(e.dataTransfer.files, false); }}>
      <div class="cbar">
        {app.mobile ? <button onClick={() => close()}><Icon name="back" /></button> : null}
        <button class="primary" disabled={busy} onClick={send}><Icon name="send" size={16} /><span>{busy ? 'Skickar…' : 'Skicka'}</span></button>
        <button onClick={() => saveDraft()} title={`Spara utkast (${MOD}S)`}><Icon name="save" size={16} /><span>Spara</span></button>
        <button onClick={() => { imgMode.current = false; fileInp.current.click(); }} title="Bifoga fil"><Icon name="attach" size={16} /><span>Bifoga</span></button>
        <button onClick={(e) => openMenu(e, [
          { label: 'HTML (formaterad text)', check: d.format === 'html', action: () => switchFormat('html') },
          { label: 'Ren text', check: d.format === 'text', action: () => switchFormat('text') },
          '-',
          { label: 'Hög prioritet', check: d.priority === 'high', action: () => upd({ priority: d.priority === 'high' ? '' : 'high' }) },
          { label: 'Begär läskvitto', check: !!d.receipt, action: () => upd({ receipt: !d.receipt }) },
          '-',
          { label: 'Visa Kopia', check: d.showCc, action: () => upd({ showCc: !d.showCc }) },
          { label: 'Visa Dold kopia', check: d.showBcc, action: () => upd({ showBcc: !d.showBcc }) },
        ])}><Icon name="more" size={16} /><span>Alternativ</span></button>
        <span style={{ flex: 1 }} />
        {!app.mobile ? <button onClick={() => close()} title="Stäng"><Icon name="close" size={16} /></button> : null}
      </div>
      <div class="cfields">
        <div class="cfield">
          <label>Från</label>
          <select value={acc && acc.id} onChange={(e) => upd({ accountId: e.target.value })}>
            {accounts.map((a) => <option value={a.id}>{a.fromName ? `${a.fromName} <${a.email}>` : a.email}</option>)}
          </select>
        </div>
        <AddrField label="Till" value={d.to} onChange={(v) => upd({ to: v })} autoFocus={!d.to.length}
          extra={!d.showCc || !d.showBcc ? <span>{!d.showCc ? <button class="mini" onClick={() => upd({ showCc: true })}>Kopia</button> : null}{!d.showBcc ? <button class="mini" onClick={() => upd({ showBcc: true })}>Dold</button> : null}</span> : null} />
        {d.showCc ? <AddrField label="Kopia" value={d.cc} onChange={(v) => upd({ cc: v })} /> : null}
        {d.showBcc ? <AddrField label="Dold kopia" value={d.bcc} onChange={(v) => upd({ bcc: v })} /> : null}
        <div class="cfield"><label>Ämne</label><input class="plainin" value={d.subject} onInput={(e) => upd({ subject: e.target.value })} autoFocus={!!d.to.length && !d.subject} />
          {d.priority === 'high' ? <span style={{ color: 'var(--flag)', fontWeight: 800, padding: '6px' }} title="Hög prioritet">!</span> : null}</div>
      </div>
      {d.format === 'html' ? <FormatBar editor={editor} onAttach={(inline) => { imgMode.current = inline; fileInp.current.click(); }} /> : null}
      {d.format === 'html'
        ? <div class="editor" ref={editor} contentEditable spellcheck={s.spellcheck} onInput={() => { dirty.current = true; }} onPaste={(e) => {
            const files = [...e.clipboardData.files];
            if (files.length) { e.preventDefault(); addFiles(files, true); }
          }} />
        : <textarea class="editor" spellcheck={s.spellcheck} value={d.text} onInput={(e) => upd({ text: e.target.value })} />}
      {d.attachments.length ? (
        <div class="catts">
          {d.attachments.map((a, i) => (
            <div class="att"><Icon name="attach" size={14} /><span class="nm">{a.filename}</span><span class="sz">{fmtSize(a.content.length)}</span>
              <button class="iconbtn" onClick={() => upd({ attachments: d.attachments.filter((_, j) => j !== i) })}><Icon name="close" size={12} /></button></div>
          ))}
          <span class="muted" style={{ alignSelf: 'center', fontSize: '.85em' }}>Totalt {fmtSize(total)}{total > 20 * 1048576 ? ' – många e-posttjänster tar inte emot så stora brev' : ''}</span>
        </div>
      ) : null}
      <input type="file" multiple ref={fileInp} style={{ display: 'none' }} onChange={(e) => { addFiles(e.target.files, imgMode.current); e.target.value = ''; }} />
      {drag ? <div class="dropzone">Släpp filerna för att bifoga dem</div> : null}
    </div>
  );
}
