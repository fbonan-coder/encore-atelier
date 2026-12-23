import { state } from '../core/state.js';
import { typeOptions } from '../garment/analyze.js';
import { isClient, money } from '../commerce/catalogue.js';
import { esc } from '../commerce/documents.js';
import { els } from '../core/dom.js';
import { $, ICO, round5 } from '../core/utils.js';
import { pieceEstimate } from '../domain/estimate.js';
import { qualification } from '../domain/fiche.js';
import { ZONES, ZONE_FR } from '../domain/referentiel.js';
import { empAvailable, empName, empsFor, moveTo, spotOf, zoneOf } from '../domain/emplacements.js';
import { place } from '../editor/pieces.js';
import { showFaceOf } from '../garment/back.js';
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
  if (document.activeElement !== $('#gType')) $('#gType').innerHTML = typeOptions(state.cur);
  chip.hidden = isClient() && !state.cur.pieces.length;
  if (state.sel) {
    const z = $('#zoneSel');
    z.value = state.sel.zone || 'plat';
    const allowed = state.sel.def.info?.zones || [];
    [...z.options].forEach(o => {
      o.textContent = ZONE_FR[o.value] + (allowed.length && !allowed.includes(o.value) ? ' (non autorisée)' : '');
    });
    /* emplacement: the named place the piece is on; the surface is chosen by hand only elsewhere */
    const g = state.cur,
      e = spotOf(state.sel, g);
    $('#spotSel').innerHTML =
      (e ? '' : '<option value="" selected>Autre emplacement</option>') +
      empsFor(g)
        .map(x => {
          const ok = empAvailable(g, x),
            bad = allowed.length && !allowed.includes(x.zone);
          return `<option value="${esc(x.id)}"${x === e ? ' selected' : ''}${ok ? '' : ' disabled'}>${esc(empName(x))}${bad ? (state.LANG === 'en' ? ' (not allowed)' : ' (non autorisé)') : ok ? '' : state.LANG === 'en' ? ' (photo of the back needed)' : ' (photo du dos)'}</option>`;
        })
        .join('');
    $('#zoneCtl').hidden = !!e;
    state.sel.zone = zoneOf(state.sel, g);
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
        ? isClient()
          ? 'Réalisable'
          : 'Projet conforme'
        : 'Contrôle';
  const bad = new Set(issues.filter(x => x.level === 'block').flatMap(x => x.pieces));
  for (const p of state.cur.pieces) els.get(p.id)?.classList.toggle('bad', bad.has(p.id));
  if (!$('#ctlPop').hidden) renderCtlPop(issues);
  const q = qualification(state.cur);
  if (!isClient()) $('#gPickSub').textContent += ' · ' + (q.level === 'qualifiee' ? 'pièce qualifiée' : 'pièce repérée');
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
  $('#spotSel').addEventListener('change', e => {
    const x = empsFor(state.cur).find(v => v.id === e.target.value);
    if (!state.sel || !x) return;
    if (moveTo(state.sel, state.cur, x)) place(state.sel);
    showFaceOf(x);
    sync();
  });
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
