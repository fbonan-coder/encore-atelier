import { state } from '../core/state.js';
import { els, loadImg, stage } from '../core/dom.js';
import { $, clamp } from '../core/utils.js';
import { maskAt } from './mask.js';
import { toast } from '../ui/toast.js';

/* ================= Rendu réaliste ================= */
state.realistic = true;
state.lastSig = '';
state.pvTimer = null;
state.pvTok = 0;
state.dragging = false;
const MAPMAX = 1400; // the maps are made at this width at most, then stretched: folds are soft
export async function shadeMaps(g, W, H) {
  if (W > MAPMAX) {
    H = Math.round((H * MAPMAX) / W);
    W = MAPMAX;
  }
  g._shade = g._shade || new Map();
  const key = W + 'x' + H;
  if (g._shade.has(key)) return g._shade.get(key);
  const im = await loadImg(g.src);
  const mk = (w, h) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  };
  const base = mk(W, H),
    bctx = base.getContext('2d', { willReadFrequently: true });
  bctx.drawImage(im, 0, 0, W, H);
  const blurTo = (src, f) => {
    const s = mk(Math.max(2, Math.round(W / f)), Math.max(2, Math.round(H / f)));
    const sc = s.getContext('2d');
    sc.imageSmoothingQuality = 'high';
    sc.drawImage(src, 0, 0, s.width, s.height);
    const o = mk(W, H);
    const oc = o.getContext('2d', { willReadFrequently: true });
    oc.imageSmoothingQuality = 'high';
    oc.drawImage(s, 0, 0, W, H);
    return oc.getImageData(0, 0, W, H).data;
  };
  const D = bctx.getImageData(0, 0, W, H).data,
    LOW = blurTo(base, 26),
    MID = blurTo(base, 3.5);
  const lum = (a, k) => a[k] * 0.299 + a[k + 1] * 0.587 + a[k + 2] * 0.114;
  const vals = [];
  for (let i = 0; i < W * H; i += 7) {
    if (maskAt(g, (i % W) / W, ((i / W) | 0) / H) > 127) vals.push(lum(LOW, i * 4));
  }
  vals.sort((a, b) => a - b);
  const ref = Math.max(30, vals.length ? vals[Math.floor(vals.length * 0.9)] : 220);
  const sh = mk(W, H),
    tx = mk(W, H);
  const shc = sh.getContext('2d'),
    txc = tx.getContext('2d');
  const S = shc.createImageData(W, H),
    T = txc.createImageData(W, H);
  for (let i = 0; i < W * H; i++) {
    const k = i * 4;
    const v = Math.round(255 * clamp(lum(LOW, k) / ref, 0.38, 1));
    S.data[k] = S.data[k + 1] = S.data[k + 2] = v;
    S.data[k + 3] = 255;
    const t = Math.round(clamp(128 + (lum(D, k) - lum(MID, k)) * 1.6, 0, 255));
    T.data[k] = T.data[k + 1] = T.data[k + 2] = t;
    T.data[k + 3] = 255;
  }
  shc.putImageData(S, 0, 0);
  txc.putImageData(T, 0, 0);
  /* on a dark garment the light and dark areas are mostly reflections of the fabric, not the light received:
     what is placed on it must not be darkened as much */
  const m = { shadow: sh, texture: tx, k: clamp(ref / 150, 0.35, 1) };
  g._shade.set(key, m);
  if (g._shade.size > 3) g._shade.delete(g._shade.keys().next().value);
  return m;
}
export function applyShade(C, m, ks, kt) {
  const ctx = C.getContext('2d');
  const keep = document.createElement('canvas');
  keep.width = C.width;
  keep.height = C.height;
  keep.getContext('2d').drawImage(C, 0, 0);
  if (ks > 0) {
    ctx.globalAlpha = ks;
    ctx.globalCompositeOperation = 'multiply';
    ctx.drawImage(m.shadow, 0, 0, C.width, C.height);
  }
  if (kt > 0) {
    ctx.globalAlpha = kt;
    ctx.globalCompositeOperation = 'overlay';
    ctx.drawImage(m.texture, 0, 0, C.width, C.height);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(keep, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
}
/* how each material takes the light of the garment.
   ks: shadows of the folds, kt: grain of the fabric showing through, sh: strength of the shadow it casts */
const LOOKS = {
  perle: { ks: 0.4, kt: 0, sh: 0.55 }, // glass and metal: their own reflections, no grain, some height
  fil: { ks: 0.6, kt: 0.2, sh: 0.3 },
  patch: { ks: 0.85, kt: 0.4, sh: 0.3 },
  pin: { ks: 0.5, kt: 0, sh: 0.4 },
};
function lookOf(p) {
  const i = p.def.info || {};
  if (p.def.cat === 'pins') return 'pin';
  if (i.perle || ['perlage', 'clous'].includes(i.technique)) return 'perle';
  if (i.txt || i.motif || i.reparation || i.technique === 'broderie') return 'fil';
  return 'patch';
}
export async function renderPieces(g, W, H, opt = {}) {
  const shade = opt.shade ?? state.realistic;
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return c;
  };
  const ord = [...g.pieces].sort((a, b) => a.z - b.z);
  /* brooches stay above; the others keep their order, grouped while the material is the same */
  const runs = [];
  for (const p of [...ord.filter(p => p.def.cat !== 'pins'), ...ord.filter(p => p.def.cat === 'pins')]) {
    const k = lookOf(p);
    if (runs.at(-1)?.k !== k) runs.push({ k, list: [] });
    runs.at(-1).list.push(p);
  }
  const maps = shade && runs.length ? await shadeMaps(g, W, H) : null;
  const out = mk(),
    octx = out.getContext('2d');
  for (const { k, list } of runs) {
    const L = LOOKS[k],
      C = mk(),
      ctx = C.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    const boxes = [];
    for (const p of list) {
      const im = await loadImg(p.def.src);
      const w = p.w * W,
        h = (w * im.naturalHeight) / im.naturalWidth;
      boxes.push([im, w, h, p]);
    }
    const each = fn => {
      for (const [im, w, h, p] of boxes) {
        ctx.save();
        ctx.translate(p.x * W, p.y * H);
        ctx.rotate((p.r * Math.PI) / 180);
        fn(im, w, h, p);
        ctx.restore();
      }
    };
    each((im, w, h) => ctx.drawImage(im, -w / 2, -h / 2, w, h));
    if (maps) applyShade(C, maps, L.ks * maps.k, L.kt * maps.k);
    /* the shadow is cast on the garment: drawn under the lit piece, not darkened with it */
    const S = mk(),
      sctx = S.getContext('2d');
    for (const [im, w, h, p] of boxes) {
      /* beads: the height of one bead; the rest: a thin thickness */
      const mm = p.def.info?.perle?.mm,
        cm = p.def.info?.largeur;
      const lift = k === 'perle' && mm && cm ? Math.max(1.5, (mm / 10 / cm) * w * 0.55) : Math.max(1, w * (k === 'pin' ? 0.035 : 0.012));
      sctx.save();
      sctx.translate(p.x * W, p.y * H);
      sctx.rotate((p.r * Math.PI) / 180);
      sctx.shadowColor = `rgba(0,0,0,${L.sh})`;
      sctx.shadowBlur = lift * 1.4;
      sctx.shadowOffsetX = lift * 0.25;
      sctx.shadowOffsetY = lift * 0.7;
      sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(im, -w / 2, -h / 2, w, h);
      sctx.restore();
    }
    sctx.drawImage(C, 0, 0);
    if (k !== 'pin' && g.mask) {
      sctx.globalCompositeOperation = 'destination-in';
      sctx.imageSmoothingQuality = 'high';
      sctx.drawImage(g.mask.canvas, 0, 0, W, H);
    }
    octx.drawImage(S, 0, 0);
  }
  return out;
}
export function previewSize() {
  const R = stage.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const W = Math.max(50, Math.round(Math.min(R.width * dpr, 2400, Math.sqrt((6e6 * state.cur.w) / state.cur.h))));
  return [W, Math.max(50, Math.round((W * state.cur.h) / state.cur.w))];
}
export function sceneSig(W) {
  return [
    state.cur.id,
    state.cur.maskVer || 0,
    W,
    state.realistic ? 1 : 0,
    ...state.cur.pieces.map(p =>
      [p.id, p.x.toFixed(4), p.y.toFixed(4), p.w.toFixed(4), p.r, p.z, p.def.src.length, p.def.v || 0].join(','),
    ),
  ].join('|');
}
export function schedulePreview() {
  if (!state.cur || stage.hidden) return;
  stage.classList.toggle('realistic', state.realistic);
  if (!state.realistic) {
    stage.classList.remove('live');
    return;
  }
  const [W] = previewSize();
  const sig = sceneSig(W);
  if (sig === state.lastSig && !state.dragging) return;
  stage.classList.add('live');
  clearTimeout(state.pvTimer);
  state.pvTimer = setTimeout(async () => {
    if (state.dragging || !state.cur) return;
    const tok = ++state.pvTok;
    const g = state.cur;
    const [W2, H2] = previewSize();
    const s2 = sceneSig(W2);
    try {
      const c = await renderPieces(g, W2, H2);
      if (tok !== state.pvTok || g !== state.cur || state.dragging) return;
      const pv = $('#preview');
      pv.width = W2;
      pv.height = H2;
      const ctx = pv.getContext('2d');
      ctx.clearRect(0, 0, W2, H2);
      ctx.drawImage(c, 0, 0);
      state.lastSig = s2;
      stage.classList.remove('live');
    } catch (err) {
      console.error(err);
      stage.classList.remove('live');
    }
  }, 140);
}
export function updateOff() {
  if (!state.cur) return;
  let n = 0;
  for (const p of state.cur.pieces) {
    const off = !!state.cur.mask && maskAt(state.cur, p.x, p.y) < 128;
    p.off = off;
    if (off) n++;
    els.get(p.id)?.classList.toggle('off', off);
  }
  return n;
}

export function init() {
  try {
    state.realistic = localStorage.getItem('encore.realistic') !== '0';
  } catch (e) {}
  $('#btnRealistic').addEventListener('click', () => {
    state.realistic = !state.realistic;
    try {
      localStorage.setItem('encore.realistic', state.realistic ? '1' : '0');
    } catch (e) {}
    $('#btnRealistic').setAttribute('aria-pressed', String(state.realistic));
    state.lastSig = '';
    schedulePreview();
    toast(
      state.realistic
        ? 'Rendu réaliste activé : découpe au contour, ombres et texture du tissu.'
        : 'Rendu réaliste désactivé : pièces affichées telles quelles.',
    );
  });
  $('#btnRealistic').setAttribute('aria-pressed', String(state.realistic));
}
