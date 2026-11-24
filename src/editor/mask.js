import { state } from '../core/state.js';
import { endCal } from '../commerce/calibration.js';
import { closeAllModals } from '../commerce/documents.js';
import { canvas, loadImg, stage } from '../core/dom.js';
import { $, clamp } from '../core/utils.js';
import { sync } from './dock.js';
import { select } from './pieces.js';
import { toast } from '../ui/toast.js';

/* ================= Contour du vêtement (masque) ================= */
export const MASK_MAX = 1024;
state.maskEdit = null;
// {tool:'add'|'erase', size:px, undo:[]}
state.bgLib = null;
export function maskSize(g) {
  const s = Math.min(1, MASK_MAX / Math.max(g.w, g.h));
  return [Math.max(1, Math.round(g.w * s)), Math.max(1, Math.round(g.h * s))];
}
export function maskFromAlpha(alpha, W, H) {
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const id = ctx.createImageData(W, H);
  const d = id.data;
  for (let i = 0; i < alpha.length; i++) {
    const k = i * 4;
    d[k] = d[k + 1] = d[k + 2] = 255;
    d[k + 3] = alpha[i];
  }
  ctx.putImageData(id, 0, 0);
  return { w: W, h: H, alpha, canvas: c };
}
export function maskFromCanvas(c) {
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const d = ctx.getImageData(0, 0, c.width, c.height).data;
  const a = new Uint8ClampedArray(c.width * c.height);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
  return { w: c.width, h: c.height, alpha: a, canvas: c };
}
export function setMask(g, alpha, W, H, method) {
  g.mask = maskFromAlpha(alpha, W, H);
  g.mask.method = method;
  g.maskVer = (g.maskVer || 0) + 1;
  if (g === state.cur) {
    renderMaskView();
    sync();
  }
}
export function maskAt(g, x, y) {
  const m = g?.mask;
  if (!m) return 255;
  const px = clamp(Math.floor(x * m.w), 0, m.w - 1),
    py = clamp(Math.floor(y * m.h), 0, m.h - 1);
  return m.alpha[py * m.w + px];
}

/* Classic detection: plain or transparent background */
export async function autoMask(g) {
  const im = await loadImg(g.src);
  const [W, H] = maskSize(g);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(im, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const N = W * H;
  const border = [];
  for (let x = 0; x < W; x++) {
    border.push(x, (H - 1) * W + x);
  }
  for (let y = 1; y < H - 1; y++) {
    border.push(y * W, y * W + W - 1);
  }
  const out = new Uint8ClampedArray(N);
  let transp = 0;
  for (const i of border) if (d[i * 4 + 3] < 20) transp++;
  if (transp > border.length * 0.5) {
    for (let i = 0; i < N; i++) out[i] = d[i * 4 + 3];
    return finishAuto(out, W, H, 0, 'transparent');
  }
  const med = k => {
    const v = border.map(i => d[i * 4 + k]).sort((a, b) => a - b);
    return v[v.length >> 1];
  };
  const br = med(0),
    bg = med(1),
    bb = med(2);
  const dist = i => {
    const k = i * 4;
    const r = d[k] - br,
      gg = d[k + 1] - bg,
      b = d[k + 2] - bb;
    return Math.sqrt(r * r * 0.3 + gg * gg * 0.59 + b * b * 0.11) * 1.7;
  };
  let dev = 0;
  for (const i of border) dev += dist(i);
  dev /= border.length;
  const tol = clamp(dev * 2.2 + 9, 10, 38);
  /* local texture: studio backgrounds are smooth, fabrics have grain */
  const L = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const k = i * 4;
    L[i] = d[k] * 0.299 + d[k + 1] * 0.587 + d[k + 2] * 0.114;
  }
  const T0 = new Float32Array(N);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      T0[i] = Math.abs(L[i] - L[x < W - 1 ? i + 1 : i - 1]) + Math.abs(L[i] - L[y < H - 1 ? i + W : i - W]);
    }
  const TX = new Float32Array(N);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let s = 0,
        n = 0;
      for (let dy = -2; dy <= 2; dy++) {
        const yy = y + dy;
        if (yy < 0 || yy >= H) continue;
        for (let dx = -2; dx <= 2; dx++) {
          const xx = x + dx;
          if (xx < 0 || xx >= W) continue;
          s += T0[yy * W + xx];
          n++;
        }
      }
      TX[y * W + x] = s / n;
    }
  const bt = border.map(i => TX[i]).sort((a, b) => a - b);
  const texTol = bt[Math.floor(bt.length * 0.75)] * 1.8 + 2.5;
  const isBg = i => dist(i) < tol && TX[i] < texTol;
  const bgm = new Uint8Array(N),
    q = new Int32Array(N);
  let qh = 0,
    qt = 0;
  for (const i of border)
    if (!bgm[i] && dist(i) < tol * 1.3) {
      bgm[i] = 1;
      q[qt++] = i;
    }
  while (qh < qt) {
    const i = q[qh++],
      x = i % W,
      y = (i / W) | 0;
    if (x > 0 && !bgm[i - 1] && isBg(i - 1)) {
      bgm[i - 1] = 1;
      q[qt++] = i - 1;
    }
    if (x < W - 1 && !bgm[i + 1] && isBg(i + 1)) {
      bgm[i + 1] = 1;
      q[qt++] = i + 1;
    }
    if (y > 0 && !bgm[i - W] && isBg(i - W)) {
      bgm[i - W] = 1;
      q[qt++] = i - W;
    }
    if (y < H - 1 && !bgm[i + W] && isBg(i + W)) {
      bgm[i + W] = 1;
      q[qt++] = i + W;
    }
  }
  /* background pockets enclosed by the garment (under the arms, between sleeve and body):
     smooth regions of background colour that the flood from the borders cannot reach */
  fillEnclosedBg(
    bgm,
    W,
    H,
    isBg,
    i => dist(i),
    i => TX[i],
    tol,
    texTol,
  );
  /* grow background by 1px into the soft edge so the contour hugs the garment */
  {
    const e = bgm.slice();
    for (let i = 0; i < N; i++) {
      if (bgm[i]) continue;
      const x = i % W,
        y = (i / W) | 0;
      if (
        ((x > 0 && e[i - 1]) || (x < W - 1 && e[i + 1]) || (y > 0 && e[i - W]) || (y < H - 1 && e[i + W])) &&
        dist(i) < tol * 1.6
      )
        bgm[i] = 1;
    }
  }
  for (let i = 0; i < N; i++) out[i] = bgm[i] ? 0 : 255;
  keepMainShapes(out, W, H);
  return finishAuto(out, W, H, dev, 'auto');
}
export function fillEnclosedBg(bgm, W, H, isBg, distOf, texOf, tol, texTol) {
  const N = W * H,
    seen = new Uint8Array(N),
    q = new Int32Array(N),
    min = Math.max(40, N * 0.00015);
  for (let s = 0; s < N; s++) {
    if (bgm[s] || seen[s] || !isBg(s)) continue;
    let qh = 0,
      qt = 0,
      sd = 0,
      st = 0;
    q[qt++] = s;
    seen[s] = 1;
    while (qh < qt) {
      const i = q[qh++],
        x = i % W,
        y = (i / W) | 0;
      sd += distOf(i);
      st += texOf(i);
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1])
        if (j >= 0 && !seen[j] && !bgm[j] && isBg(j)) {
          seen[j] = 1;
          q[qt++] = j;
        }
    }
    if (qt >= min && sd / qt < tol * 0.75 && st / qt < texTol * 0.7) for (let k = 0; k < qt; k++) bgm[q[k]] = 1;
  }
}
/* drop isolated specks (< 0.4 % of the image) left by noise */
export function keepMainShapes(a, W, H) {
  const N = W * H,
    lab = new Int32Array(N),
    q = new Int32Array(N);
  let id = 0;
  const sizes = [0];
  for (let s = 0; s < N; s++) {
    if (!a[s] || lab[s]) continue;
    id++;
    let qh = 0,
      qt = 0;
    q[qt++] = s;
    lab[s] = id;
    let n = 0;
    while (qh < qt) {
      const i = q[qh++];
      n++;
      const x = i % W,
        y = (i / W) | 0;
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1])
        if (j >= 0 && a[j] && !lab[j]) {
          lab[j] = id;
          q[qt++] = j;
        }
    }
    sizes.push(n);
  }
  const min = N * 0.004;
  for (let i = 0; i < N; i++) if (a[i] && sizes[lab[i]] < min) a[i] = 0;
}
export function finishAuto(out, W, H, dev, method) {
  let n = 0;
  for (let i = 0; i < out.length; i++) if (out[i] > 127) n++;
  const cover = n / out.length;
  return {
    alpha: out,
    w: W,
    h: H,
    method,
    cover,
    ok: method === 'transparent' ? cover > 0.03 && cover < 0.99 : dev < 16 && cover > 0.05 && cover < 0.96,
  };
}

/* AI detection, runs in the browser (model downloaded once from the IMG.LY CDN) */
export async function aiMask(g, onProgress) {
  if (!state.bgLib) state.bgLib = await import('https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm');
  const blob = await (await fetch(g.src)).blob();
  const res = await state.bgLib.removeBackground(blob, {
    model: 'isnet_fp16',
    output: { format: 'image/png', type: 'foreground' },
    progress: (k, c, t) => onProgress && onProgress(k, c, t),
  });
  const url = URL.createObjectURL(res);
  const im = await loadImg(url);
  const [W, H] = maskSize(g);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(im, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H).data;
  const a = new Uint8ClampedArray(W * H);
  for (let i = 0; i < a.length; i++) a[i] = d[i * 4 + 3];
  URL.revokeObjectURL(url);
  return { alpha: a, w: W, h: H };
}

/* ---------- Mask editor ---------- */
export function renderMaskView() {
  const v = $('#maskView');
  if (!v) return;
  const g = state.cur;
  if (!state.maskEdit || !g) {
    v.hidden = true;
    return;
  }
  v.hidden = false;
  const m = g.mask;
  const W = m ? m.w : 400,
    H = m ? m.h : Math.round((400 * g.h) / g.w);
  if (v.width !== W || v.height !== H) {
    v.width = W;
    v.height = H;
  }
  const ctx = v.getContext('2d');
  ctx.clearRect(0, 0, W, H);
  ctx.fillStyle = 'rgba(255,90,31,.42)';
  ctx.fillRect(0, 0, W, H);
  if (m) {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(m.canvas, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
  }
}
export function mkStatus(t, err) {
  const s = $('#mkStatus');
  s.textContent = t || '';
  s.classList.toggle('err', !!err);
}
export function startMaskEdit() {
  if (!state.cur) {
    toast('Choisissez d’abord un vêtement.');
    return;
  }
  if (state.cal) endCal();
  closeAllModals();
  select(null);
  state.maskEdit = { tool: 'add', size: +$('#mkSize').value || 40, undo: [] };
  canvas.classList.add('masking');
  $('#maskBanner').hidden = false;
  mkTool('add');
  if (!state.cur.mask) {
    mkStatus('Détection du contour…');
    runAuto();
  } else
    mkStatus(
      state.cur.mask.method === 'ai'
        ? 'Contour détecté par l’IA. Retouchez au pinceau si besoin.'
        : 'Zone orange = hors du vêtement. Retouchez au pinceau si besoin.',
    );
  renderMaskView();
}
export function endMaskEdit() {
  state.maskEdit = null;
  canvas.classList.remove('masking');
  $('#maskBanner').hidden = true;
  $('#brushCur').hidden = true;
  renderMaskView();
  state.lastSig = '';
  sync();
}
export function mkTool(t) {
  if (!state.maskEdit) return;
  state.maskEdit.tool = t;
  document
    .querySelectorAll('[data-mk="add"],[data-mk="erase"]')
    .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mk === t)));
}
export async function runAuto() {
  const g = state.cur;
  const r = await autoMask(g);
  if (r.cover < 0.03 || r.cover > 0.985) {
    mkStatus(
      'Impossible de distinguer le vêtement du fond. Utilisez la détection IA ou peignez le contour au pinceau.',
      true,
    );
    return;
  }
  setMask(g, r.alpha, r.w, r.h, 'auto');
  mkStatus(
    r.ok
      ? 'Contour détecté. Zone orange = hors du vêtement ; retouchez au pinceau si besoin.'
      : 'Fond peu uni : contour approximatif. Essayez la détection IA ou retouchez au pinceau.',
    !r.ok,
  );
}
export function pushUndo() {
  const g = state.cur;
  if (!state.maskEdit || !g) return;
  const u = g.mask
    ? { w: g.mask.w, h: g.mask.h, data: g.mask.canvas.getContext('2d').getImageData(0, 0, g.mask.w, g.mask.h) }
    : { none: true };
  state.maskEdit.undo.push(u);
  if (state.maskEdit.undo.length > 8) state.maskEdit.undo.shift();
}
export function ensureMask(g) {
  if (g.mask) return;
  const [W, H] = maskSize(g);
  setMask(g, new Uint8ClampedArray(W * H).fill(255), W, H, 'edited');
}
export function maskStroke(e) {
  const g = state.cur;
  pushUndo();
  ensureMask(g);
  const m = g.mask;
  const ctx = m.canvas.getContext('2d');
  const R = stage.getBoundingClientRect();
  const toM = ev => [((ev.clientX - R.left) / R.width) * m.w, ((ev.clientY - R.top) / R.height) * m.h];
  const lw = Math.max(1, (state.maskEdit.size / R.width) * m.w);
  ctx.save();
  ctx.globalCompositeOperation = state.maskEdit.tool === 'add' ? 'source-over' : 'destination-out';
  ctx.strokeStyle = '#fff';
  ctx.fillStyle = '#fff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.lineWidth = lw;
  let [lx, ly] = toM(e);
  ctx.beginPath();
  ctx.arc(lx, ly, lw / 2, 0, Math.PI * 2);
  ctx.fill();
  renderMaskView();
  canvas.setPointerCapture(e.pointerId);
  const move = ev => {
    const [x, y] = toM(ev);
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(x, y);
    ctx.stroke();
    lx = x;
    ly = y;
    renderMaskView();
    moveBrush(ev);
  };
  const up = () => {
    ctx.restore();
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    canvas.removeEventListener('pointercancel', up);
    g.mask = Object.assign(maskFromCanvas(m.canvas), { method: 'edited' });
    g.maskVer = (g.maskVer || 0) + 1;
    renderMaskView();
    sync();
    mkStatus('Contour retouché.');
  };
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
}
export function moveBrush(e) {
  const b = $('#brushCur');
  if (!state.maskEdit || state.spaceDown) {
    b.hidden = true;
    return;
  }
  b.hidden = false;
  const s = state.maskEdit.size;
  b.style.width = b.style.height = s + 'px';
  b.style.left = e.clientX - s / 2 + 'px';
  b.style.top = e.clientY - s / 2 + 'px';
  b.classList.toggle('erase', state.maskEdit.tool === 'erase');
}
export function autoMaskOnShow(g) {
  if (g.mask || g.maskTried) return;
  g.maskTried = true;
  autoMask(g)
    .then(r => {
      if (!g.mask && r.ok) {
        setMask(g, r.alpha, r.w, r.h, 'auto');
      }
    })
    .catch(() => {});
}

export function init() {
  $('#maskBanner').addEventListener('click', async e => {
    const b = e.target.closest('[data-mk]');
    if (!b || !state.maskEdit) return;
    const a = b.dataset.mk,
      g = state.cur;
    if (a === 'add' || a === 'erase') mkTool(a);
    else if (a === 'auto') {
      pushUndo();
      mkStatus('Détection du contour…');
      await runAuto();
    } else if (a === 'ai') {
      pushUndo();
      b.disabled = true;
      mkStatus('Chargement du modèle IA (la première fois, quelques dizaines de Mo)…');
      try {
        const r = await aiMask(g, (k, c, t) => {
          if (t) mkStatus(`Téléchargement du modèle IA… ${Math.round((c / t) * 100)} %`);
        });
        setMask(g, r.alpha, r.w, r.h, 'ai');
        mkStatus('Contour détecté par l’IA. Retouchez au pinceau si besoin.');
      } catch (err) {
        console.error(err);
        mkStatus(
          'Détection IA impossible (' +
            (err.message || err) +
            '). Vérifiez la connexion, ou utilisez la détection auto et le pinceau.',
          true,
        );
      } finally {
        b.disabled = false;
      }
    } else if (a === 'undo') {
      const u = state.maskEdit.undo.pop();
      if (!u) {
        mkStatus('Rien à annuler.');
        return;
      }
      if (u.none) {
        g.mask = null;
      } else {
        const ctx = g.mask?.canvas.getContext('2d');
        if (g.mask && g.mask.w === u.w) {
          ctx.putImageData(u.data, 0, 0);
          g.mask = Object.assign(maskFromCanvas(g.mask.canvas), { method: g.mask.method });
        } else {
          const c = document.createElement('canvas');
          c.width = u.w;
          c.height = u.h;
          c.getContext('2d').putImageData(u.data, 0, 0);
          g.mask = Object.assign(maskFromCanvas(c), { method: 'edited' });
        }
      }
      g.maskVer = (g.maskVer || 0) + 1;
      renderMaskView();
      sync();
      mkStatus('Dernière modification annulée.');
    } else if (a === 'clear') {
      pushUndo();
      g.mask = null;
      g.maskVer = (g.maskVer || 0) + 1;
      renderMaskView();
      sync();
      mkStatus('Contour supprimé : les pièces ne sont plus découpées.');
    } else if (a === 'done') endMaskEdit();
  });
  $('#mkSize').addEventListener('input', e => {
    if (state.maskEdit) state.maskEdit.size = +e.target.value;
  });
  canvas.addEventListener('pointermove', e => {
    if (state.maskEdit) moveBrush(e);
  });
  canvas.addEventListener('pointerleave', () => {
    $('#brushCur').hidden = true;
  });
  document.addEventListener(
    'keydown',
    e => {
      if (!state.maskEdit || /INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
      if (e.key === 'Escape' || e.key === 'Enter') {
        e.preventDefault();
        e.stopImmediatePropagation();
        endMaskEdit();
      } else if (e.key === 'x' || e.key === 'X') {
        mkTool(state.maskEdit.tool === 'add' ? 'erase' : 'add');
      } else if (e.key === '[' || e.key === ']') {
        const v = clamp(state.maskEdit.size + (e.key === ']' ? 8 : -8), 6, 160);
        state.maskEdit.size = v;
        $('#mkSize').value = v;
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        e.stopImmediatePropagation();
        document.querySelector('[data-mk="undo"]').click();
      }
    },
    true,
  );
  $('#btnMask').addEventListener('click', () => (state.maskEdit ? endMaskEdit() : startMaskEdit()));
}
