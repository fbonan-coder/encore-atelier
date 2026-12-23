import { state } from '../core/state.js';
import { fiche } from './fiche.js';
import { L, ZONE_FR } from './referentiel.js';

/* ================= Emplacements =================
   Named places on the garment (Poitrine gauche, Manche droite, Poche, Col…), set in Administration →
   Emplacements. Each one has a position in the garment's box, a surface (the zone used for pricing and for
   the zones allowed by a design) and, for embroidery, whether it is done by machine or by hand.
   The position of a piece decides its emplacement: the nearest one, if the piece is close enough. */

export const KIND_FR = { haut: 'Hauts', bas: 'Pantalons', jupe: 'Jupes', robe: 'Robes', sac: 'Sacs', tous: 'Tous les vêtements' };
export const FACE_FR = { devant: 'Devant', dos: 'Dos' };
export const EXEC_FR = { machine: 'Brodé à la machine', main: 'Brodé à la main' };
const KIND_OF = { jean: 'bas', pantalon: 'bas', jupe: 'jupe', robe: 'robe', sac: 'sac' };

/* two legs: at the bottom of the outline, the middle is empty between two filled sides */
const legs = new WeakMap();
function hasLegs(g) {
  const m = g?.mask;
  if (!m || !m.alpha) return false;
  if (legs.has(m)) return legs.get(m);
  const B = garmentBox(g);
  let n = 0;
  const on = (fx, fy) => m.alpha[Math.round((B.y + fy * B.h) * m.h) * m.w + Math.round((B.x + fx * B.w) * m.w)] > 127;
  for (const fy of [0.7, 0.75, 0.8, 0.85, 0.9]) {
    const row = Array.from({ length: 41 }, (_, i) => on(i / 40, fy));
    if (!row[20] && row.slice(2, 18).some(Boolean) && row.slice(23, 39).some(Boolean)) n++;
  }
  const yes = n >= 4 && on(0.5, 0.12) && on(0.5, 0.2);
  legs.set(m, yes);
  return yes;
}
/* the type chosen or known; without one, the outline tells trousers from the rest */
export const garmentKind = g => {
  const t = g && fiche(g).type;
  return t ? KIND_OF[t] || 'haut' : hasLegs(g) ? 'bas' : 'haut';
};
export const empById = id => (state.REF.emplacements || []).find(e => e.id === id) || null;
export const empsFor = g => {
  const k = garmentKind(g);
  return (state.REF.emplacements || []).filter(e => e.kind === 'tous' || e.kind === k);
};
export const empName = e => (e ? L(e) : '');

/* the garment's box on the photo (from its outline); a wide box means front and back side by side */
const boxes = new WeakMap();
/* bounding box of the garment's outline between two horizontal fractions of the picture */
function bbox(m, a = 0, b = 1) {
  let x0 = m.w,
    y0 = m.h,
    x1 = 0,
    y1 = 0;
  const X0 = Math.floor(a * m.w),
    X1 = Math.ceil(b * m.w);
  for (let y = 0; y < m.h; y += 2)
    for (let x = X0; x < X1; x += 2)
      if (m.alpha[y * m.w + x] > 127) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  return x1 > x0 && y1 > y0 ? { x: x0 / m.w, y: y0 / m.h, w: (x1 - x0) / m.w, h: (y1 - y0) / m.h } : null;
}
export function garmentBox(g) {
  const m = g.mask,
    split = g.fiche?.details?.dos?.split || 0;
  const c = boxes.get(g);
  if (c && c.m === m && c.w === g.w && c.h === g.h && c.split === split) return c.box;
  let box;
  if (split) {
    /* photo of the back added: front on the left of the split, back on the right */
    const f = (m && m.alpha && bbox(m, 0, split)) || { x: 0.1 * split, y: 0.08, w: 0.8 * split, h: 0.84 };
    const b = (m && m.alpha && bbox(m, split, 1)) || { x: split + 0.1 * (1 - split), y: 0.08, w: 0.8 * (1 - split), h: 0.84 };
    box = { ...f, both: true, back: b };
  } else {
    const b = (m && m.alpha && bbox(m)) || { x: 0.15, y: 0.08, w: 0.7, h: 0.84 };
    const both = (b.w * g.w) / (b.h * g.h) > 1.15; // front and back side by side: the front is on the left
    box = { ...b, w: both ? b.w / 2 : b.w, both, back: both ? { ...b, x: b.x + b.w / 2, w: b.w / 2 } : null };
  }
  boxes.set(g, { m, w: g.w, h: g.h, split, box });
  return box;
}
/* the back can be used only when the photo shows it */
export const hasBack = g => !!(g && garmentBox(g).both);
export const empAvailable = (g, e) => e.face !== 'dos' || hasBack(g);

/* a point of the garment near the emplacement (moved inward when the preset falls outside the outline) */
export function empXY(g, e) {
  if (!g || !e || !empAvailable(g, e)) return null;
  const B = garmentBox(g),
    b = e.face === 'dos' ? B.back : B,
    m = g.mask;
  const cx = b.x + e.fx * b.w,
    cy = b.y + e.fy * b.h;
  if (!m || !m.alpha) return { x: cx, y: cy };
  const inside = (x, y) => {
    const X = Math.round(x * m.w),
      Y = Math.round(y * m.h);
    return X >= 0 && Y >= 0 && X < m.w && Y < m.h && m.alpha[Y * m.w + X] > 127;
  };
  if (inside(cx, cy)) return { x: cx, y: cy };
  const mx = b.x + b.w / 2;
  for (let k = 1; k <= 20; k++) {
    const x = cx + ((mx - cx) * k) / 20,
      y = cy + (b.y + b.h / 2 - cy) * (k / 40);
    if (inside(x, y)) return { x, y };
  }
  return { x: cx, y: cy };
}

/* the emplacement of a piece: the nearest one, when the piece is close to it */
export function spotOf(p, g) {
  if (!p || !g) return null;
  let best = null,
    bd = Infinity;
  const ar = g.w / Math.max(g.h, 1);
  for (const e of empsFor(g)) {
    const at = empXY(g, e);
    if (!at) continue;
    const d = Math.hypot((p.x - at.x) * ar, p.y - at.y) - (e.id === p.spot ? 0.03 : 0);
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best && bd < 0.11 ? best : null;
}
/* hand or machine embroidery for an embroidered piece (text or motif) */
export function execOf(p, g) {
  if (p?.def?.info?.technique !== 'broderie') return null;
  return spotOf(p, g)?.broderie === 'main' ? 'main' : 'machine';
}

/* where a design goes when the client taps it: the first free emplacement among those its zones allow */
export function freeSpot(g, def) {
  const zones = def?.info?.zones || [];
  const taken = (state.cur?.pieces || []).map(p => spotOf(p, g)?.id).filter(Boolean);
  const list = empsFor(g).filter(e => empAvailable(g, e) && (!zones.length || zones.includes(e.zone)));
  const e = list.find(x => !taken.includes(x.id)) || list[0];
  return e ? { e, ...empXY(g, e) } : null;
}
/* move a piece to an emplacement */
export function moveTo(p, g, e) {
  const at = empXY(g, e);
  if (!at) return false;
  p.x = at.x;
  p.y = at.y;
  p.spot = e.id;
  p.zone = e.zone;
  return true;
}

/* the surface of a piece: its emplacement's, otherwise the one chosen by hand */
export const zoneOf = (p, g) => spotOf(p, g)?.zone || p.zone || 'plat';
/* « Manche gauche · brodé à la main », or the surface when the piece is not on a named emplacement */
export function placeLabel(p, g) {
  const e = spotOf(p, g),
    x = execOf(p, g);
  return [e ? empName(e) : ZONE_FR[p.zone || 'plat'], x ? (x === 'main' ? 'brodé à la main' : 'brodé à la machine') : '']
    .filter(Boolean)
    .join(' · ');
}
