import { loadImg } from '../core/dom.js';

/* ---------- White-background removal ---------- */
export async function knockout(uri) {
  const im = await loadImg(uri);
  const M = 900;
  const s = Math.min(1, M / Math.max(im.naturalWidth, im.naturalHeight));
  const W = Math.max(1, Math.round(im.naturalWidth * s)),
    H = Math.max(1, Math.round(im.naturalHeight * s));
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(im, 0, 0, W, H);
  const d = ctx.getImageData(0, 0, W, H),
    a = d.data,
    seen = new Uint8Array(W * H),
    q = [];
  const white = i => {
    const k = i * 4;
    return a[k + 3] > 0 && a[k] > 226 && a[k + 1] > 226 && a[k + 2] > 226;
  };
  for (let x = 0; x < W; x++) {
    q.push(x, (H - 1) * W + x);
  }
  for (let y = 0; y < H; y++) {
    q.push(y * W, y * W + W - 1);
  }
  while (q.length) {
    const i = q.pop();
    if (seen[i]) continue;
    seen[i] = 1;
    if (!white(i)) continue;
    a[i * 4 + 3] = 0;
    const x = i % W,
      y = (i / W) | 0;
    if (x > 0) q.push(i - 1);
    if (x < W - 1) q.push(i + 1);
    if (y > 0) q.push(i - W);
    if (y < H - 1) q.push(i + W);
  }
  ctx.putImageData(d, 0, 0);
  let x0 = W,
    y0 = H,
    x1 = 0,
    y1 = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      if (a[(y * W + x) * 4 + 3] > 0) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  if (x1 <= x0) return uri;
  const pad = 6,
    w = x1 - x0 + 1 + pad * 2,
    h = y1 - y0 + 1 + pad * 2;
  const o = document.createElement('canvas');
  o.width = w;
  o.height = h;
  o.getContext('2d').drawImage(c, x0 - pad, y0 - pad, w, h, 0, 0, w, h);
  return o.toDataURL('image/png');
}
