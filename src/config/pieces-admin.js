/* ================= Pièces et vêtements : vignettes et fiche =================
   The catalogue as pictures, grouped by kind and section. A click opens the sheet of an article on the right; the
   boxes in the corners select several articles, then one change is applied to all of them. */
import { state } from '../core/state.js';
import { downloadDefs } from '../ai/ai-library.js';
import { money, parseNum } from '../commerce/catalogue.js';
import { closeAllModals, esc } from '../commerce/documents.js';
import { $, norm } from '../core/utils.js';
import { GTYPES, GTYPE_FR } from '../domain/fiche.js';
import { L, ZONE_FR, applyDesignDefaults, dn } from '../domain/referentiel.js';
import { setType } from '../garment/analyze.js';
import { showGarment } from '../library/loader.js';
import { openFiche } from '../project/fiche-ui.js';
import { toast } from '../ui/toast.js';
import { allDefs, cfgList, defById, info, markDirty, numFR, removeDef, scheduleRefresh } from './config.js';
import { openCompo, setField, techOpts, uniOpts } from './library-config.js';
import { choose, english, line, num, picks, sec, text } from './sheets.js';

const S = { id: null, sel: new Set() };
const isMotif = d => d.cat === 'parts' && ['broderie', 'perlage'].includes(d.info?.technique);
const cur = () => (S.id ? defById(S.id) : null);

/* ---------- one word for hidden + validated ---------- */
const stateOf = d => (d.hidden ? 'hidden' : d.cat !== 'garments' && d.info?.valide === false ? 'draft' : 'on');
export function setState(d, v) {
  d.hidden = v === 'hidden';
  if (d.cat !== 'garments' && v !== 'hidden') info(d).valide = v === 'on';
}

/* ---------- filters ---------- */
const MAIN = [
  ['all', 'Tout'],
  ['parts', 'Pièces'],
  ['motifs', 'Motifs'],
  ['pins', 'Broches'],
  ['garments', 'Vêtements'],
];
const MORE = [
  ['noprice', 'Sans prix'],
  ['draft', 'Brouillons'],
  ['nouni', 'Sans univers'],
  ['hidden', 'Masqués'],
  ['new', 'Ajoutés récemment'],
];
function filters() {
  const f = $('#cfgFilter').value;
  const b = ([k, l]) => {
    const n = cfgList(k).length;
    return !n && k !== 'all' && k !== f
      ? ''
      : `<button type="button" data-filter="${k}" aria-pressed="${k === f}"><span>${l}</span><i>${n}</i></button>`;
  };
  const more = MORE.filter(([k]) => k !== 'nouni' || state.REF.univers.length)
    .map(b)
    .join('');
  $('#cfgPills').innerHTML = MAIN.map(b).join('') + (more ? `<em></em>${more}` : '');
}

/* ---------- pictures ---------- */
const tag = d =>
  ({ hidden: '<em class="md-tag off">Masqué</em>', draft: '<em class="md-tag">Brouillon</em>', on: d._new ? '<em class="md-tag">Nouveau</em>' : '' })[stateOf(d)];
const priceText = d =>
  d.info?.prix != null ? esc(money(d.info.prix)) : isMotif(d) ? '<span>Prix selon la taille</span>' : '<span class="warn">Sans prix</span>';
const tileBody = d =>
  `<label class="pc-chk"><input type="checkbox" data-sel ${S.sel.has(d.id) ? 'checked' : ''} aria-label="${esc(d.name)}"></label>
   <button type="button" class="pc-open" data-open><span class="pc-im"><img alt="" loading="lazy"></span><b>${esc(dn(d))}</b><small>${d.cat === 'garments' && d.info?.prix == null ? '' : priceText(d)}</small>${tag(d)}</button>`;
function tileFill(el, d) {
  el.innerHTML = tileBody(d);
  el.className = 'pc-tile' + (d.id === S.id ? ' on' : '') + (S.sel.has(d.id) ? ' sel' : '') + (stateOf(d) === 'on' ? '' : ' dim');
  el.querySelector('img').src = d.src;
}
const tileOf = d => $('#cfgRows').querySelector(`[data-id="${CSS.escape(d.id)}"]`);
const refreshTile = d => tileOf(d) && tileFill(tileOf(d), d);

const kindOf = d => (d.cat === 'garments' ? 'Vêtements' : d.cat === 'pins' ? 'Broches' : isMotif(d) ? 'Motifs' : 'Pièces');
export function cfgRender() {
  applyDesignDefaults();
  const list = cfgList(),
    n = allDefs().length;
  for (const id of [...S.sel]) if (!defById(id)) S.sel.delete(id);
  if (!cur()) S.id = null;
  filters();
  const groups = new Map();
  for (const k of ['Pièces', 'Motifs', 'Broches', 'Vêtements'])
    for (const d of list.filter(x => kindOf(x) === k).sort((a, b) => (a.group || '').localeCompare(b.group || '', 'fr') || 0)) {
      const g = d.cat === 'garments' || !d.group || norm(d.group) === norm(k) ? '' : d.group;
      const key = k + '|' + g;
      if (!groups.has(key)) groups.set(key, { k, g, list: [] });
      groups.get(key).list.push(d);
    }
  $('#cfgRows').innerHTML = [...groups.values()]
    .map(
      x =>
        `<h5><span>${x.k}</span>${x.g ? ` · ${esc(x.g)}` : ''} <button type="button" class="linkbtn" data-all>Tout sélectionner</button></h5><div class="pc-grid">${x.list.map(d => `<div class="pc-tile" data-id="${esc(d.id)}"></div>`).join('')}</div>`,
    )
    .join('');
  list.forEach(d => refreshTile(d));
  $('#cfgEmpty').hidden = list.length > 0;
  $('#cfgEmpty').textContent = n
    ? 'Aucun article ne correspond à cette recherche.'
    : 'Le catalogue est vide. Commencez par « Ajouter des images ».';
  $('#cfgCount').textContent = `${list.length} article${list.length > 1 ? 's' : ''} affiché${list.length > 1 ? 's' : ''} sur ${n}`;
  const gs = [
    ...new Set(
      allDefs()
        .map(d => d.group)
        .filter(Boolean),
    ),
  ].sort((a, b) => a.localeCompare(b, 'fr'));
  $('#cfgGroups').innerHTML = gs.map(g => `<option value="${esc(g)}">`).join('');
  sheet();
  bulk();
}

/* ---------- sheet ---------- */
function sheet() {
  const d = cur(),
    box = $('#cfgSheet');
  $('#catBox').classList.toggle('open', !!d);
  if (!d) return void (box.innerHTML = '');
  const i = info(d),
    g = d.cat === 'garments',
    m = isMotif(d),
    cur0 = money(0).replace(/[\d\s.,\u00a0\u202f]/g, ''),
    nc = (i.compo || []).length;
  box.innerHTML =
    `<div class="pc-head"><img alt=""><div><h3>${esc(d.name)}</h3><button type="button" class="linkbtn" data-close-sheet>Fermer la fiche</button></div></div>` +
    sec(
      'Visibilité',
      choose(
        'state',
        'Qui peut l’utiliser ?',
        g
          ? { on: 'Tout le monde', hidden: 'Personne : masqué' }
          : { on: 'Tout le monde', draft: 'L’atelier seulement : brouillon', hidden: 'Personne : masqué' },
        stateOf(d),
      ),
    ) +
    sec(
      'Description',
      text('name', 'Nom', d.name) +
        (g
          ? choose('type', 'Type de vêtement', { '': 'À préciser', ...Object.fromEntries(GTYPES.map(t => [t, GTYPE_FR[t]])) }, i.type || d.fiche?.type || '')
          : `<div class="md-two"><label class="md-f"><span>Section</span><input class="input" data-k="group" list="cfgGroups" value="${esc(d.group || '')}"></label>${choose('cat', 'Sorte', { parts: 'Pièce', pins: 'Broche' }, d.cat)}</div>`) +
        text('reference', 'Référence', i.reference) +
        text('description', 'Description', i.description) +
        english(i.nom_en).replace('data-k="en"', 'data-k="nom_en"'),
    ) +
    sec(
      'Prix et stock',
      line('Prix', '', num('prix', i.prix, '—'), g ? `${cur0}, ajouté à la personnalisation` : `${cur0}, pose en plus`) +
        line('Stock', '', num('stock', i.stock, 'illimité'), 'laissez vide si vous ne le suivez pas'),
      m ? 'Pour un motif, laissez le prix vide : il est calculé selon la taille, le fil ou les perles.' : '',
    ) +
    (g
      ? sec(
          'Matière et caractéristiques',
          `<p style="margin:10px 0 0"><button type="button" class="btn" data-fiche>${(d.details?.compo || []).some(c => c.m) ? 'Voir la fiche du vêtement' : 'Compléter la fiche du vêtement'}</button></p>`,
          'La matière permet de calculer un prix plus juste et de vérifier ce qui est réalisable.',
        )
      : sec(
          'Fabrication',
          choose('technique', 'Technique', { '': 'Aucune', ...techOpts() }, i.technique || '') +
            line('Largeur habituelle', '', num('largeur', i.largeur, '—'), 'cm') +
            line(
              'Matières utilisées',
              '',
              `<button type="button" class="btn" data-compo>${nc ? `${nc} matière${nc > 1 ? 's' : ''}` : 'Définir'}</button>`,
              '',
            ).replace('<label', '<div').replace('</label>', '</div>'),
        ) +
        (state.REF.univers.length ? sec('Univers', picks('univers', uniOpts(), i.univers), 'Les styles dans lesquels le client la trouvera.') : '') +
        sec('Où peut-on la poser ?', picks('zones', ZONE_FR, i.zones), 'Sans case cochée, elle se pose partout.')) +
    `<div class="md-foot"><span>${d.ai ? '<button type="button" class="linkbtn" data-dl>Télécharger l’image</button>' : ''}</span><button type="button" class="linkbtn danger" data-remove>Supprimer</button></div>`;
  box.querySelector('.pc-head img').src = d.src;
}
function open(id) {
  const old = cur();
  S.id = id;
  if (old) refreshTile(old);
  if (cur()) refreshTile(cur());
  sheet();
  $('#cfgSheet').scrollTop = 0;
}
export const openArticle = d => {
  S.id = d.id;
};
function changed(d) {
  markDirty();
  scheduleRefresh();
  refreshTile(d);
  filters();
}

/* ---------- several at once ---------- */
const FIELDS = {
  prix: 'Prix',
  pct: 'Prix +/− %',
  stock: 'Stock',
  largeur: 'Largeur (cm)',
  group: 'Section',
  uniAdd: 'Ajouter l’univers',
  uniDel: 'Retirer l’univers',
  on: 'Rendre visible à tous',
  draft: 'Mettre en brouillon',
  hidden: 'Masquer',
};
const NOVALUE = ['on', 'draft', 'hidden'];
function bulk() {
  const n = S.sel.size;
  $('#bulkBar').hidden = !n;
  $('#bulkN').textContent = `${n} article${n > 1 ? 's' : ''} sélectionné${n > 1 ? 's' : ''}`;
  const f = $('#bulkField').value,
    uni = ['uniAdd', 'uniDel'].includes(f);
  $('#bulkUni').hidden = !uni;
  $('#bulkVal').hidden = uni || NOVALUE.includes(f);
  $('#bulkVal').placeholder = f === 'group' ? 'Nom de la section' : f === 'pct' ? '10 ou -10' : 'Valeur';
}
function select(d, on) {
  if (on) S.sel.add(d.id);
  else S.sel.delete(d.id);
}
function applyBulk() {
  const list = [...S.sel].map(defById).filter(Boolean),
    f = $('#bulkField').value,
    v = $('#bulkVal').value.trim(),
    uni = $('#bulkUni').value;
  if (['uniAdd', 'uniDel'].includes(f) && !state.REF.univers.some(u => u.id === uni))
    return toast('Créez d’abord un univers dans Prix et règles → Univers et exclusions.');
  if (['prix', 'stock', 'largeur', 'pct'].includes(f) && ((v !== '' && parseNum(v) == null) || (f === 'pct' && v === '')))
    return toast('Indiquez un nombre, par exemple 12,50.');
  let n = 0;
  for (const d of list) {
    const i = info(d),
      g = d.cat === 'garments';
    if (NOVALUE.includes(f)) {
      if (g && f === 'draft') continue;
      setState(d, f);
    } else if (f === 'pct') {
      if (i.prix == null) continue;
      i.prix = Math.max(0, Math.round(i.prix * (1 + parseNum(v) / 100) * 100) / 100);
    } else if (f === 'uniAdd' || f === 'uniDel') {
      if (g) continue;
      const a = Array.isArray(i.univers) ? i.univers : [],
        has = a.includes(uni);
      if (has === (f === 'uniAdd')) continue;
      i.univers = has ? a.filter(x => x !== uni) : [...a, uni];
    } else if (g && ['group', 'largeur'].includes(f)) continue;
    else if (!setField(d, f, v)) continue;
    n++;
  }
  if (n) {
    markDirty();
    scheduleRefresh();
  }
  cfgRender();
  toast(n ? `${n} article${n > 1 ? 's' : ''} modifié${n > 1 ? 's' : ''}.` : 'Rien à modifier dans cette sélection.');
}

export function initPieces() {
  $('#bulkField').innerHTML = Object.entries(FIELDS)
    .map(([k, l]) => `<option value="${k}">${l}</option>`)
    .join('');
  $('#cfgPills').addEventListener('click', e => {
    const b = e.target.closest('[data-filter]');
    if (!b) return;
    $('#cfgFilter').value = b.dataset.filter;
    cfgRender();
    $('#cfgRows').parentElement.scrollTop = 0;
  });
  $('#cfgQ').addEventListener('input', cfgRender);
  $('#cfgRows').addEventListener('click', e => {
    const t = e.target.closest('.pc-tile');
    if (t && e.target.closest('[data-open]')) return open(t.dataset.id);
    const a = e.target.closest('[data-all]');
    if (!a) return;
    const tiles = [...a.closest('h5').nextElementSibling.children].map(x => defById(x.dataset.id)),
      on = !tiles.every(d => S.sel.has(d.id));
    tiles.forEach(d => {
      select(d, on);
      refreshTile(d);
    });
    bulk();
  });
  $('#cfgRows').addEventListener('change', e => {
    if (!('sel' in e.target.dataset)) return;
    const d = defById(e.target.closest('.pc-tile').dataset.id);
    select(d, e.target.checked);
    e.target.closest('.pc-tile').classList.toggle('sel', e.target.checked);
    bulk();
  });
  const box = $('#cfgSheet');
  box.addEventListener('change', e => {
    const f = e.target.closest('[data-k]'),
      d = cur();
    if (!f || !d) return;
    const k = f.dataset.k;
    if (k === 'state') setState(d, f.value);
    else if (k === 'type') setType(d, f.value);
    else if ('num' in f.dataset && f.value.trim() !== '' && !(parseNum(f.value) >= 0)) {
      toast('Indiquez un nombre.');
      f.value = numFR(info(d)[k]);
      return;
    } else if (!setField(d, k, f.value)) {
      if (k !== 'cat') toast('Le nom ne peut pas être vide.');
      f.value = k === 'name' ? d.name : f.value;
      return;
    }
    if ('num' in f.dataset) f.value = numFR(info(d)[k]);
    if (k === 'name') box.querySelector('h3').textContent = d.name;
    /* another section or kind: the picture changes place */
    if (['group', 'cat', 'technique'].includes(k)) {
      markDirty();
      scheduleRefresh();
      const top = box.scrollTop;
      if (f.tagName === 'SELECT') {
        cfgRender();
        box.scrollTop = top;
      } else setTimeout(gridOnly, 0);
      return;
    }
    changed(d);
  });
  box.addEventListener('click', e => {
    const d = cur();
    if (!d) return;
    if (e.target.closest('[data-close-sheet]')) return open(null);
    if (e.target.closest('[data-compo]')) return openCompo(d);
    if (e.target.closest('[data-dl]')) return downloadDefs([d]);
    if (e.target.closest('[data-fiche]')) {
      closeAllModals();
      showGarment(d);
      return openFiche();
    }
    const p = e.target.closest('[data-pick]');
    if (p) {
      const i = info(d),
        k = p.dataset.pick,
        a = (i[k] = Array.isArray(i[k]) ? i[k] : []),
        at = a.indexOf(p.dataset.v);
      if (at >= 0) a.splice(at, 1);
      else a.push(p.dataset.v);
      p.setAttribute('aria-pressed', String(at < 0));
      return changed(d);
    }
    const r = e.target.closest('[data-remove]');
    if (!r) return;
    if (!r.dataset.armed) {
      r.dataset.armed = '1';
      r.textContent = 'Confirmer la suppression';
      setTimeout(() => {
        if (r.isConnected) {
          delete r.dataset.armed;
          r.textContent = 'Supprimer';
        }
      }, 3500);
      return;
    }
    removeDef(d);
    S.id = null;
    markDirty();
    cfgRender();
    scheduleRefresh();
    toast(`« ${d.name} » supprimé du catalogue.`);
  });
  $('#bulkField').addEventListener('change', bulk);
  $('#bulkBtn').addEventListener('click', applyBulk);
  $('#bulkVal').addEventListener('keydown', e => e.key === 'Enter' && applyBulk());
  $('#bulkNone').addEventListener('click', () => {
    S.sel.clear();
    cfgRender();
  });
  /* « Ajouter des images »: a small panel asks what they are */
  $('#cfgAddOpen').addEventListener('click', () => {
    const p = $('#cfgAddPanel');
    p.hidden = !p.hidden;
    $('#cfgAddOpen').setAttribute('aria-expanded', String(!p.hidden));
  });
  const kind = () => ($('#cfgAddSec').hidden = $('#cfgAddCat').value === 'garments');
  $('#cfgAddCat').addEventListener('change', kind);
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('.pc-add')) $('#cfgAddPanel').hidden = true;
  });
}
/* the pictures again, without touching the sheet being typed in */
function gridOnly() {
  const box = $('#cfgSheet'),
    keep = [...box.childNodes],
    top = box.scrollTop,
    act = document.activeElement;
  cfgRender();
  box.replaceChildren(...keep);
  box.scrollTop = top;
  if (box.contains(act)) act.focus();
}
