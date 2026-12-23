/* ================= Administration : rubriques et « À faire » =================
   The admin is split into five rubrics (À faire, Catalogue, Savoir-faire, Prix et règles, Réglages); each rubric
   shows only its own tabs. « À faire » lists what is missing or waiting, each line opening the right tab with the
   right filter. The counts are read from the state each time the admin opens: nothing is stored. */
import { state } from '../core/state.js';
import { $ } from '../core/utils.js';
import { esc } from '../commerce/documents.js';
import { allDefs } from './config.js';
import { cfgRender } from './library-config.js';
import { key } from '../ai/settings.js';
import { INSP_TECH, inspFor } from '../guide/inspirations.js';
import { countNewProjects, openProjects } from '../project/projects-list.js';
import { backend } from '../services/backend.js';

const L = x => x?.fr || x?.nom || x?.id || '';
const isMotif = d => ['broderie', 'perlage'].includes(d.info?.technique);
/* pieces the client can buy (garments and embroidery motifs are priced otherwise) */
const sellable = d => d.cat !== 'garments' && !isMotif(d);

/* ---------- navigation ---------- */
export function goTab(tab, filter) {
  const b = document.querySelector(`.cfg-tabs [data-tab="${tab}"]`);
  if (!b) return;
  b.click();
  if (tab === 'cat' && filter) {
    $('#cfgQ').value = '';
    $('#cfgFilter').value = filter;
    cfgRender();
  }
}
function showRubric(rub) {
  document.querySelectorAll('.cfg-rubs [data-rub]').forEach(b => {
    if (b.dataset.rub === rub) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
  });
  let n = 0;
  document.querySelectorAll('.cfg-tabs [data-tab]').forEach(b => {
    const on = b.dataset.rub === rub;
    b.hidden = !on;
    if (on) n++;
  });
  /* a rubric with a single tab needs no second row */
  $('.cfg-tabs').hidden = n < 2;
}
const lastOf = {};
export function initRubrics() {
  document.querySelectorAll('.cfg-tabs [data-tab]').forEach(b =>
    b.addEventListener('click', () => {
      lastOf[b.dataset.rub] = b.dataset.tab;
      showRubric(b.dataset.rub);
    }),
  );
  document.querySelectorAll('.cfg-rubs [data-rub]').forEach(b =>
    b.addEventListener('click', () => {
      const r = b.dataset.rub,
        first = document.querySelector(`.cfg-tabs [data-rub="${r}"]`)?.dataset.tab;
      goTab(lastOf[r] || first);
    }),
  );
  $('#homeRows').addEventListener('click', e => {
    const a = e.target.closest('[data-go]');
    if (!a) return;
    if (a.dataset.go === 'projects') return openProjects('a_attribuer');
    const [tab, filter] = a.dataset.go.split(':');
    goTab(tab, filter);
    if (tab === 'insp' && filter && $('#inspTech')) $('#inspTech').value = filter;
  });
  showRubric('home');
}
let opened = false;
/* the first opening of the session starts on « À faire »; later ones come back where the atelier was */
export function onConfigOpen() {
  const todo = renderHome();
  countNewProjects().then(renderHome);
  if (!opened) {
    opened = true;
    goTab(todo ? 'home' : 'cat');
  }
}

/* ---------- « À faire » ---------- */
function todos() {
  const out = { projets: [], valider: [], completer: [], boutique: [] };
  if (state.newProjects)
    out.projets.push({
      n: state.newProjects,
      t: state.newProjects > 1 ? 'nouveaux projets à attribuer' : 'nouveau projet à attribuer',
      h: 'Envoyés par les clients, sans artisan pour l’instant.',
      go: 'projects',
    });
  const defs = allDefs(),
    R = state.REF;
  const drafts = defs.filter(d => d.cat !== 'garments' && d.info?.valide === false);
  if (drafts.length)
    out.valider.push({
      n: drafts.length,
      t: drafts.length > 1 ? 'pièces non validées' : 'pièce non validée',
      h: 'Invisibles pour les clients tant qu’elles ne sont pas validées (déclinaisons IA, ajouts récents).',
      go: 'cat:draft',
    });
  const noPrice = defs.filter(d => sellable(d) && d.info?.prix == null && !d.hidden);
  if (noPrice.length)
    out.completer.push({
      n: noPrice.length,
      t: noPrice.length > 1 ? 'pièces sans prix' : 'pièce sans prix',
      h: 'Le devis utilise alors une estimation large.',
      go: 'cat:noprice',
    });
  if (R.univers?.length) {
    const noUni = defs.filter(d => d.cat !== 'garments' && !d.hidden && !(d.info?.univers || []).length);
    if (noUni.length)
      out.completer.push({
        n: noUni.length,
        t: noUni.length > 1 ? 'pièces sans univers' : 'pièce sans univers',
        h: 'Elles n’apparaissent pas quand le client filtre par univers.',
        go: 'cat:nouni',
      });
  }
  const noMat = state.lib.garments.filter(g => !g.fromFile && !g.hidden && !(g.details?.compo || []).some(c => c.m));
  if (noMat.length)
    out.completer.push({
      n: noMat.length,
      t: noMat.length > 1 ? 'vêtements sans composition' : 'vêtement sans composition',
      h: 'Sans la matière, le prix est moins précis et la faisabilité n’est pas contrôlée. À remplir dans la fiche du vêtement.',
      go: 'cat:garments',
    });
  const noCost = (R.matieres || []).filter(m => m.cost == null || m.cost === '');
  if (noCost.length)
    out.completer.push({
      n: noCost.length,
      t: noCost.length > 1 ? 'matières sans coût unitaire' : 'matière sans coût unitaire',
      h: noCost
        .slice(0, 4)
        .map(m => L(m) || m.ref)
        .join(', ') + (noCost.length > 4 ? '…' : ''),
      go: 'mat',
    });
  const arts = R.artisans || [];
  if (!arts.length)
    out.completer.push({ n: 0, t: 'Aucun artisan enregistré', h: 'Les projets ne peuvent pas être attribués.', go: 'art' });
  else {
    const orphan = (R.techniques || []).filter(t => !arts.some(a => (a.techniques || []).includes(t.id)));
    if (orphan.length)
      out.completer.push({
        n: orphan.length,
        t: orphan.length > 1 ? 'techniques sans artisan' : 'technique sans artisan',
        h: orphan.map(L).join(', '),
        go: 'art',
      });
  }
  const noInsp = Object.entries(INSP_TECH).filter(([k]) => !inspFor(k).length);
  if (noInsp.length)
    out.completer.push({
      n: noInsp.length,
      t: noInsp.length > 1 ? 'techniques sans photo d’inspiration' : 'technique sans photo d’inspiration',
      h: noInsp.map(([, l]) => l).join(', '),
      go: 'insp:' + noInsp[0][0],
    });
  const shop = state.shop || {};
  if (!shop.email)
    out.boutique.push({
      n: 0,
      t: 'Pas d’e-mail de boutique',
      h: backend.remote
        ? 'Il figure sur les devis. Les projets, eux, arrivent bien dans « Projets ».'
        : 'Les demandes des clients n’arrivent chez personne.',
      go: 'shop',
    });
  if (!shop.nom) out.boutique.push({ n: 0, t: 'Nom de la boutique manquant', h: 'Il figure sur les devis.', go: 'shop' });
  if (!backend.remote && !key())
    out.boutique.push({
      n: 0,
      t: 'Pas de clé OpenAI',
      h: 'L’essayage, la mise au propre des photos et les déclinaisons sont indisponibles.',
      go: 'ia',
    });
  return out;
}
const SECTIONS = [
  ['projets', 'Projets reçus'],
  ['valider', 'À valider'],
  ['completer', 'À compléter'],
  ['boutique', 'Boutique et réglages'],
];
export function renderHome() {
  const box = $('#homeRows');
  if (!box) return 0;
  const T = todos(),
    total = SECTIONS.reduce((s, [k]) => s + T[k].length, 0),
    defs = allDefs(),
    R = state.REF,
    c = k => state.lib[k].length;
  const pl = (n, s, p) => `${n} ${n > 1 ? p : s}`;
  const recap = [
    pl(c('parts'), 'pièce', 'pièces'),
    pl(c('pins'), 'broche', 'broches'),
    pl(c('garments'), 'vêtement', 'vêtements'),
    pl((R.matieres || []).length, 'matière', 'matières'),
    pl((R.techniques || []).length, 'technique', 'techniques'),
    pl((R.artisans || []).length, 'artisan', 'artisans'),
  ]
    .map(x => `<span>${esc(x)}</span>`)
    .join(' · ');
  box.innerHTML =
    `<p class="home-recap">${recap}</p>` +
    (total
      ? SECTIONS.filter(([k]) => T[k].length)
          .map(
            ([k, h]) =>
              `<section><h3>${h}</h3><ul>${T[k]
                .map(
                  x =>
                    `<li><button type="button" class="home-item" data-go="${x.go}"><span class="home-txt"><span class="home-t">${x.n ? `<b>${x.n}</b> ` : ''}${esc(x.t)}</span><span class="home-h">${esc(x.h)}</span></span><span class="home-go" aria-hidden="true">→</span></button></li>`,
                )
                .join('')}</ul></section>`,
          )
          .join('')
      : `<p class="home-ok">Tout est en ordre : rien à valider ni à compléter.</p>`) +
    (defs.length ? '' : `<p class="home-recap">Commencez par Catalogue → Pièces et vêtements pour ajouter vos images.</p>`);
  const badge = $('#homeBadge');
  badge.hidden = !total;
  badge.textContent = total;
  return total;
}
