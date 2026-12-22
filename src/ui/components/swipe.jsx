// Svep i listan på mobil och pekskärm. Raden flyttas direkt i dokumentet, utan omritning.
import { Icon } from '../icons.jsx';
import { actions } from '../state.js';
import { getSettings } from '../settings.js';
import { mail } from '../../core/mail.js';

export const SWIPE_ACTIONS = {
  read: { label: 'Läst/oläst', icon: 'read', color: '#3e7bfa' },
  flag: { label: 'Stjärna', icon: 'star', color: '#f5a623' },
  archive: { label: 'Arkivera', icon: 'archive', color: '#22a06b' },
  delete: { label: 'Ta bort', icon: 'trash', color: '#e5484d' },
  junk: { label: 'Skräppost', icon: 'junk', color: '#8d6e63' },
  none: null,
};
let swipe = null;
let lastSwipe = 0;

export const justSwiped = () => Date.now() - lastSwipe < 450;

function doSwipeAction(kind, m) {
  const msgs = m._thread || [m];
  if (kind === 'read') return actions.setRead(msgs, !msgs.every((x) => x.flags.includes('\\Seen')));
  if (kind === 'flag') return actions.toggleFlag(msgs);
  if (kind === 'archive') return actions.archive(msgs);
  if (kind === 'delete') return actions.deleteSel(msgs);
  if (kind === 'junk') return actions.junk(msgs);
}

export function swipeHandlers(m) {
  return {
    onPointerDown(e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      mail.prefetch([m]);
      swipe = { key: m.key, id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, active: false, el: e.currentTarget };
    },
    onPointerMove(e) {
      const sw = swipe;
      if (!sw || sw.id !== e.pointerId || sw.key !== m.key) return;
      const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
      if (!sw.active) {
        if (Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          const s = getSettings();
          const kind = dx > 0 ? s.swipeRight : s.swipeLeft;
          if (!SWIPE_ACTIONS[kind]) { swipe = null; return; }
          sw.active = true;
          sw.kind = kind;
          try { sw.el.setPointerCapture(e.pointerId); } catch (x) {}
          sw.fg = sw.el.querySelector('.swipe-fg');
          sw.fg.style.transition = 'none';
        } else if (Math.abs(dy) > 12) { swipe = null; return; }
      }
      if (!sw.active) return;
      const s = getSettings();
      const kind = dx > 0 ? s.swipeRight : s.swipeLeft;
      const a = SWIPE_ACTIONS[kind];
      sw.kind = kind;
      sw.dx = a ? dx : dx * 0.15;
      sw.el.dataset.dir = dx > 0 ? 'right' : 'left';
      const bg = sw.el.querySelector('.swipe-bg');
      if (a) {
        bg.style.background = a.color;
        bg.dataset.kind = kind;
        bg.querySelector('.sb-label').textContent = kind === 'read' ? (m.flags.includes('\\Seen') ? 'Oläst' : 'Läst') : kind === 'flag' ? (m.flags.includes('\\Flagged') ? 'Ta bort stjärna' : 'Stjärna') : a.label;
        bg.classList.toggle('armed', Math.abs(dx) > Math.max(80, sw.el.clientWidth * 0.28));
      }
      sw.fg.style.transform = `translateX(${sw.dx}px)`;
      e.preventDefault();
    },
    onPointerUp(e) { endSwipe(m, false); },
    onPointerCancel(e) { endSwipe(m, true); },
  };
}

function endSwipe(m, cancelled) {
  const sw = swipe;
  swipe = null;
  if (!sw || !sw.active) return;
  lastSwipe = Date.now();
  const w = sw.el.clientWidth;
  const go = !cancelled && SWIPE_ACTIONS[sw.kind] && Math.abs(sw.dx) > Math.max(80, w * 0.28);
  sw.fg.style.transition = 'transform .22s ease';
  if (go && (sw.kind === 'archive' || sw.kind === 'delete' || sw.kind === 'junk')) {
    sw.fg.style.transform = `translateX(${sw.dx > 0 ? w : -w}px)`;
    setTimeout(() => Promise.resolve(doSwipeAction(sw.kind, m)).finally(() => { sw.fg.style.transform = ''; }), 180);
  } else {
    sw.fg.style.transform = 'translateX(0)';
    if (go) { if (navigator.vibrate) try { navigator.vibrate(12); } catch (x) {} doSwipeAction(sw.kind, m); }
  }
  setTimeout(() => { if (sw.el) { delete sw.el.dataset.dir; const bg = sw.el.querySelector('.swipe-bg'); if (bg) bg.classList.remove('armed'); } }, 240);
}

export function SwipeBg() {
  return (
    <div class="swipe-bg">
      <span class="sb-in">
        {Object.entries(SWIPE_ACTIONS).filter(([, a]) => a).map(([k, a]) => <span class={'sb-ic sb-' + k}><Icon name={a.icon} size={22} /></span>)}
        <span class="sb-label" />
      </span>
    </div>
  );
}

