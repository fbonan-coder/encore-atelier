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

/* shape: catalogue picture (only its silhouette is used); A, B: bead references (B for a gradient, top to
   bottom); wcm: width in cm */
export async function beads(shapeSrc, A, B, wcm) {
  const im = await loadImage(shapeSrc);
  const ar = im.naturalWidth / Math.max(1, im.naturalHeight);
  const hcm = wcm / ar;
  /* pixels per cm: about 1200 px at most on the long side */
  const ppc = Math.min(80, 1200 / Math.max(wcm, hcm));
  const W = wcm * ppc,
    H = hcm * ppc;
  const sh = canvas(W, H),
    sx = sh.getContext('2d', { willReadFrequently: true });
  sx.drawImage(im, 0, 0, sh.width, sh.height);
  const alpha = sx.getImageData(0, 0, sh.width, sh.height).data;
  const inside = (x, y) => {
    const X = Math.round(x),
      Y = Math.round(y);
    return X >= 0 && Y >= 0 && X < sh.width && Y < sh.height && alpha[(Y * sh.width + X) * 4 + 3] > 127;
  };
  const dA = (beadMM(A) / 10) * ppc,
    dB = B ? (beadMM(B) / 10) * ppc : dA;
  /* grid of the smaller bead: bigger ones (sequins) overlap like scales */
  const d = Math.min(dA, dB),
    step = d * 1.04,
    row = step * 0.866;
  const out = canvas(W, H),
    x = out.getContext('2d');
  const counts = new Map();
  let r = 0,
    seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = d / 2; y < H; y += row, r++) {
    for (let cx = d / 2 + (r % 2 ? step / 2 : 0); cx < W; cx += step) {
      if (!inside(cx, y)) continue;
      /* gradient: the share of B grows from top to bottom, mixed bead by bead */
      const m = B && rnd() < y / H ? B : A;
      counts.set(m.id, (counts.get(m.id) || 0) + 1);
      drawBead(x, cx, y, ((m === B ? dB : dA) / 2) * 0.96, m);
    }
  }
  return { src: out.toDataURL('image/png'), ar, counts };
}
function drawBead(x, cx, cy, rad, m) {
  const col = m.color || '#888888';
  if (m.family === 'sequin') {
    const g = x.createLinearGradient(cx - rad, cy - rad, cx + rad, cy + rad);
    g.addColorStop(0, shade(col, 0.55));
    g.addColorStop(0.45, col);
    g.addColorStop(1, shade(col, -0.35));
    x.fillStyle = g;
    x.beginPath();
    x.arc(cx, cy, rad, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = shade(col, -0.5);
    x.beginPath();
    x.arc(cx, cy, rad * 0.14, 0, Math.PI * 2);
    x.fill();
    return;
  }
  const g = x.createRadialGradient(cx - rad * 0.35, cy - rad * 0.4, rad * 0.1, cx, cy, rad);
  g.addColorStop(0, shade(col, 0.6));
  g.addColorStop(0.35, col);
  g.addColorStop(1, shade(col, -0.45));
  x.fillStyle = g;
  x.beginPath();
  x.arc(cx, cy, rad, 0, Math.PI * 2);
  x.fill();
  /* the hole of a seed bead */
  x.fillStyle = shade(col, -0.6);
  x.beginPath();
  x.arc(cx + rad * 0.08, cy + rad * 0.05, rad * 0.22, 0, Math.PI * 2);
  x.fill();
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
