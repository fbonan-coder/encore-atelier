import { state } from '../core/state.js';
import { calInfo, pieceGeom } from '../commerce/calibration.js';
import { piecesOrdered } from '../commerce/documents.js';
import { round5 } from '../core/utils.js';
import { supportOf } from './fiche.js';
import { L, dn, matById, techById } from './referentiel.js';
import { execOf, zoneOf } from './emplacements.js';

export function variantsOf(m) {
  return m && m.groupe ? state.REF.matieres.filter(x => x.groupe === m.groupe && x.status !== 'hors') : [];
}
export function pieceEstimate(p, g) {
  const st = state.REF.settings,
    i = p.def.info || {},
    tech = techById(i.technique);
  const gm = pieceGeom(p, g);
  const ar = p.def.ar || 1;
  let approx = false;
  let wcm = gm.cal ? gm.wcm : i.largeur || null;
  if (!wcm) {
    wcm = 7;
    approx = true;
  }
  if (!gm.cal) approx = true;
  const hcm = wcm / ar,
    area = wcm * hcm * (i.txt ? 0.3 : 0.85),
    /* text embroidery: the letters cover about a third of their box */ perim = 2 * (wcm + hcm) * 0.9;
  const scale = i.largeur ? Math.pow(wcm / i.largeur, 2) : 1;
  let matCost = 0,
    minutes = 0;
  const mats = [];
  let delay = 0;
  const issues = [];
  for (const line of i.compo || []) {
    let m = matById(line.mat);
    if (!m) {
      issues.push({ level: 'warn', msg: `Matière inconnue dans la composition de « ${dn(p.def)} »` });
      approx = true;
      continue;
    }
    const vid = p.var?.[line.mat];
    if (vid) {
      const v = matById(vid);
      if (v && v.groupe === m.groupe) m = v;
    }
    let qty = line.scale === 'fixe' ? +line.qty || 0 : (+line.qty || 0) * scale;
    if (['perle', 'sequin', 'patch', 'bouton', 'broche', 'clou'].includes(m.family)) qty = Math.ceil(qty);
    else qty = Math.round(qty * 100) / 100;
    const cost = (m.cost || 0) * qty * (m.family === 'tissu' ? 1 + st.chute / 100 : 1);
    matCost += cost;
    minutes += (m.timeMin || 0) * qty;
    if (m.status === 'hors')
      issues.push({ level: 'block', msg: `« ${L(m)} » est hors référentiel : il ne peut pas être proposé.` });
    if (m.status === 'fournisseur') delay = Math.max(delay, m.delayDays || 0);
    if (m.qty != null && qty > m.qty)
      issues.push({ level: 'block', msg: `Stock insuffisant de « ${L(m)} » (${m.qty} disponibles).` });
    mats.push({ m, qty, cost, line });
  }
  let labour;
  if (tech) {
    minutes += (tech.fixedMin || 0) + (tech.perCm || 0) * perim + (tech.perCm2 || 0) * area;
  } else {
    minutes += i.delai ?? state.shop.delai_pose_defaut_min ?? 10;
  }
  const sup = supportOf(g);
  const cS = sup ? st.coefSupport[sup] || 1 : 1;
  if (!sup) approx = true;
  const cZ = st.coefZone[zoneOf(p, g)] || 1;
  /* embroidery by hand (decided by the emplacement) takes longer and adds days */
  const exec = execOf(p, g);
  const cM = exec === 'main' ? st.coefMain || 1 : 1;
  if (exec === 'main') delay = Math.max(delay, st.delaiMain || 0);
  minutes *= cS * cZ * cM;
  labour = tech ? (minutes / 60) * st.taux : (i.pose ?? state.shop.tarif_pose_defaut ?? 0);
  const article = i.prix ?? 0;
  if (i.prix == null && !(i.compo || []).length) approx = true;
  const price = article + (matCost + labour) * (1 + st.marge / 100);
  return { p, tech, wcm, hcm, mats, matCost, minutes, labour, article, price, approx, delay, issues, exec };
}
export function estimate(g) {
  const st = state.REF.settings;
  const items = piecesOrdered(g).map(p => pieceEstimate(p, g));
  const total = items.reduce((a, b) => a + b.price, 0) + (g.info?.prix || 0);
  const approx = items.some(x => x.approx) || !calInfo(g);
  const spread = (approx ? st.spreadUnknown : st.spread) / 100;
  const minutes = items.reduce((a, b) => a + b.minutes, 0);
  const delay = items.reduce((a, b) => Math.max(a, b.delay), 0);
  return {
    items,
    total,
    low: round5(total * (1 - spread)),
    high: Math.max(round5(total * (1 + spread)), round5(total * (1 - spread)) + 5),
    approx,
    spread,
    minutes,
    forfait: (minutes / 60) * st.taux,
    delaiJours: (st.delaiBase || state.shop.delai_fabrication_jours || 7) + delay,
    extraDelay: delay,
  };
}
export const money0 = n => {
  try {
    return new Intl.NumberFormat(state.LANG === 'en' ? 'en-GB' : 'fr-FR', {
      style: 'currency',
      currency: state.shop.devise || 'EUR',
      maximumFractionDigits: 0,
    }).format(n);
  } catch (e) {
    return Math.round(n) + ' ' + (state.shop.devise || '');
  }
};
export const range = (a, b) => `${money0(a)} – ${money0(b)}`;
