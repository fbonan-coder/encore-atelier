import { state } from '../core/state.js';
import { $ } from '../core/utils.js';
import { esc } from '../commerce/documents.js';
import { refChanged, smallImage } from '../config/tables.js';
import { toast } from '../ui/toast.js';

/* ================= Le champ des possibles =================
   Photos of finished work, chosen by the atelier (Administration → Inspirations) and tagged with a technique.
   The guided path shows them when the client picks a technique, so they see what each one gives. */

export const INSP_TECH = {
  text: 'Broderie de texte',
  motif: 'Motif brodé',
  perle: 'Broderie perlée',
  rep: 'Réparation visible',
  parts: 'Patch',
  pins: 'Broche',
};
export const inspirations = () => state.REF.inspirations || [];
export const inspFor = k => inspirations().filter(x => x.tech === k);

export function renderInsp() {
  const box = $('#inspRows');
  if (!box) return;
  const list = inspirations();
  box.innerHTML = list.length
    ? list
        .map(
          (x, i) => `<figure class="insp-card" data-i="${i}">
            <img alt="" src="${esc(x.img)}">
            <select class="input" data-k="tech" aria-label="Technique">${Object.entries(INSP_TECH)
              .map(([k, l]) => `<option value="${k}"${x.tech === k ? ' selected' : ''}>${esc(l)}</option>`)
              .join('')}</select>
            <input class="input" data-k="legende" placeholder="Légende" value="${esc(x.legende || '')}" aria-label="Légende">
            <button type="button" class="linkbtn" data-del>Retirer</button>
          </figure>`,
        )
        .join('')
    : '<p class="hint">Aucune photo pour l’instant. Ajoutez des réalisations : elles seront montrées aux clients au moment de choisir une technique.</p>';
}

export function init() {
  $('#inspAdd').addEventListener('change', async e => {
    const fs = [...e.target.files];
    e.target.value = '';
    if (!state.REF.inspirations) state.REF.inspirations = [];
    for (const f of fs) {
      try {
        state.REF.inspirations.push({
          id: 'i' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5),
          img: await smallImage(f, 900, true),
          tech: $('#inspTech').value,
          legende: '',
        });
      } catch (err) {
        toast('Image illisible : ' + f.name);
      }
    }
    refChanged();
    renderInsp();
  });
  $('#inspTech').innerHTML = Object.entries(INSP_TECH)
    .map(([k, l]) => `<option value="${k}">${esc(l)}</option>`)
    .join('');
  const rows = $('#inspRows');
  rows.addEventListener('change', e => {
    const el = e.target.closest('[data-k]');
    if (!el) return;
    const x = inspirations()[+el.closest('[data-i]').dataset.i];
    x[el.dataset.k] = el.value;
    refChanged();
  });
  rows.addEventListener('click', e => {
    const d = e.target.closest('[data-del]');
    if (!d) return;
    if (!d.dataset.armed) {
      d.dataset.armed = '1';
      d.textContent = 'Retirer ?';
      return;
    }
    state.REF.inspirations.splice(+d.closest('[data-i]').dataset.i, 1);
    refChanged();
    renderInsp();
  });
}
