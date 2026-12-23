/* ================= Rendu des perles et des réparations visibles =================
   Pure drawing helpers (canvas), used by the Broderie panel.
   - beads(): a shape of the catalogue filled with beads or sequins at their real size, in one colour or in a
     gradient between two references; returns the picture and how many of each reference it takes.
   - mending(): a visible mending (sashiko, boro, woven darning) on an optional fabric patch. */

const canvas = (w, h) => {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
};
const loadImage = src =>
  new Promise((res, rej) => {
    const im = new Image();
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
const hexRGB = h => {
  const m = /^#?([0-9a-f]{6})$/i.exec(h || '');
  const n = m ? parseInt(m[1], 16) : 0x777777;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const shade = (hex, k) => {
  const [r, g, b] = hexRGB(hex);
  const f = v => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
};
/* a bead's diameter in mm: its width if set, otherwise the number in its size (« 3 mm ») */
export const beadMM = m => +m?.lmm || parseFloat(String(m?.size || '').replace(',', '.')) || 3;

/* version of the drawing: pictures made by an older one are drawn again when a creation is opened */
export const BEADS_V = 2;

/* where the beads go: like a beader works, one row along the outline, then the inside filled tightly.
   alpha: silhouette, w × h, in a small field where a bead is about D pixels wide. Returns [x, y]… in the field. */
function layBeads(alpha, w, h, D) {
  const inside = i => alpha[i * 4 + 3] > 127;
  /* distance to the outline (two passes) */
  const dist = new Float32Array(w * h);
  const at = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : dist[y * w + x]);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      dist[i] = inside(i) ? Math.min(at(x - 1, y) + 1, at(x, y - 1) + 1, at(x - 1, y - 1) + 1.414, at(x + 1, y - 1) + 1.414) : 0;
    }
  let max = 0;
  for (let y = h - 1; y >= 0; y--)
    for (let x = w - 1; x >= 0; x--) {
      const i = y * w + x;
      if (dist[i])
        dist[i] = Math.min(dist[i], at(x + 1, y) + 1, at(x, y + 1) + 1, at(x + 1, y + 1) + 1.414, at(x - 1, y + 1) + 1.414);
      if (dist[i] > max) max = dist[i];
    }
  const out = [],
    cell = D,
    gw = Math.ceil(w / cell) + 1,
    grid = new Map();
  const free = (x, y, r) => {
    const cx = (x / cell) | 0,
      cy = (y / cell) | 0;
    for (let j = cy - 1; j <= cy + 1; j++)
      for (let i = cx - 1; i <= cx + 1; i++)
        for (const [a, b] of grid.get(j * gw + i) || []) if ((a - x) ** 2 + (b - y) ** 2 < r * r) return false;
    return true;
  };
  const put = (x, y) => {
    out.push([x, y]);
    const k = ((y / cell) | 0) * gw + ((x / cell) | 0);
    if (!grid.has(k)) grid.set(k, []);
    grid.get(k).push([x, y]);
  };
  const STEP = D * 0.99,
    R = Math.ceil(D * 1.3);
  /* the next bead of a row: the closest free place on the same line, a little more than one bead away */
  const next = (x, y, lv, dx, dy) => {
    let best = null,
      bs = 1e9;
    for (let j = -R; j <= R; j++)
      for (let i = -R; i <= R; i++) {
        const q = Math.hypot(i, j);
        if (q < STEP || q > D * 1.28) continue;
        const X = x + i,
          Y = y + j,
          e = Math.abs(at(X, Y) - lv);
        if (e > 1.2 || !at(X, Y)) continue;
        const s = (q - STEP) * 1.5 + e * 1.5 - ((i * dx + j * dy) / q) * D * 0.35;
        if (s < bs && free(X, Y, STEP)) {
          bs = s;
          best = [X, Y, i / q, j / q];
        }
      }
    return best;
  };
  /* the row along the outline (in the middle of the line when the shape is thinner than a bead) */
  const lv = Math.min(D * 0.47, max * 0.85);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (Math.abs(dist[y * w + x] - lv) > 0.75 || !free(x, y, STEP)) continue;
      put(x, y);
      let c = [x, y, 0, 0];
      while ((c = next(c[0], c[1], lv, c[2], c[3]))) put(c[0], c[1]);
    }
  /* the inside: a tight honeycomb, a little too dense, whose beads push each other until they fit the row */
  const edge = out.length,
    pts = out.map(([x, y]) => [x, y]),
    S = D * 0.95;
  let r = 0;
  for (let y = 0; y < h; y += S * 0.866, r++)
    for (let x = r % 2 ? S / 2 : 0; x < w; x += S) if (at(Math.round(x), Math.round(y)) > D * 1.12) pts.push([x, y]);
  const near = fn => {
    const m = new Map();
    pts.forEach((p, i) => {
      const k = ((p[1] / cell) | 0) * gw + ((p[0] / cell) | 0);
      if (!m.has(k)) m.set(k, []);
      m.get(k).push(i);
    });
    pts.forEach((p, i) => {
      const cx = (p[0] / cell) | 0,
        cy = (p[1] / cell) | 0;
      for (let j = cy - 1; j <= cy + 1; j++)
        for (let q = cx - 1; q <= cx + 1; q++) for (const o of m.get(j * gw + q) || []) if (o !== i) fn(i, o);
    });
  };
  for (let it = 0; it < 60; it++) {
    const mv = pts.map(() => [0, 0]);
    near((i, o) => {
      if (i < edge) return;
      const dx = pts[i][0] - pts[o][0],
        dy = pts[i][1] - pts[o][1],
        q = Math.hypot(dx, dy) || 0.01;
      if (q >= D) return;
      const f = ((D - q) / q) * (o < edge ? 0.6 : 0.32);
      mv[i][0] += dx * f;
      mv[i][1] += dy * f;
    });
    for (let i = edge; i < pts.length; i++) {
      const X = pts[i][0] + mv[i][0],
        Y = pts[i][1] + mv[i][1];
      if (at(Math.round(X), Math.round(Y)) > D * 0.8) pts[i] = [X, Y];
    }
  }
  for (const [x, y] of pts.slice(edge)) if (free(x, y, D * 0.82)) put(x, y);
  /* the last gaps */
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) if (dist[y * w + x] >= lv * 0.8 && free(x, y, D * 0.86)) put(x, y);
  return out;
}

/* shape: catalogue picture (only its silhouette is used); A, B: bead references (B for a gradient, top to
   bottom); wcm: width in cm */
export async function beads(shapeSrc, A, B, wcm) {
  const im = await loadImage(shapeSrc);
  const ar = im.naturalWidth / Math.max(1, im.naturalHeight);
  const hcm = wcm / ar;
  /* pixels per cm: about 1400 px at most on the long side */
  const ppc = Math.min(110, 1400 / Math.max(wcm, hcm));
  const W = wcm * ppc,
    H = hcm * ppc;
  const dA = (beadMM(A) / 10) * ppc,
    dB = B ? (beadMM(B) / 10) * ppc : dA;
  /* spacing of the smaller bead: bigger ones (sequins) overlap like scales */
  const d = Math.min(dA, dB);
  const D = Math.min(10, d),
    k = d / D;
  const sh = canvas(W / k, H / k),
    sx = sh.getContext('2d', { willReadFrequently: true });
  sx.imageSmoothingQuality = 'high';
  sx.drawImage(im, 0, 0, sh.width, sh.height);
  const spots = layBeads(sx.getImageData(0, 0, sh.width, sh.height).data, sh.width, sh.height, D);
  const out = canvas(W, H),
    x = out.getContext('2d');
  const counts = new Map();
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const list = spots
    .sort((a, b) => a[1] - b[1])
    .map(([sx0, sy0]) => {
      const cx = (sx0 + 0.5) * k,
        cy = (sy0 + 0.5) * k;
      /* gradient: the share of B grows from top to bottom, mixed bead by bead */
      const m = B && rnd() < cy / H ? B : A;
      counts.set(m.id, (counts.get(m.id) || 0) + 1);
      return { cx, cy, m, r: ((m === B ? dB : dA) / 2) * (0.96 + rnd() * 0.05), t: rnd(), u: rnd() };
    });
  /* the shadow each bead leaves on the fabric and on its neighbours */
  for (const { cx, cy, r } of list) {
    const g = x.createRadialGradient(cx + r * 0.18, cy + r * 0.3, r * 0.5, cx + r * 0.18, cy + r * 0.3, r * 1.25);
    g.addColorStop(0, 'rgba(0,0,0,.5)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = g;
    x.beginPath();
    x.arc(cx + r * 0.18, cy + r * 0.3, r * 1.25, 0, Math.PI * 2);
    x.fill();
  }
  for (const b of list) drawBead(x, b.cx, b.cy, b.r, b.m, b.t, b.u);
  /* WebP is five times lighter; a browser that cannot write it gives a PNG */
  return { src: out.toDataURL('image/webp', 0.92), ar, counts };
}
/* a little relief on an embroidered shape: lit edge at the upper left, darker one at the lower right */
export function relief(ctx, w, h, size) {
  const sil = canvas(w, h),
    s = sil.getContext('2d');
  s.fillRect(0, 0, w, h);
  s.globalCompositeOperation = 'destination-out';
  s.drawImage(ctx.canvas, 0, 0);
  ctx.save();
  ctx.globalCompositeOperation = 'source-atop';
  for (const [dx, col] of [
    [1, 'rgba(255,255,255,.55)'],
    [-1, 'rgba(0,0,0,.55)'],
  ]) {
    /* only the shadow of what surrounds the shape is drawn, falling inside it */
    ctx.shadowColor = col;
    ctx.shadowBlur = size * 1.6;
    ctx.shadowOffsetX = 4 * w + dx * size * 0.5;
    ctx.shadowOffsetY = dx * size;
    ctx.drawImage(sil, -4 * w, 0);
  }
  ctx.restore();
}
const METAL = /dor[ée]|\bor\b|argent|m[ée]tal|laiton|cuivre|bronze|gold|silver|brass|copper/i;
/* t, u: 0–1, what makes a bead a little different from its neighbour (angle, brightness) */
function drawBead(x, cx, cy, r, m, t = 0.5, u = 0.5) {
  const col = m.color || '#888888';
  const [R, G, B] = hexRGB(col),
    lum = (R * 0.3 + G * 0.59 + B * 0.11) / 255;
  const disc = (px, py, rad, fill) => {
    x.fillStyle = fill;
    x.beginPath();
    x.arc(px, py, rad, 0, Math.PI * 2);
    x.fill();
  };
  if (m.family === 'sequin') {
    /* a flat metallic disc, slightly tilted: each one catches the light at its own angle */
    const a = -Math.PI * 0.25 + (t - 0.5) * 2.2,
      ca = Math.cos(a) * r,
      sa = Math.sin(a) * r,
      hot = 0.3 + u * 0.4;
    const g = x.createLinearGradient(cx - ca, cy - sa, cx + ca, cy + sa);
    g.addColorStop(0, shade(col, -0.3));
    g.addColorStop(Math.max(0.05, hot - 0.22), shade(col, 0.05));
    g.addColorStop(hot, shade(col, 0.55 + u * 0.4));
    g.addColorStop(Math.min(0.95, hot + 0.16), shade(col, 0.1));
    g.addColorStop(1, shade(col, -0.45));
    disc(cx, cy, r, g);
    x.strokeStyle = shade(col, -0.5);
    x.lineWidth = Math.max(0.6, r * 0.05);
    x.beginPath();
    x.arc(cx, cy, r * 0.97, 0, Math.PI * 2);
    x.stroke();
    /* the lit edge */
    x.strokeStyle = shade(col, 0.75);
    x.beginPath();
    x.arc(cx, cy, r * 0.92, Math.PI * 1.05, Math.PI * 1.6);
    x.stroke();
    disc(cx, cy, r * 0.13, shade(col, -0.65));
    return;
  }
  const metal = METAL.test([m.fr, m.en, m.ref].join(' '));
  /* body: lit from the upper left, darker rim, light coming back at the bottom */
  const g = x.createRadialGradient(cx - r * 0.32, cy - r * 0.38, r * 0.05, cx, cy, r);
  const v = (u - 0.5) * 0.22;
  if (metal) {
    /* gold darkens towards brown, not green */
    const warm = R > B * 1.4,
      dark = k => (warm ? `rgb(${(R * k) | 0},${(G * k * 0.86) | 0},${(B * k * 0.7) | 0})` : shade(col, k - 1));
    g.addColorStop(0, shade(col, 0.85));
    g.addColorStop(0.3, shade(col, 0.45 + v));
    g.addColorStop(0.6, shade(col, 0.1 + v));
    g.addColorStop(0.85, dark(0.62));
    g.addColorStop(1, dark(0.78));
  } else {
    const light = lum > 0.7;
    g.addColorStop(0, shade(col, 0.5));
    g.addColorStop(0.35, shade(col, 0.2 + v));
    g.addColorStop(0.75, shade(col, (light ? -0.04 : -0.12) + v / 2));
    g.addColorStop(1, shade(col, light ? -0.22 : -0.45));
  }
  disc(cx, cy, r, g);
  /* light coming back from below: glass is not opaque */
  const back = x.createRadialGradient(cx + r * 0.32, cy + r * 0.42, 0, cx + r * 0.32, cy + r * 0.42, r * 0.5);
  back.addColorStop(0, `rgba(${metal ? '255,240,200' : '255,255,255'},${metal ? 0.3 : 0.2})`);
  back.addColorStop(1, 'rgba(255,255,255,0)');
  disc(cx + r * 0.32, cy + r * 0.42, r * 0.5, back);
  /* the reflection of the light, small and sharp */
  const hx = cx - r * (0.3 + (t - 0.5) * 0.16),
    hy = cy - r * (0.38 + (u - 0.5) * 0.12),
    hr = r * (0.3 + u * 0.12);
  const hl = x.createRadialGradient(hx, hy, 0, hx, hy, hr);
  hl.addColorStop(0, 'rgba(255,255,255,.98)');
  hl.addColorStop(0.45, `rgba(255,255,255,${0.55 + u * 0.35})`);
  hl.addColorStop(1, 'rgba(255,255,255,0)');
  disc(hx, hy, hr, hl);
}

/* point: { motif: lignes | croix | vagues | boro | tissage }; thread: hex; fabric: hex or null; wcm × hcm */
export function mending(point, thread, fabric, wcm, hcm) {
  const ppc = Math.min(60, 900 / Math.max(wcm, hcm));
  const W = wcm * ppc,
    H = hcm * ppc;
  const c = canvas(W, H),
    x = c.getContext('2d');
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const pad = Math.min(W, H) * 0.06;
  /* the fabric patch: slightly irregular edges and a woven texture */
  const edge = () => {
    x.beginPath();
    x.moveTo(pad, pad);
    for (const [ax, ay] of [
      [W - pad, pad],
      [W - pad, H - pad],
      [pad, H - pad],
    ])
      x.lineTo(ax + (rnd() - 0.5) * pad * 0.6, ay + (rnd() - 0.5) * pad * 0.6);
    x.closePath();
  };
  if (fabric) {
    x.save();
    x.shadowColor = 'rgba(0,0,0,0.28)';
    x.shadowBlur = pad * 0.8;
    x.shadowOffsetY = pad * 0.25;
    if (point.motif === 'boro') {
      /* boro: three layered pieces of the fabric, in slightly different washes */
      const rects = [
        [0.04, 0.08, 0.6, 0.55, 0.12],
        [0.32, 0.3, 0.64, 0.62, -0.12],
        [0.08, 0.52, 0.5, 0.44, 0.25],
      ];
      for (const [rx, ry, rw, rh, k] of rects) {
        x.fillStyle = shade(fabric, k);
        x.fillRect(rx * W, ry * H, rw * W, rh * H);
      }
    } else {
      edge();
      x.fillStyle = fabric;
      x.fill();
    }
    x.restore();
    /* weave */
    x.save();
    x.globalAlpha = 0.12;
    x.strokeStyle = shade(fabric, 0.5);
    x.lineWidth = 1;
    for (let i = 0; i < W; i += 3) {
      x.beginPath();
      x.moveTo(i, 0);
      x.lineTo(i + H * 0.25, H);
      x.stroke();
    }
    x.restore();
    x.globalCompositeOperation = 'source-atop';
  }
  /* the stitches */
  const sw = Math.max(1.6, ppc * 0.09),
    dash = ppc * 0.45,
    gap = ppc * 0.22;
  x.strokeStyle = thread;
  x.fillStyle = thread;
  x.lineWidth = sw;
  x.lineCap = 'round';
  x.setLineDash([dash, gap]);
  const inner = fabric ? pad * 1.4 : sw;
  const L = ppc * 0.6; // spacing between rows: 6 mm
  const m = point.motif;
  if (m === 'lignes' || m === 'boro') {
    for (let y = inner; y < H - inner; y += L) {
      x.lineDashOffset = rnd() * dash;
      x.beginPath();
      x.moveTo(inner, y);
      x.lineTo(W - inner, y);
      x.stroke();
    }
  } else if (m === 'vagues') {
    for (let y = inner + L; y < H - inner; y += L) {
      x.beginPath();
      for (let X = inner; X <= W - inner; X += 2) {
        const Y = y + Math.sin((X / ppc) * 2.2) * L * 0.3;
        if (X === inner) x.moveTo(X, Y);
        else x.lineTo(X, Y);
      }
      x.stroke();
    }
  } else if (m === 'croix') {
    x.setLineDash([]);
    const a = L * 0.28;
    for (let y = inner + a; y < H - inner; y += L)
      for (let X = inner + a; X < W - inner; X += L) {
        x.beginPath();
        x.moveTo(X - a, y);
        x.lineTo(X + a, y);
        x.moveTo(X, y - a);
        x.lineTo(X, y + a);
        x.stroke();
      }
  } else if (m === 'tissage') {
    /* woven darning: warp threads, then weft threads going over and under */
    x.setLineDash([]);
    const s = Math.max(sw * 1.6, ppc * 0.16);
    for (let X = inner; X < W - inner; X += s * 1.2) {
      x.beginPath();
      x.moveTo(X, inner);
      x.lineTo(X, H - inner);
      x.stroke();
    }
    let k = 0;
    for (let y = inner; y < H - inner; y += s * 1.2, k++)
      for (let X = inner, j = 0; X < W - inner; X += s * 1.2, j++)
        if ((j + k) % 2 === 0) {
          x.fillStyle = shade(thread, 0.18);
          x.fillRect(X - s * 0.6, y - sw / 2, s * 1.2, sw);
        }
  }
  x.setLineDash([]);
  x.globalCompositeOperation = 'source-over';
  return { src: c.toDataURL('image/png'), ar: W / H };
}
