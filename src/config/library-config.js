import { state } from '../core/state.js';
import { num1, parseNum } from '../commerce/catalogue.js';
import { esc } from '../commerce/documents.js';
import { allDefs, cfgList, defById, info, markDirty, numFR, scheduleRefresh } from './config.js';
import { $, DW, ICO } from '../core/utils.js';
import { L, ZONE_FR, applyDesignDefaults, designDefaults, dn, techById } from '../domain/referentiel.js';
import { sync } from '../editor/dock.js';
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

/* --- catalogue (designs) : override --- */
export function cfgRender() {
  applyDesignDefaults();
  const list = cfgList();
  const tb = $('#cfgRows');
  tb.closest('table').tHead.innerHTML =
    `<tr><th class="th-img"></th><th style="min-width:170px">Nom</th><th style="min-width:130px">Nom EN</th><th style="width:110px">Référence</th><th style="width:90px">Type</th><th style="min-width:120px">Section</th>
    <th style="min-width:150px">Technique</th><th style="min-width:150px">Univers</th><th style="min-width:200px">Zones autorisées</th><th class="num" style="width:76px">Prix</th><th class="num" style="width:60px">Stock</th><th class="num" style="width:72px">Largeur cm</th><th style="width:110px">Composition</th><th style="width:60px">Validé</th><th style="min-width:160px">Description</th><th></th></tr>`;
  const cell = (f, v, cls = '', ph = '') =>
    `<td><input data-f="${f}" class="${cls}" value="${esc(v)}" placeholder="${ph}" aria-label="${f}"></td>`;
  tb.innerHTML = list
    .map(d => {
      const i = d.info || {};
      const g = d.cat === 'garments';
      return `<tr data-id="${d.id}" class="${d.hidden ? 'is-hidden' : ''} ${d._new ? 'is-new' : ''}">
      <td><img class="cfg-thumb" alt="" loading="lazy"></td>
      ${cell('name', d.name)}${cell('nom_en', i.nom_en || '')}${cell('reference', i.reference || '', 'mono')}
      <td>${g ? '<span class="cfg-kind">Vêtement</span>' : `<select data-f="cat" aria-label="Type"><option value="parts"${d.cat === 'parts' ? ' selected' : ''}>Pièce</option><option value="pins"${d.cat === 'pins' ? ' selected' : ''}>Broche</option></select>`}</td>
      <td>${g ? '' : `<input data-f="group" list="cfgGroups" value="${esc(d.group || '')}" aria-label="Section">`}</td>
      <td>${
        g
          ? ''
          : `<select data-f="technique"><option value="">—</option>${Object.entries(techOpts())
              .map(([k, v]) => `<option value="${k}"${i.technique === k ? ' selected' : ''}>${esc(v)}</option>`)
              .join('')}</select>`
      }</td>
      <td>${g ? '' : chipsHTML('univers', uniOpts(), i.univers)}</td>
      <td>${g ? '' : chipsHTML('zones', ZONE_FR, i.zones)}</td>
      ${cell('prix', numFR(i.prix), 'num')}${cell('stock', numFR(i.stock), 'num')}${g ? '<td></td>' : cell('largeur', numFR(i.largeur), 'num')}
      <td>${g ? '' : `<button type="button" class="btn" data-act="compo" style="height:28px;font-size:12px;padding:0 9px">${(i.compo || []).length ? `${i.compo.length} matière${i.compo.length > 1 ? 's' : ''}` : 'Définir'}</button>`}</td>
      <td>${g ? '' : `<input type="checkbox" class="chk" data-f="valide" ${i.valide ? 'checked' : ''} aria-label="Validé">`}</td>
      ${cell('description', i.description || '')}
      <td><div class="cfg-acts">${!d.ai ? '' : '<button type="button" class="icon-btn" data-act="dl" title="Télécharger en PNG" aria-label="Télécharger en PNG">' + ICO('<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M4 20h16"/>') + '</button>'}<button type="button" class="icon-btn" data-act="hide" title="${d.hidden ? 'Afficher dans l’atelier' : 'Masquer dans l’atelier'}" aria-label="Masquer ou afficher">${d.hidden ? ICO('<path d="M3 3l18 18"/><path d="M10.6 5.1A10 10 0 0 1 22 12a17 17 0 0 1-3 3.6M6.6 6.6A17 17 0 0 0 2 12s3.6 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/>') : ICO('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>')}</button><button type="button" class="icon-btn danger" data-act="del" title="Supprimer du catalogue" aria-label="Supprimer">${TRASH}</button></div></td>
    </tr>`;
    })
    .join('');
  [...tb.querySelectorAll('tr')].forEach((tr, k) => {
    tr.querySelector('img').src = list[k].src;
  });
  const n = allDefs().length;
  $('#cfgEmpty').hidden = list.length > 0;
  $('#cfgEmpty').textContent = n
    ? 'Aucun article ne correspond à ce filtre.'
    : 'Ouvrez un répertoire, importez une configuration ou ajoutez des images pour commencer.';
  $('#cfgCount').textContent =
    `${list.length} article${list.length > 1 ? 's' : ''} affiché${list.length > 1 ? 's' : ''} sur ${n}`;
  $('#bulkBtn').textContent = 'Appliquer';
  delete $('#bulkBtn').dataset.armed;
  const gs = [
    ...new Set(
      allDefs()
        .map(d => d.group)
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, 'fr'));
  $('#cfgGroups').innerHTML = gs.map(g => `<option value="${esc(g)}">`).join('');
}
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
  $('#cfgRows').addEventListener(
    'change',
    e => {
      const el = e.target;
      if (el.type === 'checkbox' && el.dataset.f === 'valide') {
        e.stopImmediatePropagation();
        const d = defById(el.closest('tr').dataset.id);
        if (d) {
          setField(d, 'valide', el.checked);
          markDirty();
          scheduleRefresh();
        }
      }
    },
    true,
  );
  $('#cfgRows').addEventListener('click', e => {
    const c = e.target.closest('[data-chip]');
    if (c) {
      const d = defById(c.closest('tr').dataset.id);
      if (!d) return;
      const i = info(d);
      const k = c.dataset.chip;
      const arr = (i[k] = Array.isArray(i[k]) ? i[k] : []);
      const v = c.dataset.v;
      const at = arr.indexOf(v);
      if (at >= 0) arr.splice(at, 1);
      else arr.push(v);
      c.setAttribute('aria-pressed', String(at < 0));
      markDirty();
      scheduleRefresh();
      return;
    }
    const b = e.target.closest('[data-act="compo"]');
    if (b) {
      const d = defById(b.closest('tr').dataset.id);
      if (d) openCompo(d);
    }
  });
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
      toast('Ajoutez d’abord des matières dans l’onglet Matières.');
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
