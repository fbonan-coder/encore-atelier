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
export async function shadeMaps(g, W, H) {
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
  const m = { shadow: sh, texture: tx };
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
    ctx.drawImage(m.shadow, 0, 0);
  }
  if (kt > 0) {
    ctx.globalAlpha = kt;
    ctx.globalCompositeOperation = 'overlay';
    ctx.drawImage(m.texture, 0, 0);
  }
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'destination-in';
  ctx.drawImage(keep, 0, 0);
  ctx.globalCompositeOperation = 'source-over';
}
export async function renderPieces(g, W, H, opt = {}) {
  const shade = opt.shade ?? state.realistic;
  const ord = [...g.pieces].sort((a, b) => a.z - b.z),
    patches = ord.filter(p => p.def.cat !== 'pins'),
    pins = ord.filter(p => p.def.cat === 'pins');
  const mk = () => {
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    return c;
  };
  const draw = async (ctx, list, k) => {
    for (const p of list) {
      const im = await loadImg(p.def.src);
      const w = p.w * W,
        h = (w * im.naturalHeight) / im.naturalWidth;
      ctx.save();
      ctx.translate(p.x * W, p.y * H);
      ctx.rotate((p.r * Math.PI) / 180);
      ctx.shadowColor = 'rgba(0,0,0,.3)';
      ctx.shadowBlur = Math.max(1, w * k);
      ctx.shadowOffsetY = Math.max(1, w * k * 0.6);
      ctx.drawImage(im, -w / 2, -h / 2, w, h);
      ctx.restore();
    }
  };
  const A = mk(),
    actx = A.getContext('2d');
  await draw(actx, patches, 0.012);
  if (g.mask) {
    actx.globalCompositeOperation = 'destination-in';
    actx.imageSmoothingQuality = 'high';
    actx.drawImage(g.mask.canvas, 0, 0, W, H);
    actx.globalCompositeOperation = 'source-over';
  }
  const B = mk(),
    bctx = B.getContext('2d');
  await draw(bctx, pins, 0.035);
  if (shade) {
    const m = await shadeMaps(g, W, H);
    if (patches.length) applyShade(A, m, 0.9, 0.5);
    if (pins.length) applyShade(B, m, 0.55, 0.08);
  }
  actx.drawImage(B, 0, 0);
  return A;
}
export function previewSize() {
  const R = stage.getBoundingClientRect();
  const dpr = window.devicePixelRatio || 1;
  const W = Math.max(50, Math.round(Math.min(state.cur.w, R.width * dpr, 2400)));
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
