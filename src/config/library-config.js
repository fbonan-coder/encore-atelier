import { state } from '../core/state.js';
import { num1, parseNum } from '../commerce/catalogue.js';
import { esc } from '../commerce/documents.js';
import { info, markDirty, numFR } from './config.js';
import { $, DW, ICO } from '../core/utils.js';
import { L, designDefaults, dn, techById } from '../domain/referentiel.js';
import { sync } from '../editor/dock.js';
import { cfgRender } from './pieces-admin.js';
import { toast } from '../ui/toast.js';

/* ================= V1 · Configuration ================= */
export const TRASH = ICO(
  '<path d="M4 7h16"/><path d="M10 11v6M14 11v6"/><path d="M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12"/><path d="M9 7V4h6v3"/>',
);
export function chipsHTML(key, opts, vals) {
  return `<div class="opts" style="display:flex;flex-wrap:wrap;gap:3px">${Object.entries(opts)
    .map(
      ([v, l]) =>
        `<button type="button" class="cchip" data-chip="${key}" data-v="${esc(v)}" aria-pressed="${(vals || []).includes(v)}">${esc(l)}</button>`,
    )
    .join('')}</div>`;
}
export const techOpts = () => Object.fromEntries(state.REF.techniques.map(t => [t.id, L(t)]));
export const uniOpts = () => Object.fromEntries(state.REF.univers.map(u => [u.id, L(u)]));

/* the screen itself: pieces-admin.js */
export { cfgRender };
export function setField(d, f, raw) {
  const v = typeof raw === 'string' ? raw.trim() : raw;
  const i = info(d);
  if (f === 'name') {
    if (!v) return false;
    d.name = v;
    i.nom = v;
  } else if (f === 'reference' || f === 'description' || f === 'nom_en') {
    i[f] = v;
  } else if (f === 'group') {
    d.group = v
      .split('/')
      .map(s => s.trim())
      .filter(Boolean)
      .join(' / ');
  } else if (f === 'cat') {
    if (d.cat === v || d.cat === 'garments' || !['pins', 'parts'].includes(v)) return false;
    state.lib[d.cat] = state.lib[d.cat].filter(x => x !== d);
    d.cat = v;
    d.dw = DW[v];
    state.lib[v].push(d);
  } else if (f === 'technique') {
    i.technique = v || null;
  } else if (f === 'valide') {
    i.valide = !!v;
  } else if (['prix', 'stock', 'pose', 'delai', 'largeur'].includes(f)) {
    i[f] = v === '' ? null : parseNum(v);
    if (v !== '' && i[f] == null) return false;
  } else return false;
  return true;
}

/* --- composition editor --- */
state.cpDef = null;
export function matOptions(sel) {
  return state.REF.matieres
    .map(
      m =>
        `<option value="${m.id}"${m.id === sel ? ' selected' : ''}>${esc(m.ref)} · ${esc(L(m))}${m.size ? ' ' + esc(m.size) : ''}${m.status === 'hors' ? ' (hors réf.)' : ''}</option>`,
    )
    .join('');
}
export function openCompo(d) {
  state.cpDef = d;
  designDefaults(d);
  $('#cpName').textContent = dn(d);
  renderCompo();
  $('#compoModal').hidden = false;
}
export function renderCompo() {
  const i = info(state.cpDef);
  $('#cpRows').innerHTML =
    (i.compo || [])
      .map(
        (
          l,
          k,
        ) => `<tr data-k="${k}"><td><select data-cp="mat">${matOptions(l.mat)}</select></td><td><input class="num" data-cp="qty" value="${numFR(l.qty)}"></td>
    <td><select data-cp="scale"><option value="surface"${l.scale !== 'fixe' ? ' selected' : ''}>Proportionnelle</option><option value="fixe"${l.scale === 'fixe' ? ' selected' : ''}>Fixe</option></select></td><td><button type="button" class="icon-btn danger" data-cp="del" aria-label="Retirer">${TRASH}</button></td></tr>`,
      )
      .join('') ||
    '<tr><td colspan="4" style="color:var(--muted);font-size:12.5px;padding:10px">Aucune matière : le prix repose sur le prix catalogue et le temps de la technique.</td></tr>';
  const t = techById(i.technique);
  $('#cpEst').textContent =
    `Technique : ${t ? L(t) : 'non définie'} · largeur de référence : ${i.largeur ? num1(i.largeur) + ' cm' : 'non renseignée'}.`;
}

export function init() {
  $('#cpRows').addEventListener('change', e => {
    const el = e.target.closest('[data-cp]');
    if (!el) return;
    const l = info(state.cpDef).compo[+el.closest('tr').dataset.k];
    if (el.dataset.cp === 'mat') l.mat = el.value;
    if (el.dataset.cp === 'scale') l.scale = el.value;
    if (el.dataset.cp === 'qty') {
      const n = parseNum(el.value);
      if (n == null) {
        toast('Indiquez une quantité.');
        renderCompo();
        return;
      }
      l.qty = n;
    }
    markDirty();
    renderCompo();
  });
  $('#cpRows').addEventListener('click', e => {
    const b = e.target.closest('[data-cp="del"]');
    if (!b) return;
    info(state.cpDef).compo.splice(+b.closest('tr').dataset.k, 1);
    markDirty();
    renderCompo();
  });
  $('#cpAdd').addEventListener('click', () => {
    if (!state.REF.matieres.length) {
      toast('Ajoutez d’abord des matières dans Catalogue → Matières.');
      return;
    }
    const i = info(state.cpDef);
    i.compo = i.compo || [];
    const m = state.REF.matieres[0];
    i.compo.push({
      mat: m.id,
      qty: ['perle', 'sequin'].includes(m.family) ? 50 : 1,
      scale: ['patch', 'bouton', 'broche', 'clou'].includes(m.family) ? 'fixe' : 'surface',
    });
    markDirty();
    renderCompo();
  });
  $('#cpClose').addEventListener('click', () => {
    $('#compoModal').hidden = true;
    cfgRender();
    sync();
  });
}
