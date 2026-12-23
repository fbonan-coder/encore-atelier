/* ================= Sauvegarde automatique =================
   What is placed on a garment is kept in this browser (IndexedDB, store « drafts ») a moment after each change, and
   put back when the app opens again. One draft per garment of the shop or of Mon dressing; a draft belongs to the
   account that made it (guest: ''). Old drafts are removed after 60 days. */
import { state } from '../core/state.js';
import { dressingReady } from '../dressing/dressing.js';
import { showGarment } from '../library/loader.js';
import { backend, onAccount } from '../services/backend.js';
import { localDB } from '../services/local-db.js';
import { toast } from '../ui/toast.js';
import { toDataURL } from './montage.js';

const KEEP = 60 * 24 * 3600 * 1000;
const keyOf = g => (g?.dbId ? (g.dressing ? 'dressing:' : 'shop:') + g.dbId : null);
/* elements made by the client (text, motif, beads, mending) carry their own picture and settings */
export const isMade = d => !!(d.info?.txt || d.info?.motif || d.info?.perle || d.info?.reparation);
/* a motif refers to its shape by an id that changes at each opening: found again by its name */
export function relinkShape(info) {
  for (const k of ['motif', 'perle']) {
    const m = info?.[k];
    if (!m || m.shape || state.lib.parts.some(d => d.id === m.of && d.name === m.name)) continue;
    const same = state.lib.parts.find(d => d.name === m.name && ['broderie', 'perlage'].includes(d.info?.technique));
    if (same) m.of = same.id;
  }
  return info;
}

const seen = new WeakMap(); // garment → what was last saved
const sigOf = g =>
  JSON.stringify([
    g.pieces.map(p => [p.def.id, p.def.v, p.def.name, p.x, p.y, p.w, p.r, p.z, p.zone, p.spot, p.var, p.repairs]),
    g.damages,
    g.dressing ? 0 : g.fiche,
    g.ref,
    g.sent,
  ]);

let timer = null;
export function scheduleDraft() {
  const g = state.cur;
  if (!ready || !keyOf(g)) return;
  clearTimeout(timer);
  timer = setTimeout(() => saveDraft(g).catch(e => console.warn('sauvegarde automatique', e)), 900);
}
async function saveDraft(g) {
  if (state.dragging) return scheduleDraft();
  const id = keyOf(g),
    sig = sigOf(g);
  if (!id || seen.get(g) === sig) return;
  seen.set(g, sig);
  if (!g.pieces.length && !(g.damages || []).length) return localDB.del('drafts', id);
  const defs = [...new Set(g.pieces.map(p => p.def))],
    out = [];
  for (const d of defs)
    out.push(
      d.dbId && !isMade(d)
        ? { path: d.path }
        : {
            name: d.name,
            cat: d.cat,
            group: d.group || '',
            path: d.path || '',
            dw: d.dw,
            ar: d.ar,
            info: JSON.parse(JSON.stringify(d.info || {})),
            src: await toDataURL(d.src),
          },
    );
  await localDB.put('drafts', {
    id,
    user: backend.email || '',
    at: Date.now(),
    w: g.w,
    h: g.h,
    ref: g.ref || null,
    sent: g.sent || null,
    fiche: g.dressing ? null : JSON.parse(JSON.stringify(g.fiche || null)),
    damages: JSON.parse(JSON.stringify(g.damages || [])),
    defs: out,
    pieces: g.pieces.map(({ x, y, w, r, z, zone, spot, var: v, repairs, def }) =>
      JSON.parse(JSON.stringify({ x, y, w, r, z, zone, spot, var: v, repairs, d: defs.indexOf(def) })),
    ),
  });
}

let ready = false;
/* after the catalogue and Mon dressing are loaded: every draft goes back on its garment, the latest is shown */
export async function restoreDrafts() {
  try {
    await dressingReady;
    const all = (await localDB.all('drafts')).sort((a, b) => a.at - b.at);
    let last = null;
    for (const r of all) {
      if (Date.now() - r.at > KEEP) {
        await localDB.del('drafts', r.id);
        continue;
      }
      if (r.user !== (backend.email || '')) continue;
      const g = [...state.lib.garments, ...state.dressing].find(x => keyOf(x) === r.id);
      /* the picture changed since (cleaned photo, back added): the positions would be wrong */
      if (!g || g.pieces.length || (r.w && Math.abs(r.w / r.h - g.w / g.h) > 0.01)) continue;
      const defs = r.defs.map(d =>
        d.src
          ? { ...d, id: (d.cat || 'parts') + '-' + ++state.uid, info: relinkShape(d.info) }
          : [...state.lib.parts, ...state.lib.pins].find(x => x.path === d.path && !x.hidden),
      );
      for (const { d, ...p } of r.pieces) {
        if (!defs[d]) continue; // no longer in the catalogue
        state.zTop = Math.max(state.zTop, p.z || 0);
        g.pieces.push({ ...p, id: ++state.uid, def: defs[d] });
      }
      if (!g.dressing && r.fiche) g.fiche = r.fiche;
      if (r.damages.length && !(g.damages || []).length) g.damages = r.damages;
      g.ref = r.ref;
      g.sent = r.sent;
      seen.set(g, sigOf(g));
      if (g.pieces.length) last = g;
    }
    if (last) {
      for (const g of [...state.lib.garments, ...state.dressing]) await state.emb?.refresh(g.pieces);
      showGarment(last);
      state.guide?.resume();
      if (!last.sent) toast('Votre création a été retrouvée.');
    }
  } catch (e) {
    console.warn('sauvegarde automatique', e);
  }
  ready = true;
}

export function init() {
  /* a guest signs in: the drafts follow */
  onAccount(async () => {
    try {
      for (const r of await localDB.all('drafts'))
        if (!r.user) await localDB.put('drafts', { ...r, user: backend.email });
    } catch (e) {}
  });
}
