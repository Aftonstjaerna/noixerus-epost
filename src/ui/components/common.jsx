import { useEffect, useRef, useState, useLayoutEffect } from 'preact/hooks';
import { Icon } from '../icons.jsx';
import { app, bump, useApp, closeMenu, closeDialog, dropToast } from '../state.js';

// ---------- Rullgardinsmeny / snabbmeny med undermenyer ----------
export function Dropdown({ x, y, items, onClose, level = 0 }) {
  const ref = useRef();
  const [pos, setPos] = useState({ x, y });
  const [sub, setSub] = useState(null);
  useLayoutEffect(() => {
    const r = ref.current.getBoundingClientRect();
    let nx = x, ny = y;
    if (nx + r.width > window.innerWidth - 4) nx = level ? x - r.width - (ref.current.dataset.pw || 0) : window.innerWidth - r.width - 4;
    if (ny + r.height > window.innerHeight - 4) ny = Math.max(4, window.innerHeight - r.height - 4);
    setPos({ x: Math.max(4, nx), y: ny });
  }, [x, y]);
  useEffect(() => {
    if (level) return;
    const h = (e) => { if (!e.target.closest('.dropdown')) onClose(); };
    const k = (e) => { if (e.key === 'Escape') onClose(); };
    setTimeout(() => { document.addEventListener('mousedown', h); document.addEventListener('keydown', k); }, 0);
    return () => { document.removeEventListener('mousedown', h); document.removeEventListener('keydown', k); };
  }, []);
  return (
    <div class="dropdown" ref={ref} style={{ left: pos.x + 'px', top: pos.y + 'px' }} onContextMenu={(e) => e.preventDefault()}>
      {items.filter(Boolean).map((it, i) => {
        if (it === '-') return <div class="sep" key={i} />;
        if (it.header) return <div class="hd" key={i}>{it.header}</div>;
        const hasSub = !!it.sub;
        return (
          <div key={i} class={'mi' + (it.disabled ? ' dis' : '')}
            onMouseEnter={(e) => { if (hasSub) { const r = e.currentTarget.getBoundingClientRect(); setSub({ i, x: r.right - 2, y: r.top - 4, items: typeof it.sub === 'function' ? it.sub() : it.sub }); } else setSub(null); }}
            onClick={(e) => { if (it.disabled || hasSub) return; e.stopPropagation(); onClose(); it.action && it.action(); }}>
            {it.check !== undefined ? <span class="chk">{it.check ? '✓' : ''}</span> : it.icon ? <Icon name={it.icon} size={16} /> : <span class="chk" />}
            <span>{it.label}</span>
            {it.kb ? <span class="kb">{it.kb}</span> : hasSub ? <span class="kb">›</span> : null}
          </div>
        );
      })}
      {sub ? <Dropdown x={sub.x} y={sub.y} items={sub.items} onClose={onClose} level={level + 1} /> : null}
    </div>
  );
}

// På mobilen visas menyer som ett ark nerifrån, med undermenyer på samma plats
function MenuSheet({ items, title, onClose }) {
  const [stack, setStack] = useState([{ items, title }]);
  const cur = stack[stack.length - 1];
  return (
    <div class="sheet-bg menu" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div class="msheet" key={stack.length}>
        <div class="grab" />
        {cur.title || stack.length > 1 ? (
          <div class="mshead">
            {stack.length > 1 ? <button class="iconbtn" aria-label="Tillbaka" onClick={() => setStack(stack.slice(0, -1))}><Icon name="back" size={22} /></button> : null}
            <b>{cur.title}</b>
          </div>
        ) : null}
        <div class="mslist">
          {cur.items.filter(Boolean).map((it, i) => {
            if (it === '-') return <div class="sep" key={i} />;
            if (it.header) return <div class="hd" key={i}>{it.header}</div>;
            return (
              <button key={i} class={'mi' + (it.check ? ' on' : '')} disabled={it.disabled} onClick={() => {
                if (it.sub) { setStack([...stack, { items: typeof it.sub === 'function' ? it.sub() : it.sub, title: it.label }]); return; }
                onClose(); it.action && it.action();
              }}>
                {it.icon ? <Icon name={it.icon} size={22} /> : <span class="noic" />}
                <span class="lb">{it.label}</span>
                {it.sub ? <Icon name="chevronRight" size={18} /> : it.check ? <Icon name="check" size={20} /> : null}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function GlobalMenu() {
  useApp('menu');
  const m = app.menu;
  if (!m) return null;
  if (app.mobile) return <MenuSheet items={m.items} title={m.title} onClose={closeMenu} />;
  return <Dropdown key={m.x + ':' + m.y} x={m.x} y={m.y} items={m.items} onClose={closeMenu} />;
}

export function Toasts() {
  useApp('toast');
  return (
    <div class="toast-wrap" role="status">
      {app.toasts.map((t) => (
        <div key={t.id} class={'toast' + (t.err ? ' err' : '')}>
          <span>{t.text}</span>
          {t.action ? <button onClick={() => { dropToast(t.id); t.action.fn(); }}>{t.action.label}</button> : null}
          {t.err ? <button class="x" aria-label="Stäng" onClick={() => dropToast(t.id)}><Icon name="close" size={14} /></button> : null}
        </div>
      ))}
    </div>
  );
}

// ---------- Delningslist ----------
export function Splitter({ horizontal, onDrag, onEnd, onStart }) {
  const [drag, setDrag] = useState(false);
  const down = (e) => {
    e.preventDefault();
    setDrag(true);
    onStart && onStart();
    const start = horizontal ? e.clientY : e.clientX;
    let raf = 0, last;
    const move = (ev) => { last = ev; if (!raf) raf = requestAnimationFrame(() => { raf = 0; onDrag((horizontal ? last.clientY : last.clientX) - start, last); }); };
    const up = () => { setDrag(false); document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); onEnd && onEnd(); document.body.style.cursor = ''; };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
    document.body.style.cursor = horizontal ? 'row-resize' : 'col-resize';
  };
  return <div class={'splitter' + (horizontal ? ' h' : '') + (drag ? ' drag' : '')} onPointerDown={down} />;
}

export function Switch({ checked, onChange }) {
  return <label class="switch"><input type="checkbox" checked={!!checked} onChange={(e) => onChange(e.target.checked)} /><span /></label>;
}

export function Dialog({ title, onClose, children, footer, size = '', icon }) {
  useEffect(() => {
    const k = (e) => { if (e.key === 'Escape') onClose && onClose(); };
    document.addEventListener('keydown', k);
    return () => document.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div class="overlay" onMouseDown={(e) => { if (e.target.classList.contains('overlay') && size === 'small') onClose && onClose(); }}>
      <div class={'dialog ' + size} role="dialog">
        <div class="dhead">{icon ? <Icon name={icon} /> : null}<h2>{title}</h2>{onClose ? <button class="iconbtn" onClick={onClose} title="Stäng"><Icon name="close" size={16} /></button> : null}</div>
        <div class="dbody">{children}</div>
        {footer ? <div class="dfoot">{footer}</div> : null}
      </div>
    </div>
  );
}

export function ConfirmDialog({ d }) {
  const done = (v) => { closeDialog(); d.resolve(v); };
  return (
    <Dialog title={d.title || 'Bekräfta'} size="small" onClose={() => done(false)} icon="info"
      footer={<><button class="btn" onClick={() => done(false)}>Avbryt</button><button class={'btn ' + (d.danger ? 'danger' : 'primary')} onClick={() => done(true)} autoFocus>{d.okText}</button></>}>
      <div style={{ whiteSpace: 'pre-wrap' }}>{d.text}</div>
    </Dialog>
  );
}

export function PromptDialog({ d }) {
  const [v, setV] = useState(d.value || '');
  const done = (ok) => { closeDialog(); d.resolve(ok ? v : null); };
  return (
    <Dialog title={d.title || 'Ange'} size="small" onClose={() => done(false)}
      footer={<><button class="btn" onClick={() => done(false)}>Avbryt</button><button class="btn primary" onClick={() => done(true)}>OK</button></>}>
      <div class="field"><label>{d.text}</label><input type="text" value={v} autoFocus onInput={(e) => setV(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && done(true)} /></div>
    </Dialog>
  );
}

// ---------- Inre fönster (MDI) ----------
export function InnerWindow({ win, title, icon, children, onClose, active, onFocus }) {
  const ref = useRef();
  const startDrag = (e, mode) => {
    if (e.button !== 0) return;
    e.preventDefault();
    onFocus && onFocus();
    const sx = e.clientX, sy = e.clientY;
    const { x, y, w, h } = win;
    const move = (ev) => {
      const dx = ev.clientX - sx, dy = ev.clientY - sy;
      if (mode === 'move') { win.x = Math.max(-w + 60, x + dx); win.y = Math.max(0, y + dy); }
      else { win.w = Math.max(240, w + dx); win.h = Math.max(140, h + dy); }
      bump();
    };
    const up = () => { document.removeEventListener('pointermove', move); document.removeEventListener('pointerup', up); saveMdi(); };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', up);
  };
  return (
    <div ref={ref} class={'iwin' + (active ? ' active' : '') + (win.max ? ' max' : '')} style={{ left: win.x + 'px', top: win.y + 'px', width: win.w + 'px', height: win.h + 'px', zIndex: win.z % 100000 }} onMouseDown={onFocus}>
      <div class="ititle" onPointerDown={(e) => !e.target.closest('button') && startDrag(e, 'move')} onDblClick={() => { win.max = !win.max; bump(); }}>
        {icon ? <Icon name={icon} size={14} /> : null}
        <span class="t">{title}</span>
        <button title="Maximera" onClick={() => { win.max = !win.max; bump(); }}><Icon name={win.max ? 'restore' : 'max'} size={10} /></button>
        {onClose ? <button title="Stäng" onClick={onClose}><Icon name="close" size={10} /></button> : null}
      </div>
      <div class="ibody">{children}</div>
      {!win.max ? <div class="igrip" onPointerDown={(e) => startDrag(e, 'size')} /> : null}
    </div>
  );
}

export function saveMdi() {
  const keep = app.mdi.filter((w) => w.type === 'folders' || w.type === 'mailbox').map(({ id, type, x, y, w, h, max }) => ({ id, type, x, y, w, h, max }));
  localStorage.setItem('noix.mdi', JSON.stringify(keep));
}

export function Avatar({ name, addr, size = 34 }) {
  const ini = (name || addr || '?').replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  const t = ini.length ? ((ini[0][0] || '') + (ini.length > 1 ? ini[ini.length - 1][0] : '')).toUpperCase() : '?';
  let h = 0;
  for (const c of String(addr || name || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return <div class="avatar" style={{ background: `hsl(${h % 360} 50% 50%)`, width: size + 'px', height: size + 'px', fontSize: Math.round(size * 0.38) + 'px' }}>{t}</div>;
}

// Markerar sökträffar i en text
export function Hl({ text, terms }) {
  const t = String(text || '');
  if (!terms || !terms.length || !t) return t;
  const esc = terms.filter((x) => x && x.length > 0).map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  if (!esc.length) return t;
  const re = new RegExp('(' + esc.join('|') + ')', 'gi');
  const parts = t.split(re);
  return parts.map((p, i) => (i % 2 ? <mark class="hl">{p}</mark> : p));
}
