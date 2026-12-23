/* ================= Annuler / Rétablir =================
   Every change of the pieces or of the damages of a garment goes through sync(): a moment after, the state is
   compared with the previous one and kept. One history per garment, forgotten when its picture changes. */
import { state } from '../core/state.js';
import { els } from '../core/dom.js';
import { $ } from '../core/utils.js';
import { isMade } from '../montage/draft.js';
import { sync } from './dock.js';
import { makeEl } from './pieces.js';

const MAX = 60;
const H = new WeakMap();
const copy = v => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
const shot = g => ({
  pieces: g.pieces.map(p => ({
    p,
    v: { x: p.x, y: p.y, w: p.w, r: p.r, z: p.z, zone: p.zone, spot: p.spot, var: copy(p.var), repairs: copy(p.repairs) },
    d: isMade(p.def) ? { name: p.def.name, src: p.def.src, ar: p.def.ar, _k: p.def._k, info: copy(p.def.info) } : null,
  })),
  damages: copy(g.damages || []),
});
/* the zone follows the position: it is not a change by itself */
const sig = s => JSON.stringify([s.pieces.map(x => [x.p.id, { ...x.v, zone: 0 }, x.d?.name, x.d?.src?.length]), s.damages]);

function hist(g) {
  let h = H.get(g);
  if (!h || h.src !== g.src) {
    const s = shot(g);
    h = { src: g.src, list: [s], at: 0, sig: sig(s) };
    H.set(g, h);
  }
  return h;
}
let timer = null;
export function track() {
  const g = state.cur;
  if (!g) return buttons();
  hist(g);
  clearTimeout(timer);
  timer = setTimeout(() => commit(g), 350);
  buttons();
}
function commit(g) {
  clearTimeout(timer);
  if (state.dragging) return void (timer = setTimeout(() => commit(g), 350));
  const h = hist(g),
    s = shot(g),
    k = sig(s);
  if (k !== h.sig) {
    h.list = h.list.slice(Math.max(0, h.at + 1 - MAX), h.at + 1);
    h.list.push(s);
    h.at = h.list.length - 1;
    h.sig = k;
  }
  buttons();
}
function step(n) {
  const g = state.cur;
  if (!g || state.dragging) return;
  commit(g);
  const h = hist(g),
    s = h.list[h.at + n];
  if (!s) return;
  h.at += n;
  for (const p of g.pieces) els.get(p.id)?.remove(), els.delete(p.id);
  state.sel = null;
  g.pieces.length = 0;
  for (const { p, v, d } of s.pieces) {
    Object.assign(p, copy(v), { var: copy(v.var), repairs: copy(v.repairs), spot: v.spot });
    if (d) Object.assign(p.def, d, { info: copy(d.info), v: (p.def.v || 0) + 1 });
    g.pieces.push(p);
    makeEl(p);
  }
  state.pieces = g.pieces;
  g.damages = copy(s.damages);
  h.sig = sig(shot(g));
  state.lastSig = '';
  sync();
}
export const undo = () => step(-1);
export const redo = () => step(1);
function buttons() {
  const h = state.cur && H.get(state.cur);
  $('#btnUndo').disabled = !h || h.at < 1;
  $('#btnRedo').disabled = !h || h.at >= h.list.length - 1;
}

export function init() {
  $('#btnUndo').addEventListener('click', undo);
  $('#btnRedo').addEventListener('click', redo);
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || state.maskEdit || state.cal) return;
    if (/^(TEXTAREA|SELECT)$/.test(e.target.tagName) || (e.target.tagName === 'INPUT' && e.target.type !== 'range')) return;
    if ([...document.querySelectorAll('.modal')].some(m => !m.hidden)) return;
    const k = e.key.toLowerCase();
    if (k === 'z' && !e.shiftKey) undo();
    else if (k === 'y' || (k === 'z' && e.shiftKey)) redo();
    else return;
    e.preventDefault();
  });
  buttons();
}
