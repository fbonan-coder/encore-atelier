import { state } from '../core/state.js';
import { money } from '../commerce/catalogue.js';
import { fmtDate, orderRef } from '../commerce/documents.js';
import { $ } from '../core/utils.js';
import { estimate, range } from '../domain/estimate.js';
import { L, dn } from '../domain/referentiel.js';
import { placeLabel } from '../domain/emplacements.js';
import { endDamage, startDamage } from './damage.js';
import { openFiche } from './fiche-ui.js';
import { lineRange, openProject } from './project.js';
import { openProjects } from './projects-list.js';

/* ---------- Recap overrides (proposition chiffrée) ---------- */
export function buildRecap(g) {
  const est = estimate(g);
  const lines = est.items.map(e => ({
    name: dn(e.p.def),
    sub: [e.tech ? L(e.tech) : '', placeLabel(e.p, g)].filter(Boolean).join(' · '),
    ref: e.p.def.info?.reference || '',
    qty: 1,
    pu: e.price,
    total: e.price,
    mats: e.mats.map(x => `${x.m.ref} ${x.m.size || ''} × ${x.qty}`.replace(/\s+/g, ' ')),
  }));
  if (g.info?.prix != null)
    lines.unshift({
      name: g.name,
      sub: 'Vêtement',
      ref: g.info.reference || '',
      qty: 1,
      pu: g.info.prix,
      total: g.info.prix,
      garment: true,
      mats: [],
    });
  return {
    ref: orderRef(g),
    lines,
    sub: est.total,
    pose: 0,
    poseQty: 0,
    total: est.total,
    low: est.low,
    high: est.high,
    minutes: est.minutes,
    missing: 0,
    warns: [],
    count: g.pieces.length,
    date: new Date(),
    client: g.client || null,
    delai: est.delaiJours,
    approx: est.approx,
    spread: est.spread,
  };
}
export function recapDoc(R, img) {
  const rows = R.lines.map((l, k) => [
    { t: String(k + 1) },
    { t: l.name, s: l.sub },
    { t: (l.mats || []).join(' · ') || '—' },
    { t: l.garment ? money(l.pu) : lineRange(l.pu, R.spread) },
  ]);
  const notes = [
    'Fourchette calculée sur les matières et le temps de pose, confirmée par l’artisan retenu. Le prix ne bouge pas tant qu’il reste dans cette fourchette.',
    `Délai indicatif : ${R.delai} jours ouvrés.`,
  ];
  if (R.approx)
    notes.push('Fourchette élargie : certaines informations (étalonnage, matière, composition) restent à préciser.');
  const side = [
    ['Vêtement', state.cur.name],
    ['Éléments', String(R.count)],
    ['Fourchette', range(R.low, R.high)],
    ['Délai', R.delai + ' jours ouvrés'],
  ];
  if (R.client?.name) side.push(['Client', R.client.name]);
  return {
    title: 'Proposition',
    subtitle: 'Personnalisation · ' + state.cur.name,
    ref: R.ref,
    date: fmtDate(R.date),
    image: img,
    side,
    columns: [
      { h: 'N°', w: 0.07, badge: true },
      { h: 'Élément', w: 0.33 },
      { h: 'Matières', w: 0.36 },
      { h: 'Estimation', w: 0.24, num: true },
    ],
    rows,
    totals: [['Fourchette', range(R.low, R.high), true]],
    notes,
  };
}
export function openRecap() {
  return openProject('est');
}

export function init() {
  $('#btnDamage').addEventListener('click', () => (state.dmgMode ? endDamage() : startDamage()));
  $('#btnFiche').addEventListener('click', openFiche);
  $('#btnProject').addEventListener('click', () => openProject('est'));
  $('#btnProjects').addEventListener('click', () => openProjects());
  $('#btnMyProjects').addEventListener('click', () => openProjects());
  document.addEventListener(
    'keydown',
    e => {
      if (state.dmgMode && e.key === 'Escape') {
        e.stopImmediatePropagation();
        endDamage();
      }
    },
    true,
  );
}
