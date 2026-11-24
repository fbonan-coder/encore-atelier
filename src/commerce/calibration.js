import { state } from '../core/state.js';
import { num1, parseNum } from './catalogue.js';
import { closeAllModals } from './documents.js';
import { canvas, loadImg, stage } from '../core/dom.js';
import { $, clamp } from '../core/utils.js';
import { sync } from '../editor/dock.js';
import { endMaskEdit } from '../editor/mask.js';
import { place, select } from '../editor/pieces.js';
import { details, gdSave } from '../garment/details.js';
import { saveDressingMeta } from '../project/fiche-ui.js';
import { toast } from '../ui/toast.js';

/* ---------- Calibration ---------- */
state.cal = null;
// {step, a:{x,y}, b:{x,y}}
export function calInfo(g) {
  if (!g?.cal) return null;
  const { ax, ay, bx, by, cm } = g.cal;
  const Ax = ax * g.w,
    Ay = ay * g.h,
    Bx = bx * g.w,
    By = by * g.h,
    L = Math.hypot(Bx - Ax, By - Ay);
  if (L < 2 || !(cm > 0)) return null;
  const s = cm / L,
    ux = (Bx - Ax) / L,
    uy = (By - Ay) / L;
  return { s, Ax, Ay, Bx, By, ux, uy, vx: uy, vy: -ux, L };
}
export async function ensureAr(def) {
  if (def.ar) return def.ar;
  try {
    const im = await loadImg(def.src);
    def.ar = im.naturalWidth / im.naturalHeight || 1;
  } catch (e) {
    def.ar = 1;
  }
  return def.ar;
}
export function pieceGeom(p, g) {
  const c = calInfo(g),
    ar = p.def.ar || 1,
    wpx = p.w * g.w,
    hpx = wpx / ar;
  if (!c) return { cal: false, xp: p.x * 100, yp: p.y * 100, wp: p.w * 100 };
  const rx = p.x * g.w - c.Ax,
    ry = p.y * g.h - c.Ay;
  return {
    cal: true,
    down: (rx * c.ux + ry * c.uy) * c.s,
    side: (rx * c.vx + ry * c.vy) * c.s,
    wcm: wpx * c.s,
    hcm: hpx * c.s,
  };
}
export function sideText(v) {
  const a = Math.abs(v);
  if (a < 0.25) return 'centré sur l’axe';
  return `${num1(a)} cm ${v > 0 ? 'à droite' : 'à gauche'} de l’axe`;
}
export function posText(gm) {
  if (!gm.cal) return `${num1(gm.xp)} % depuis la gauche · ${num1(gm.yp)} % depuis le haut`;
  const d = gm.down;
  return `${num1(Math.abs(d))} cm ${d >= 0 ? 'sous' : 'au-dessus du'} le col · ${sideText(gm.side)}`.replace(
    'au-dessus du le col',
    'au-dessus du col',
  );
}
export function drawCal() {
  const L = $('#calLayer');
  L.innerHTML = '';
  const g = state.cur;
  if (!g) return;
  const pts = state.cal
    ? [state.cal.a, state.cal.b].filter(Boolean)
    : g.cal
      ? [
          { x: g.cal.ax, y: g.cal.ay },
          { x: g.cal.bx, y: g.cal.by },
        ]
      : [];
  if (!state.cal) {
    L.hidden = true;
    return;
  }
  L.hidden = false;
  if (pts.length === 2) {
    L.innerHTML = `<svg viewBox="0 0 100 100" preserveAspectRatio="none"><line x1="${pts[0].x * 100}" y1="${pts[0].y * 100}" x2="${pts[1].x * 100}" y2="${pts[1].y * 100}" stroke="#ff5a1f" stroke-width="2" stroke-dasharray="6 4" vector-effect="non-scaling-stroke"/></svg>`;
  }
  pts.forEach((p, i) => {
    const d = document.createElement('div');
    d.className = 'cal-dot';
    d.style.left = p.x * 100 + '%';
    d.style.top = p.y * 100 + '%';
    d.innerHTML = `<span>${i ? 'Bas du vêtement' : 'Milieu du col'}</span>`;
    L.appendChild(d);
  });
}
export function calBanner() {
  const b = $('#calBanner');
  if (!state.cal) {
    b.hidden = true;
    canvas.classList.remove('calibrating');
    return;
  }
  b.hidden = false;
  canvas.classList.add('calibrating');
  const lastCm = state.cur?.cal?.cm || '';
  if (state.cal.step === 1)
    b.innerHTML =
      '<span class="n">1/3</span><span>Cliquez sur le <b>milieu du col</b> (point de référence des cotes)</span><button type="button" data-cal="cancel">Annuler</button>';
  else if (state.cal.step === 2)
    b.innerHTML =
      '<span class="n">2/3</span><span>Cliquez sur le <b>bas du vêtement</b>, au milieu</span><button type="button" data-cal="cancel">Annuler</button>';
  else {
    b.innerHTML = `<span class="n">3/3</span><label style="display:flex;align-items:center;gap:8px">Longueur réelle entre les deux points <input id="calCm" type="text" inputmode="decimal" value="${lastCm}" placeholder="62"> cm</label><button type="button" class="ok" data-cal="ok">Valider</button><button type="button" data-cal="cancel">Annuler</button>`;
    setTimeout(() => $('#calCm')?.focus(), 0);
  }
}
export function startCal() {
  if (!state.cur) {
    toast('Choisissez d’abord un vêtement.');
    return;
  }
  if (state.maskEdit) endMaskEdit();
  closeAllModals();
  select(null);
  state.cal = { step: 1 };
  calBanner();
  drawCal();
}
export function endCal() {
  state.cal = null;
  calBanner();
  drawCal();
}
export function finishCal() {
  const cm = parseNum($('#calCm')?.value);
  if (!(cm > 0)) {
    toast('Indiquez une longueur en cm, par exemple 62.');
    return;
  }
  state.cur.cal = { ax: state.cal.a.x, ay: state.cal.a.y, bx: state.cal.b.x, by: state.cal.b.y, cm };
  try {
    const d = details(state.cur);
    d.cal = { ...state.cur.cal };
    d._calManual = true;
    gdSave(state.cur);
    saveDressingMeta(state.cur);
  } catch (e) {}
  endCal();
  sync();
  const c = calInfo(state.cur);
  toast(`Vêtement étalonné : ${num1(cm)} cm · 1 cm ≈ ${num1(1 / c.s)} px de la photo`);
}
export function calClick(e) {
  const R = stage.getBoundingClientRect();
  const pt = { x: clamp((e.clientX - R.left) / R.width, 0, 1), y: clamp((e.clientY - R.top) / R.height, 0, 1) };
  if (state.cal.step === 1) {
    state.cal.a = pt;
    state.cal.step = 2;
  } else if (state.cal.step === 2) {
    state.cal.b = pt;
    state.cal.step = 3;
  }
  calBanner();
  drawCal();
}
export function realSize(p) {
  const c = calInfo(state.cur);
  const L = p.def.info?.largeur;
  if (!c || !L) return false;
  p.w = clamp(L / c.s / state.cur.w, 0.005, 0.9);
  return true;
}

export function init() {
  $('#calBanner').addEventListener('click', e => {
    const a = e.target.closest('[data-cal]')?.dataset.cal;
    if (!a) return;
    if (a === 'cancel') endCal();
    if (a === 'ok') finishCal();
  });
  $('#calBanner').addEventListener('keydown', e => {
    if (e.key === 'Enter' && e.target.id === 'calCm') {
      e.preventDefault();
      finishCal();
    }
    if (e.key === 'Escape') endCal();
  });
  $('#btnCal').addEventListener('click', startCal);
  $('#pCal').addEventListener('click', startCal);
  $('#btnReal').addEventListener('click', () => {
    if (state.sel && realSize(state.sel)) {
      place(state.sel);
      sync();
      toast(`Taille réelle appliquée : ${num1(state.sel.def.info.largeur)} cm de large.`);
    }
  });
}
