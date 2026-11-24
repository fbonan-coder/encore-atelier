import { state } from '../core/state.js';
import { realSize } from '../commerce/calibration.js';
import { els, layer, stage } from '../core/dom.js';
import { clamp } from '../core/utils.js';
import { designDefaults } from '../domain/referentiel.js';
import { sync } from './dock.js';
import { schedulePreview } from './realistic.js';
import { toast } from '../ui/toast.js';

/* ---------- Pieces ---------- */
export function addPiece(def, x, y, extra = {}) {
  if (!state.cur) {
    toast('Choisissez d’abord un vêtement.');
    return null;
  }
  designDefaults(def);
  const p = {
    id: ++state.uid,
    def,
    x: clamp(x, 0, 1),
    y: clamp(y, 0, 1),
    w: def.dw,
    r: 0,
    z: ++state.zTop,
    zone: 'plat',
    ...extra,
  };
  if (!('w' in extra)) realSize(p);
  state.pieces.push(p);
  makeEl(p);
  select(p);
  return p;
}
export function makeEl(p) {
  const el = document.createElement('div');
  el.className = 'piece';
  el.tabIndex = 0;
  el.setAttribute('aria-label', p.def.name);
  el.innerHTML =
    '<img alt="" draggable="false"><span class="h h-rot" title="Tourner (Maj : crans de 15°)"></span><span class="h h-scale" title="Redimensionner"></span><button class="h-del" type="button" title="Retirer" aria-label="Retirer"><svg viewBox="0 0 12 12"><path d="M3 3l6 6M9 3l-6 6"/></svg></button>';
  {
    const im = el.querySelector('img');
    im.onload = () => {
      if (!p.def.ar && im.naturalWidth) p.def.ar = im.naturalWidth / im.naturalHeight;
      if (state.sel === p) sync();
    };
    im.src = p.def.src;
  }
  layer.appendChild(el);
  els.set(p.id, el);
  place(p);
  el.addEventListener('pointerdown', e => onPiecePointer(e, p));
  el.addEventListener('focus', () => {
    if (state.sel !== p) select(p);
  });
  el.querySelector('.h-del').addEventListener('click', e => {
    e.stopPropagation();
    removePiece(p);
  });
}
export function place(p) {
  const el = els.get(p.id);
  if (!el) return;
  el.style.left = p.x * 100 + '%';
  el.style.top = p.y * 100 + '%';
  el.style.width = p.w * 100 + '%';
  el.style.transform = `translate(-50%,-50%) rotate(${p.r}deg)`;
  el.style.zIndex = p.z;
  el.classList.toggle('sel', state.sel === p);
}
export function select(p) {
  const prev = state.sel;
  state.sel = p;
  if (prev) place(prev);
  if (p) place(p);
  sync();
}
export function removePiece(p) {
  const i = state.pieces.indexOf(p);
  if (i >= 0) state.pieces.splice(i, 1);
  els.get(p.id)?.remove();
  els.delete(p.id);
  if (state.sel === p) state.sel = null;
  sync();
}
export function onPiecePointer(e, p) {
  if (e.target.closest('.h-del') || state.spaceDown || e.button === 1 || state.cal || state.maskEdit || state.dmgMode)
    return;
  e.preventDefault();
  e.stopPropagation();
  select(p);
  const el = els.get(p.id);
  el.setPointerCapture(e.pointerId);
  const R = stage.getBoundingClientRect();
  const cx = R.left + p.x * R.width,
    cy = R.top + p.y * R.height;
  const mode = e.target.classList.contains('h-rot') ? 'rot' : e.target.classList.contains('h-scale') ? 'scale' : 'move';
  const s = {
    px: e.clientX,
    py: e.clientY,
    x: p.x,
    y: p.y,
    w: p.w,
    d0: Math.hypot(e.clientX - cx, e.clientY - cy) || 1,
  };
  state.dragging = true;
  stage.classList.add('live');
  const move = ev => {
    if (mode === 'move') {
      p.x = clamp(s.x + (ev.clientX - s.px) / R.width, 0, 1);
      p.y = clamp(s.y + (ev.clientY - s.py) / R.height, 0, 1);
    } else if (mode === 'scale') {
      p.w = clamp((s.w * Math.hypot(ev.clientX - cx, ev.clientY - cy)) / s.d0, 0.02, 0.8);
    } else {
      let a = (Math.atan2(ev.clientY - cy, ev.clientX - cx) * 180) / Math.PI + 90;
      if (ev.shiftKey) a = Math.round(a / 15) * 15;
      a = ((a + 540) % 360) - 180;
      p.r = Math.round(a);
    }
    place(p);
    sync();
  };
  const up = () => {
    el.removeEventListener('pointermove', move);
    el.removeEventListener('pointerup', up);
    el.removeEventListener('pointercancel', up);
    state.dragging = false;
    state.lastSig = '';
    schedulePreview();
  };
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
}
