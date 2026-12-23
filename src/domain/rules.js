import { state } from '../core/state.js';
import { isClient } from '../commerce/catalogue.js';
import { estimate } from './estimate.js';
import { GTYPE_FR, fiche, isOwn, supportOf } from './fiche.js';
import { COLOR_FR, DAMAGE_FR, L, SUPPORTS, SUPPORT_FR, ZONE_FR, dn, techById, uniById, unisOf, forbiddenIn } from './referentiel.js';
import { empName, spotOf, zoneOf } from './emplacements.js';
import { pieceGeom } from '../commerce/calibration.js';

/* ---------- rules & checks ---------- */
export function pieceCorners(p, g) {
  const ar = p.def.ar || 1,
    W = g.w,
    H = g.h;
  const w = p.w * W,
    h = w / ar,
    cx = p.x * W,
    cy = p.y * H,
    a = (p.r * Math.PI) / 180;
  return { cx, cy, w, h, a };
}
export function insidePiece(px, py, pc) {
  const dx = px - pc.cx,
    dy = py - pc.cy,
    c = Math.cos(-pc.a),
    s = Math.sin(-pc.a);
  const x = dx * c - dy * s,
    y = dx * s + dy * c;
  return Math.abs(x) <= (pc.w / 2) * 0.92 && Math.abs(y) <= (pc.h / 2) * 0.92;
}
export function damageCovered(dm, g) {
  const W = g.w,
    H = g.h;
  const pts = [[dm.x * W, dm.y * H]];
  for (let k = 0; k < 12; k++) {
    const t = (k / 12) * Math.PI * 2;
    pts.push([(dm.x + Math.cos(t) * dm.rx) * W, (dm.y + Math.sin(t) * dm.ry) * H]);
  }
  return g.pieces.some(p => {
    const pc = pieceCorners(p, g);
    return pts.every(([x, y]) => insidePiece(x, y, pc));
  });
}
export function checkProject(g, { client = isClient() } = {}) {
  const out = [];
  const add = (level, msg, pieces = []) => out.push({ level, msg, pieces });
  if (!g) return out;
  const sup = supportOf(g);
  const st = state.REF.settings;
  const unis = new Set();
  for (const p of g.pieces) {
    const i = p.def.info || {},
      nm = `« ${dn(p.def)} »`;
    if (!i.valide) add(client ? 'block' : 'warn', `${nm} n’est pas validé dans la bibliothèque (brouillon).`, [p.id]);
    if (i.zones?.length && !i.zones.includes(zoneOf(p, g)))
      add('block', `${nm} n’est pas autorisé sur la zone « ${ZONE_FR[zoneOf(p, g)]} ».`, [p.id]);
    if (i.txt) {
      const bad = forbiddenIn(i.txt.text);
      if (bad) add('block', `Le texte « ${i.txt.text} » ne peut pas être brodé (« ${bad} » est exclu).`, [p.id]);
    }
    const t = techById(i.technique);
    /* sizes: what the technique can do, and what fits the emplacement (only when the garment is calibrated) */
    const gm = pieceGeom(p, g);
    if (gm.cal) {
      const big = Math.max(gm.wcm, gm.hcm),
        f = v => String(Math.round(v * 10) / 10).replace('.', ',');
      if (i.txt) {
        const h = +i.txt.h || 0;
        if (st.texteHMin && h && h < st.texteHMin - 0.05)
          add('block', `${nm} : lettres trop petites pour être brodées (minimum ${f(st.texteHMin)} cm).`, [p.id]);
        if (st.texteHMax && h > st.texteHMax + 0.05)
          add('block', `${nm} : lettres trop grandes (maximum ${f(st.texteHMax)} cm).`, [p.id]);
      } else if (t) {
        if (t.tmin && big < t.tmin - 0.05)
          add('block', `${nm} est trop petit pour la technique ${L(t)} (minimum ${f(t.tmin)} cm).`, [p.id]);
        if (t.tmax && big > t.tmax + 0.05)
          add('block', `${nm} est trop grand pour la technique ${L(t)} (maximum ${f(t.tmax)} cm).`, [p.id]);
      }
      const e = spotOf(p, g);
      if (e?.maxw && gm.wcm > e.maxw * 1.05)
        add('warn', `${nm} dépasse la largeur de l’emplacement « ${empName(e)} » (${f(e.maxw)} cm au plus).`, [p.id]);
    }
    if (t && sup && !t.supports.includes(sup))
      add('block', `${L(t)} n’est pas réalisable sur ${SUPPORT_FR[sup].toLowerCase()} (${nm}).`, [p.id]);
    if (t && !sup && !(client && !isOwn(g)) && t.supports.length < SUPPORTS.length)
      add('warn', `Faisabilité de ${nm} à confirmer : matière de la pièce inconnue.`, [p.id]);
    if (i.stock != null && i.stock <= 0) add('block', `${nm} est épuisé.`, [p.id]);
    unisOf(p.def).forEach(u => unis.add(u));
    if (p.off) add('warn', `${nm} est posé hors du vêtement.`, [p.id]);
  }
  for (const e of estimate(g).items) e.issues.forEach(x => add(x.level, x.msg, [e.p.id]));
  if (!st.mixUnivers && unis.size > 1)
    add(
      'block',
      `Les univers de style ne se mélangent pas sur une même pièce (${[...unis].map(u => L(uniById(u))).join(', ')}).`,
      g.pieces.map(p => p.id),
    );
  if (st.maxElements && g.pieces.length > st.maxElements) add('block', `Au plus ${st.maxElements} éléments par pièce.`);
  for (const r of state.REF.rules) {
    if (r.type === 'pair') {
      const A = g.pieces.filter(p => p.def.info?.reference === r.a || dn(p.def) === r.a),
        B = g.pieces.filter(p => p.def.info?.reference === r.b || dn(p.def) === r.b);
      if (A.length && B.length)
        add(
          'block',
          r.msg || `« ${r.a} » et « ${r.b} » ne vont jamais ensemble.`,
          [...A, ...B].map(p => p.id),
        );
    }
    if (r.type === 'couleurs') {
      const fam = p => p.def.info?.famille;
      const A = g.pieces.filter(p => fam(p) === r.a),
        B = g.pieces.filter(p => fam(p) === r.b);
      if (A.length && B.length && (r.a !== r.b || A.length > 1))
        add(
          'block',
          r.msg || `Association de couleurs exclue : ${COLOR_FR[r.a] || r.a} et ${COLOR_FR[r.b] || r.b}.`,
          [...A, ...B].map(p => p.id),
        );
    }
    if (r.type === 'vetement') {
      const f = fiche(g);
      const fam = g.info?.famille || g._fam;
      if (r.cible === 'type' && f.type === r.a) {
        const B = g.pieces.filter(p => p.def.info?.famille === r.b || dn(p.def) === r.b);
        if (B.length)
          add(
            'block',
            r.msg || `Exclu sur un(e) ${GTYPE_FR[r.a] || r.a}.`,
            B.map(p => p.id),
          );
      }
    }
  }
  for (const dm of g.damages || [])
    if (!damageCovered(dm, g))
      add('block', `${DAMAGE_FR[dm.type]} non couvert : posez une réparation qui le recouvre entièrement.`);
  if (state.emb) for (const it of state.emb.issues(g)) out.push(it);
  return out;
}
