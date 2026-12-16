import { state } from '../core/state.js';
import { loadImg, stage } from '../core/dom.js';
import { $ } from '../core/utils.js';
import { sync } from '../editor/dock.js';
import { autoMaskOnShow } from '../editor/mask.js';
import { applyView, resetView } from '../editor/view.js';
import { showGarment } from '../library/loader.js';
import { saveDressingMeta } from '../project/fiche-ui.js';
import { toast } from '../ui/toast.js';
import { details, gdSave } from './details.js';

/* ================= Photo du dos =================
   The back is optional. When the client adds it, the two photos are put side by side in one picture (front
   on the left, at its own size, back scaled to the same height). Everything placed on the garment keeps its
   place, the calibration stays valid, and the « Dos » emplacements become available. The view can show the
   front, the back or both. Removing the back crops the picture again; what was on the back is removed. */

/* share of the picture taken by the front (and the small gap after it), when the photo has a back */
export const backSplit = g => g?.fiche?.details?.dos?.split || 0;
export const hasBackPhoto = g => backSplit(g) > 0;

const GAP = 0.04; // gap between the two photos, in front widths
const MAXW = 4096;

async function setPicture(g, src, remap) {
  const im = await loadImg(src);
  for (const p of g.pieces) remap.piece(p);
  g.pieces = g.pieces.filter(p => !p._drop);
  for (const d of g.damages || []) remap.damage(d);
  if (g.damages) g.damages = g.damages.filter(d => !d._drop);
  if (g.cal) {
    remap.cal(g.cal);
    details(g).cal = { ...g.cal };
  }
  g._calPts = null;
  g.src = src;
  g.w = im.naturalWidth;
  g.h = im.naturalHeight;
  g.mask = null;
  g.maskTried = false;
  g._shade = null;
  g._col = null;
  g._rough = null;
  /* the cleaned / original versions were of the front alone */
  g.srcOriginal = null;
  g.srcClean = null;
  g.view = null;
  if (state.cur === g) showGarment(g);
  autoMaskOnShow(g);
  saveDressingMeta(g);
  gdSave(g);
  sync();
  faceUI();
}

export async function addBack(g, file) {
  if (!g || !file) return;
  if (hasBackPhoto(g)) await removeBack(g, { quiet: true });
  const url = URL.createObjectURL(file);
  try {
    const [F, B] = await Promise.all([loadImg(g.src), loadImg(url)]);
    const fw = F.naturalWidth,
      fh = F.naturalHeight,
      bw = Math.round((B.naturalWidth * fh) / B.naturalHeight),
      gap = Math.round(fw * GAP);
    let W = fw + gap + bw,
      H = fh;
    const k = Math.min(1, MAXW / W);
    const c = document.createElement('canvas');
    c.width = Math.round(W * k);
    c.height = Math.round(H * k);
    const x = c.getContext('2d');
    x.fillStyle = '#ffffff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(F, 0, 0, fw * k, fh * k);
    x.drawImage(B, (fw + gap) * k, 0, bw * k, fh * k);
    const f = fw / W,
      split = (fw + gap / 2) / W;
    details(g).dos = { split, front: f };
    await setPicture(g, c.toDataURL('image/jpeg', 0.92), {
      piece: p => {
        p.x *= f;
        p.w *= f;
      },
      damage: d => {
        d.x *= f;
        d.rx *= f;
      },
      cal: cl => {
        cl.ax *= f;
        cl.bx *= f;
      },
    });
    faceView('dos');
    toast('Photo du dos ajoutée : les emplacements du dos sont disponibles.');
  } catch (e) {
    toast('Photo du dos illisible.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function removeBack(g, { quiet = false } = {}) {
  const d = details(g).dos;
  if (!d?.split) return;
  const im = await loadImg(g.src);
  const f = d.front || d.split;
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(im.naturalWidth * f));
  c.height = im.naturalHeight;
  c.getContext('2d').drawImage(im, 0, 0);
  const n = g.pieces.filter(p => p.x > d.split).length;
  details(g).dos = null;
  await setPicture(g, c.toDataURL('image/jpeg', 0.92), {
    piece: p => {
      if (p.x > d.split) p._drop = true;
      p.x /= f;
      p.w /= f;
    },
    damage: dm => {
      if (dm.x > d.split) dm._drop = true;
      dm.x /= f;
      dm.rx /= f;
    },
    cal: cl => {
      cl.ax /= f;
      cl.bx /= f;
    },
  });
  if (!quiet) toast(n ? `Photo du dos retirée, avec ${n} élément${n > 1 ? 's' : ''} posé${n > 1 ? 's' : ''} dessus.` : 'Photo du dos retirée.');
}

/* show the front, the back or both (zoom on one half of the picture) */
export function faceView(face) {
  const g = state.cur;
  const sp = backSplit(g);
  if (!g || !sp) return resetView();
  state.face = face;
  if (face === 'both') resetView();
  else {
    const f = g.fiche.details.dos.front || sp;
    const a = face === 'dos' ? sp : 0,
      b = face === 'dos' ? 1 : f;
    const c = (a + b) / 2,
      z = Math.min(2.2, 0.95 / (b - a));
    const Sw = stage.offsetWidth;
    state.view = { x: -(c - 0.5) * Sw * z, y: 0, z };
    applyView();
  }
  faceUI();
}
/* after a piece is put on an emplacement: show the side it is on */
export function showFaceOf(e) {
  if (!e || !hasBackPhoto(state.cur)) return;
  if (e.face === 'dos' && state.face !== 'dos' && state.face !== 'both') faceView('dos');
  else if (e.face !== 'dos' && state.face === 'dos') faceView('devant');
}
export function faceUI() {
  const g = state.cur,
    on = hasBackPhoto(g);
  const seg = $('#faceSeg');
  if (!seg) return;
  seg.hidden = !on;
  if (!on) state.face = 'both';
  seg.querySelectorAll('[data-face]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.face === (state.face || 'both'))));
  $('#lnkBack').firstChild.textContent = on ? 'Remplacer le dos' : 'Ajouter le dos';
  $('#btnBackRm').hidden = !on;
}

export function init() {
  state.face = 'both';
  $('#faceSeg').addEventListener('click', e => {
    const b = e.target.closest('[data-face]');
    if (b) faceView(b.dataset.face);
  });
  $('#backFile').addEventListener('change', e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (f && state.cur) addBack(state.cur, f);
  });
  $('#btnBackRm').addEventListener('click', () => state.cur && removeBack(state.cur));
}
