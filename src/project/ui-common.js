import { state } from '../core/state.js';
import { money } from '../commerce/catalogue.js';
import { esc } from '../commerce/documents.js';
import { els } from '../core/dom.js';
import { $, ICO, round5 } from '../core/utils.js';
import { pieceEstimate } from '../domain/estimate.js';
import { qualification } from '../domain/fiche.js';
import { ZONES, ZONE_FR } from '../domain/referentiel.js';
import { checkProject } from '../domain/rules.js';
import { sync } from '../editor/dock.js';
import { guideSync } from '../embroidery/embroidery.js';
import { renderDamages } from './damage.js';

export function zoneOptions(sel) {
  return ZONES.map(z => `<option value="${z}"${z === sel ? ' selected' : ''}>${ZONE_FR[z]}</option>`).join('');
}
export function v1Sync() {
  guideSync();
  if (state.emb) state.emb.sync();
  if (state.rtabs) state.rtabs.sync();
  const chip = $('#ctlChip');
  if (!chip) return;
  if (!state.cur) {
    chip.hidden = true;
    renderDamages();
    return;
  }
  chip.hidden = false;
  if (state.sel) {
    const z = $('#zoneSel');
    z.value = state.sel.zone || 'plat';
    const allowed = state.sel.def.info?.zones || [];
    [...z.options].forEach(o => {
      o.textContent = ZONE_FR[o.value] + (allowed.length && !allowed.includes(o.value) ? ' (non autorisée)' : '');
    });
    try {
      const e = pieceEstimate(state.sel, state.cur);
      const m = $('#selMeta');
      m.hidden = false;
      m.textContent = [m.textContent, '≈ ' + money(round5(e.price))].filter(Boolean).join(' · ');
    } catch (err) {}
  }
  const issues = checkProject(state.cur);
  const nb = issues.filter(x => x.level === 'block').length,
    nw = issues.filter(x => x.level === 'warn').length;
  chip.className = 'ctl-chip ' + (nb ? 'block' : nw ? 'warn' : '');
  chip.querySelector('.t').textContent = nb
    ? `${nb} point${nb > 1 ? 's' : ''} bloquant${nb > 1 ? 's' : ''}`
    : nw
      ? `${nw} point${nw > 1 ? 's' : ''} à vérifier`
      : state.cur.pieces.length
        ? 'Projet conforme'
        : 'Contrôle';
  const bad = new Set(issues.filter(x => x.level === 'block').flatMap(x => x.pieces));
  for (const p of state.cur.pieces) els.get(p.id)?.classList.toggle('bad', bad.has(p.id));
  if (!$('#ctlPop').hidden) renderCtlPop(issues);
  const q = qualification(state.cur);
  $('#gPickSub').textContent += ' · ' + (q.level === 'qualifiee' ? 'pièce qualifiée' : 'pièce repérée');
  $('#btnFiche').classList.toggle('on', q.level === 'qualifiee');
  renderDamages();
}
export function renderCtlPop(issues) {
  const pop = $('#ctlPop');
  issues = issues || checkProject(state.cur);
  pop.innerHTML = issues.length
    ? issues
        .map(
          x =>
            `<div class="issue ${x.level}"><span class="b">${x.level === 'block' ? 'BLOQUANT' : 'À VÉRIFIER'}</span><span>${esc(x.msg)}</span></div>`,
        )
        .join('')
    : `<div class="issue ok"><span class="b">OK</span><span>${state.cur.pieces.length ? 'Le montage respecte la bibliothèque, les règles de style et la faisabilité connue.' : 'Posez des éléments pour lancer le contrôle.'}</span></div>`;
}

export function init() {
  $('#zoneSel').innerHTML = zoneOptions('plat');
  $('#zoneSel').addEventListener('change', e => {
    if (!state.sel) return;
    state.sel.zone = e.target.value;
    sync();
  });
  $('#ctlChip').addEventListener('click', e => {
    e.stopPropagation();
    const p = $('#ctlPop');
    p.hidden = !p.hidden;
    if (!p.hidden) renderCtlPop();
  });
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('#ctlChip,#ctlPop')) $('#ctlPop').hidden = true;
  });
}
