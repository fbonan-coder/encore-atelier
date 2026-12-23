import { state } from '../core/state.js';
import { $ } from '../core/utils.js';
import { esc } from '../commerce/documents.js';
import { refChanged, smallImage } from '../config/tables.js';
import { markDirty } from '../config/config.js';
import { cfgRender } from '../config/library-config.js';
import { refreshLibraryUI } from '../config/tables.js';
import { api, key, model, needKey } from '../ai/settings.js';
import { knockout } from '../editor/white-bg.js';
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
            <div class="insp-acts"><button type="button" class="btn" data-decl title="Créer avec l’IA deux pièces du catalogue dans l’esprit de cette photo">Décliner en pièces</button><button type="button" class="linkbtn" data-del>Retirer</button></div>
            <p class="insp-st" aria-live="polite"></p>
          </figure>`,
        )
        .join('')
    : '<p class="hint">Aucune photo pour l’instant. Ajoutez des réalisations : elles seront montrées aux clients au moment de choisir une technique.</p>';
}

/* ---------- Décliner une inspiration en pièces du catalogue (GPT Image, à partir de la photo) ----------
   Two new catalogue pieces in the spirit of the photo, in the technique of the inspiration. They are added
   « non validées », section « Déclinaisons »: the atelier reviews, names and prices them before clients see them. */
const DECL = {
  text: { cat: 'parts', technique: 'broderie', what: 'a flat embroidery motif: one solid black silhouette, no inner detail lines, like a stencil' },
  motif: { cat: 'parts', technique: 'broderie', what: 'a flat embroidery motif: one solid black silhouette, no inner detail lines, like a stencil' },
  perle: { cat: 'parts', technique: 'perlage', what: 'a simple bold silhouette to be covered with beads: one solid black shape, no thin parts, like a stencil' },
  rep: { cat: 'parts', technique: 'sashiko', what: 'a visible mending patch in sashiko or boro style, realistic fabric and running stitches' },
  parts: { cat: 'parts', technique: 'patch', what: 'an embroidered patch with a clean border, realistic product shot' },
  pins: { cat: 'pins', technique: 'broche', what: 'an enamel pin or jewellery brooch, realistic product shot' },
};
async function decline(x, card) {
  if (needKey()) return;
  const d = DECL[x.tech] || DECL.parts,
    st = card.querySelector('.insp-st'),
    btn = card.querySelector('[data-decl]');
  btn.disabled = true;
  st.className = 'insp-st';
  st.textContent = 'Création de deux pièces, 30 à 90 secondes…';
  try {
    const blob = await (await fetch(x.img)).blob();
    const fd = new FormData();
    fd.append('model', model());
    fd.append('image', blob, 'inspiration.png');
    fd.append(
      'prompt',
      `Design ${d.what}, inspired by the attached photo of a finished garment customisation${x.legende ? ` (“${x.legende}”)` : ''}: keep its spirit, motif and style, but make a new, original design. One single isolated object, centered, filling most of the frame, on a pure white background, no shadow, no garment, no text, no logo.`,
    );
    fd.append('size', '1024x1024');
    fd.append('quality', 'medium');
    fd.append('n', '2');
    const res = await api('images/edits', { method: 'POST', headers: { Authorization: 'Bearer ' + key() }, body: fd, all: true });
    const urls = Array.isArray(res) ? res : [res];
    const base = x.legende || 'Inspiration';
    let k = 0;
    for (const u of urls) {
      const cut = await knockout(u);
      state.lib[d.cat].push({
        id: d.cat + '-' + ++state.uid,
        name: `${base} — déclinaison ${++k}`,
        src: cut,
        dw: d.cat === 'pins' ? 0.08 : 0.14,
        cat: d.cat,
        group: 'Déclinaisons',
        path: '',
        info: { technique: d.technique, valide: false, zones: [], univers: [] },
        _new: true,
      });
    }
    markDirty();
    refreshLibraryUI();
    st.textContent =
      k > 1
        ? `${k} pièces ajoutées au catalogue, section « Déclinaisons », non validées : vérifiez-les dans l’onglet Catalogue.`
        : `${k} pièce ajoutée au catalogue, section « Déclinaisons », non validée : vérifiez-la dans l’onglet Catalogue.`;
    if (!$('#tab-cat').hidden) cfgRender();
  } catch (e) {
    st.className = 'insp-st err';
    st.textContent = e.message;
  } finally {
    btn.disabled = false;
  }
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
    const dc = e.target.closest('[data-decl]');
    if (dc) {
      const card = dc.closest('[data-i]');
      return decline(inspirations()[+card.dataset.i], card);
    }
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
