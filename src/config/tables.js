import { state } from '../core/state.js';
import { toggleSettings } from '../ai/settings.js';
import { parseCSV, parseNum } from '../commerce/catalogue.js';
import { esc, openModal } from '../commerce/documents.js';
import { markDirty, numFR, scheduleRefresh, shopFormFill } from './config.js';
import { TRASH, cfgRender, chipsHTML, techOpts } from './library-config.js';
import { $, norm } from '../core/utils.js';
import {
  COLOR_FR,
  DAMAGE_FR,
  FAMILIES,
  L,
  STATUS_FR,
  SUPPORT_FR,
  ZONE_FR,
  applyDesignDefaults,
  newKey,
  saveRef,
  techById,
} from '../domain/referentiel.js';
import { EXEC_FR, FACE_FR, KIND_FR } from '../domain/emplacements.js';
import { renderInsp } from '../guide/inspirations.js';
import { renderStrip } from '../dressing/dressing.js';
import { sync } from '../editor/dock.js';
import { select } from '../editor/pieces.js';
import { refreshCounts } from '../library/loader.js';
import { applyFilter, renderPanel } from '../library/palettes.js';
import { toast } from '../ui/toast.js';
import { fillIA } from '../ai/settings.js';
import { initRubrics, onConfigOpen, renderHome } from './home.js';

/* an image kept in the referential: reduced (longest side max px), PNG if it has transparency */
export function smallImage(file, max = 240, jpeg = false) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(file);
    const im = new Image();
    im.onload = () => {
      const k = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(im.naturalWidth * k));
      c.height = Math.max(1, Math.round(im.naturalHeight * k));
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      res(jpeg || /jpe?g/i.test(file.type) ? c.toDataURL('image/jpeg', 0.82) : c.toDataURL('image/png'));
    };
    im.onerror = () => {
      URL.revokeObjectURL(url);
      rej(new Error('Image illisible'));
    };
    im.src = url;
  });
}
/* --- generic editable tables --- */
export function editTable({ tbody, thead, rows, cols, onChange, onDelete }) {
  thead.innerHTML =
    '<tr>' +
    cols
      .map(c => `<th class="${c.type === 'num' ? 'num' : ''}" style="${c.w ? 'width:' + c.w : ''}">${esc(c.h)}</th>`)
      .join('') +
    '<th style="width:44px"></th></tr>';
  tbody.innerHTML = rows
    .map(
      (r, ri) =>
        '<tr data-i="' +
        ri +
        '">' +
        cols
          .map(c => {
            const v = typeof c.get === 'function' ? c.get(r) : r[c.k];
            if (c.type === 'select')
              return `<td><select data-k="${c.k}">${Object.entries(typeof c.opts === 'function' ? c.opts() : c.opts)
                .map(([o, l]) => `<option value="${esc(o)}"${String(v) === o ? ' selected' : ''}>${esc(l)}</option>`)
                .join('')}</select></td>`;
            if (c.type === 'chips')
              return `<td>${chipsHTML(c.k, typeof c.opts === 'function' ? c.opts() : c.opts, v || [])}</td>`;
            if (c.type === 'color')
              return `<td><input type="color" data-k="${c.k}" value="${esc(v || '#000000')}" style="width:40px;padding:0;border:0;background:none"></td>`;
            if (c.type === 'check')
              return `<td><input type="checkbox" class="chk" data-k="${c.k}" ${v ? 'checked' : ''}></td>`;
            if (c.type === 'img')
              return `<td><label class="tbl-img" title="Choisir une image">${v ? `<img alt="" src="${esc(v)}">` : '<span>+</span>'}<input type="file" accept="image/*" data-k="${c.k}" hidden></label></td>`;
            if (c.type === 'ro') return `<td style="font-size:12px;color:var(--muted)">${esc(v ?? '')}</td>`;
            return `<td><input data-k="${c.k}" class="${c.type === 'num' ? 'num' : ''} ${c.mono ? 'mono' : ''}" value="${esc(c.type === 'num' ? numFR(v) : (v ?? ''))}" placeholder="${esc(c.ph || '')}"></td>`;
          })
          .join('') +
        `<td><button type="button" class="icon-btn danger" data-del aria-label="Supprimer">${TRASH}</button></td></tr>`,
    )
    .join('');
  tbody.onchange = e => {
    const el = e.target.closest('[data-k]');
    if (!el) return;
    const r = rows[+el.closest('tr').dataset.i];
    const c = cols.find(x => x.k === el.dataset.k);
    if (c.type === 'img') {
      const f = el.files[0];
      el.value = '';
      if (f)
        smallImage(f, c.max || 240).then(url => {
          r[c.k] = url;
          el.closest('label').innerHTML = `<img alt="" src="${esc(url)}"><input type="file" accept="image/*" data-k="${c.k}" hidden>`;
          onChange();
        });
      return;
    }
    let v = el.type === 'checkbox' ? el.checked : el.value;
    if (c.type === 'num') {
      v = el.value.trim() === '' ? null : parseNum(el.value);
      if (el.value.trim() !== '' && v == null) {
        toast('Indiquez un nombre.');
        el.value = numFR(r[c.k]);
        return;
      }
      el.value = numFR(v);
    }
    if (c.set) c.set(r, v);
    else r[c.k] = v;
    onChange();
  };
  tbody.onclick = e => {
    const ch = e.target.closest('[data-chip]');
    if (ch) {
      const r = rows[+ch.closest('tr').dataset.i];
      const arr = (r[ch.dataset.chip] = Array.isArray(r[ch.dataset.chip]) ? r[ch.dataset.chip] : []);
      const at = arr.indexOf(ch.dataset.v);
      if (at >= 0) arr.splice(at, 1);
      else arr.push(ch.dataset.v);
      ch.setAttribute('aria-pressed', String(at < 0));
      onChange();
      return;
    }
    const d = e.target.closest('[data-del]');
    if (!d) return;
    if (!d.dataset.armed) {
      d.dataset.armed = '1';
      d.classList.add('confirm');
      d.textContent = 'Supprimer ?';
      setTimeout(() => {
        if (d.isConnected && d.dataset.armed) {
          delete d.dataset.armed;
          d.classList.remove('confirm');
          d.innerHTML = TRASH;
        }
      }, 3000);
      return;
    }
    onDelete(+d.closest('tr').dataset.i);
  };
}
export function refChanged() {
  saveRef();
  markDirty();
  scheduleRefresh();
}
export function renderMat() {
  editTable({
    tbody: $('#matRows'),
    thead: $('#matHead'),
    rows: state.REF.matieres,
    onChange: refChanged,
    onDelete: i => {
      state.REF.matieres.splice(i, 1);
      refChanged();
      renderMat();
    },
    cols: [
      { h: 'Image', k: 'img', type: 'img', w: '64px' },
      { h: 'Référence', k: 'ref', mono: true, w: '110px' },
      { h: 'Nom', k: 'fr' },
      { h: 'Nom EN', k: 'en' },
      {
        h: 'Famille',
        k: 'family',
        type: 'select',
        opts: Object.fromEntries(Object.keys(FAMILIES).map(f => [f, f])),
        w: '100px',
      },
      { h: 'Taille', k: 'size', w: '80px', ph: '3 mm' },
      { h: 'Variantes de taille', k: 'groupe', w: '130px', ph: 'même code = tailles au choix' },
      { h: 'Largeur (mm)', k: 'lmm', type: 'num', w: '80px' },
      { h: 'Hauteur (mm)', k: 'hmm', type: 'num', w: '80px' },
      { h: 'Épaisseur (mm)', k: 'emm', type: 'num', w: '80px' },
      { h: 'Couleur', k: 'color', type: 'color', w: '60px' },
      { h: 'Coût unitaire', k: 'cost', type: 'num', w: '90px' },
      { h: 'Temps / unité (min)', k: 'timeMin', type: 'num', w: '100px' },
      { h: 'Statut', k: 'status', type: 'select', opts: STATUS_FR, w: '150px' },
      { h: 'Délai fourn. (j)', k: 'delayDays', type: 'num', w: '90px' },
      { h: 'Quantité finie', k: 'qty', type: 'num', w: '90px', ph: 'illimitée' },
    ],
  });
}
export function renderTech() {
  editTable({
    tbody: $('#techRows'),
    thead: $('#techHead'),
    rows: state.REF.techniques,
    onChange: refChanged,
    onDelete: i => {
      state.REF.techniques.splice(i, 1);
      refChanged();
      renderTech();
    },
    cols: [
      { h: 'Code', k: 'id', mono: true, w: '90px' },
      { h: 'Nom', k: 'fr' },
      { h: 'Nom EN', k: 'en' },
      { h: 'Temps fixe (min)', k: 'fixedMin', type: 'num', w: '90px' },
      { h: 'Min / cm de contour', k: 'perCm', type: 'num', w: '90px' },
      { h: 'Min / cm²', k: 'perCm2', type: 'num', w: '80px' },
      { h: 'Taille min (cm)', k: 'tmin', type: 'num', w: '80px', ph: '—' },
      { h: 'Taille max (cm)', k: 'tmax', type: 'num', w: '80px', ph: '—' },
      { h: 'Supports compatibles', k: 'supports', type: 'chips', opts: SUPPORT_FR },
      { h: 'Répare', k: 'repairs', type: 'chips', opts: DAMAGE_FR },
      {
        h: 'Questions à la cliente',
        k: 'requires',
        type: 'chips',
        opts: { matiere: 'Matière', epaisseur: 'Épaisseur', entretien: 'Entretien', doublure: 'Doublure' },
      },
      {
        h: 'Photos demandées',
        k: 'photos',
        type: 'chips',
        opts: { etiquette: 'Étiquette', zone: 'Zone', epaisseur: 'Épaisseur', envers: 'Envers' },
      },
    ],
  });
}
export function renderUni() {
  editTable({
    tbody: $('#uniRows'),
    thead: $('#uniHead'),
    rows: state.REF.univers,
    onChange: () => {
      refChanged();
      fillBulkUni();
    },
    onDelete: i => {
      const [u] = state.REF.univers.splice(i, 1);
      // the pieces lose this universe too (saved with the catalogue)
      for (const d of [...state.lib.parts, ...state.lib.pins])
        if (d.info?.univers?.includes(u.id)) d.info.univers = d.info.univers.filter(x => x !== u.id);
      refChanged();
      renderUni();
      fillBulkUni();
    },
    cols: [
      { h: 'Univers', k: 'fr' },
      { h: 'Nom EN', k: 'en' },
      { h: 'Codes du style', k: 'codes', ph: 'Matières, couleurs, placements typiques' },
      {
        h: 'Designs',
        k: 'n',
        type: 'ro',
        get: u => [...state.lib.parts, ...state.lib.pins].filter(d => (d.info?.univers || []).includes(u.id)).length,
        w: '70px',
      },
    ],
  });
  const colorOpts = COLOR_FR;
  editTable({
    tbody: $('#ruleRows'),
    thead: $('#ruleHead'),
    rows: state.REF.rules,
    onChange: refChanged,
    onDelete: i => {
      state.REF.rules.splice(i, 1);
      refChanged();
      renderUni();
    },
    cols: [
      {
        h: 'Type de règle',
        k: 'type',
        type: 'select',
        opts: { couleurs: 'Couleurs jamais ensemble', pair: 'Designs jamais ensemble (réf. ou nom)' },
        w: '230px',
      },
      { h: 'Élément A', k: 'a', ph: 'rouge · ou une référence' },
      { h: 'Élément B', k: 'b', ph: 'rose · ou une référence' },
      { h: 'Message affiché', k: 'msg', ph: 'facultatif' },
    ],
  });
  $('#mixUni').checked = !!state.REF.settings.mixUnivers;
  $('#maxEl').value = numFR(state.REF.settings.maxElements);
}
export function renderEmp() {
  const pct = k => ({
    h: k === 'fx' ? 'Position ←→ (%)' : 'Position ↑↓ (%)',
    k,
    type: 'num',
    w: '90px',
    get: r => Math.round((r[k] ?? 0.5) * 1000) / 10,
    set: (r, v) => (r[k] = Math.max(0, Math.min(100, v ?? 50)) / 100),
  });
  editTable({
    tbody: $('#empRows'),
    thead: $('#empHead'),
    rows: state.REF.emplacements,
    onChange: refChanged,
    onDelete: i => {
      state.REF.emplacements.splice(i, 1);
      refChanged();
      renderEmp();
    },
    cols: [
      { h: 'Emplacement', k: 'fr' },
      { h: 'Nom EN', k: 'en' },
      { h: 'Vêtements', k: 'kind', type: 'select', opts: KIND_FR, w: '170px' },
      { h: 'Face', k: 'face', type: 'select', opts: FACE_FR, w: '90px' },
      pct('fx'),
      pct('fy'),
      { h: 'Surface', k: 'zone', type: 'select', opts: ZONE_FR, w: '140px' },
      { h: 'Broderie', k: 'broderie', type: 'select', opts: EXEC_FR, w: '130px' },
      { h: 'Largeur max (cm)', k: 'maxw', type: 'num', w: '90px', ph: '—' },
    ],
  });
}
export function renderBrd() {
  editTable({
    tbody: $('#filRows'),
    thead: $('#filHead'),
    rows: state.REF.fils,
    onChange: refChanged,
    onDelete: i => {
      state.REF.fils.splice(i, 1);
      refChanged();
      renderBrd();
    },
    cols: [
      { h: 'Référence', k: 'id', mono: true, w: '100px' },
      { h: 'Couleur', k: 'fr' },
      { h: 'Nom EN', k: 'en' },
      { h: 'Teinte', k: 'hex', type: 'color', w: '60px' },
      { h: 'Métallisé', k: 'metal', type: 'check', w: '80px' },
      {
        h: 'Proposé pour',
        k: 'tech',
        type: 'chips',
        opts: () => Object.fromEntries(['broderie', 'sashiko', 'perlage'].map(t => [t, L(techById(t)) || t])),
      },
    ],
  });
  $('#coefMain').value = numFR(state.REF.settings.coefMain);
  $('#delaiMain').value = numFR(state.REF.settings.delaiMain);
  fillMots();
}
function fillMots() {
  $('#motsInterdits').value = state.REF.settings.motsInterdits || '';
}
export function renderArt() {
  editTable({
    tbody: $('#artRows'),
    thead: $('#artHead'),
    rows: state.REF.artisans,
    onChange: refChanged,
    onDelete: i => {
      state.REF.artisans.splice(i, 1);
      refChanged();
      renderArt();
    },
    cols: [
      { h: 'Nom', k: 'nom' },
      { h: 'Ville', k: 'ville', w: '130px' },
      { h: 'Techniques maîtrisées', k: 'techniques', type: 'chips', opts: techOpts },
      { h: 'Capacité (projets / sem.)', k: 'capacite', type: 'num', w: '120px' },
    ],
  });
}

/* --- tarifs (in shop form) --- */
export function tarifsFill() {
  document.querySelectorAll('#shopForm [data-r]').forEach(el => {
    el.value = numFR(state.REF.settings[el.dataset.r]);
  });
  document.querySelectorAll('#shopForm [data-rc]').forEach(el => {
    const [a, b] = el.dataset.rc.split('.');
    el.value = numFR(state.REF.settings[a][b]);
  });
}

/* --- tabs (override) --- */
export const CFG_TABS = ['home', 'cat', 'mat', 'tech', 'uni', 'emp', 'brd', 'insp', 'art', 'ia', 'shop', 'mots', 'save'];
export function openConfig() {
  toggleSettings(false);
  select(null);
  cfgRender();
  fillBulkUni();
  shopFormFill();
  tarifsFill();
  openModal('#configModal');
  onConfigOpen();
  setTimeout(() => !$('#tab-cat').hidden && $('#cfgQ').focus(), 0);
}

/* --- library UI overrides --- */
export function refreshLibraryUI() {
  applyDesignDefaults();
  fillUniFilter();
  renderPanel('pins');
  renderPanel('parts');
  refreshCounts();
  renderStrip();
  sync();
}
/* universe picker of the bulk edit (shown when the field is « Univers ») */
export function fillBulkUni() {
  const s = $('#bulkUni');
  if (!s) return;
  const v = s.value;
  s.innerHTML = state.REF.univers.length
    ? state.REF.univers.map(u => `<option value="${u.id}">${esc(L(u))}</option>`).join('')
    : '<option value="">Aucun univers : créez-en dans l’onglet Univers et règles</option>';
  if (state.REF.univers.some(u => u.id === v)) s.value = v;
}
export function fillUniFilter() {
  const s = $('#uniFilter');
  if (!s) return;
  const v = s.value;
  s.innerHTML =
    `<option value="">Tous les univers</option>` +
    state.REF.univers.map(u => `<option value="${u.id}">${esc(L(u))}</option>`).join('');
  s.value = state.REF.univers.some(u => u.id === v) ? v : '';
  s.hidden = !state.REF.univers.length;
}

export function init() {
  $('#matAdd').addEventListener('click', () => {
    state.REF.matieres.unshift({
      id: newKey('m'),
      ref: '',
      fr: 'Nouvelle matière',
      en: '',
      family: 'perle',
      size: '',
      groupe: '',
      color: '#000000',
      cost: 0,
      timeMin: 0,
      status: 'stock',
      delayDays: 0,
      qty: null,
    });
    refChanged();
    renderMat();
    $('#matRows input')?.focus();
  });
  $('#techAdd').addEventListener('click', () => {
    state.REF.techniques.push({
      id: newKey('t'),
      fr: 'Nouvelle technique',
      en: '',
      fixedMin: 10,
      perCm: 0,
      perCm2: 0,
      supports: ['tissu', 'epais'],
      repairs: [],
      photos: ['etiquette', 'zone'],
      requires: ['matiere'],
    });
    refChanged();
    renderTech();
  });
  $('#uniAdd').addEventListener('click', () => {
    state.REF.univers.push({ id: newKey('u'), fr: 'Nouvel univers', en: '', codes: '' });
    refChanged();
    renderUni();
    fillBulkUni();
    const inp = $('#uniRows tr:last-child input[data-k="fr"]');
    inp?.focus();
    inp?.select();
  });
  $('#ruleAdd').addEventListener('click', () => {
    state.REF.rules.push({ type: 'couleurs', a: 'rouge', b: 'rose', msg: '' });
    refChanged();
    renderUni();
  });
  $('#empAdd').addEventListener('click', () => {
    state.REF.emplacements.push({
      id: newKey('e'),
      fr: 'Nouvel emplacement',
      en: '',
      kind: 'haut',
      face: 'devant',
      fx: 0.5,
      fy: 0.5,
      zone: 'plat',
      broderie: 'machine',
    });
    refChanged();
    renderEmp();
    const inp = $('#empRows tr:last-child input[data-k="fr"]');
    inp?.focus();
    inp?.select();
  });
  $('#filAdd').addEventListener('click', () => {
    state.REF.fils.push({ id: 'DMC', fr: 'Nouveau fil', en: '', hex: '#777777', metal: false, tech: ['broderie'] });
    refChanged();
    renderBrd();
  });
  const numSetting = (id, min) =>
    $('#' + id).addEventListener('change', e => {
      const n = parseNum(e.target.value);
      if (n == null || n < min) {
        toast('Indiquez un nombre.');
        e.target.value = numFR(state.REF.settings[id]);
        return;
      }
      state.REF.settings[id] = n;
      e.target.value = numFR(n);
      refChanged();
    });
  numSetting('coefMain', 1);
  numSetting('delaiMain', 0);
  $('#motsInterdits').addEventListener('change', e => {
    state.REF.settings.motsInterdits = e.target.value;
    refChanged();
  });
  $('#artAdd').addEventListener('click', () => {
    state.REF.artisans.push({ id: newKey('a'), nom: 'Nouvel artisan', ville: '', techniques: [], capacite: 3 });
    refChanged();
    renderArt();
  });
  $('#mixUni').addEventListener('change', e => {
    state.REF.settings.mixUnivers = e.target.checked;
    refChanged();
  });
  $('#maxEl').addEventListener('change', e => {
    const n = parseNum(e.target.value);
    state.REF.settings.maxElements = e.target.value.trim() === '' ? null : n;
    e.target.value = numFR(state.REF.settings.maxElements);
    refChanged();
  });
  $('#matImport').addEventListener('click', () => $('#matFile').click());
  $('#matFile').addEventListener('change', async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    const rows = parseCSV(await f.text());
    if (rows.length < 2) {
      toast('Fichier vide.');
      return;
    }
    const h = rows[0].map(x => norm(x).replace(/[^a-z0-9]+/g, '_'));
    const col = (...ks) => h.findIndex(x => ks.includes(x));
    let n = 0;
    const ci = {
      ref: col('reference', 'ref', 'sku'),
      fr: col('nom', 'designation', 'name'),
      en: col('nom_en', 'name_en'),
      family: col('famille', 'family'),
      size: col('taille', 'size'),
      groupe: col('variantes', 'groupe'),
      color: col('couleur', 'color'),
      cost: col('cout', 'cout_unitaire', 'prix', 'price', 'cost'),
      timeMin: col('temps', 'temps_min', 'time'),
      status: col('statut', 'status'),
      delayDays: col('delai', 'delai_jours'),
      qty: col('quantite', 'qty', 'stock'),
    };
    for (const r of rows.slice(1)) {
      const g = k => (ci[k] >= 0 ? (r[ci[k]] || '').trim() : '');
      if (!g('ref') && !g('fr')) continue;
      const ex = state.REF.matieres.find(m => m.ref && m.ref === g('ref'));
      const m = ex || { id: newKey('m') };
      Object.assign(m, {
        ref: g('ref'),
        fr: g('fr') || m.fr || '',
        en: g('en') || m.en || '',
        family: FAMILIES[norm(g('family'))] ? norm(g('family')) : m.family || 'perle',
        size: g('size'),
        groupe: g('groupe'),
        color: /^#[0-9a-f]{6}$/i.test(g('color')) ? g('color') : m.color || '#000000',
        cost: parseNum(g('cost')) ?? m.cost ?? 0,
        timeMin: parseNum(g('timeMin')) ?? m.timeMin ?? 0,
        status: ['stock', 'fournisseur', 'hors'].includes(norm(g('status')))
          ? norm(g('status'))
          : m.status || 'fournisseur',
        delayDays: parseNum(g('delayDays')) ?? m.delayDays ?? 0,
        qty: g('qty') === '' ? (m.qty ?? null) : parseNum(g('qty')),
      });
      if (!ex) state.REF.matieres.push(m);
      n++;
    }
    refChanged();
    renderMat();
    toast(`${n} matière${n > 1 ? 's' : ''} importée${n > 1 ? 's' : ''} depuis le catalogue fournisseur.`);
  });
  $('#shopForm').addEventListener(
    'change',
    e => {
      const el = e.target;
      if (el.dataset.r) {
        e.stopImmediatePropagation();
        const n = parseNum(el.value);
        if (el.value.trim() !== '' && n == null) {
          toast('Indiquez un nombre.');
          tarifsFill();
          return;
        }
        state.REF.settings[el.dataset.r] = el.value.trim() === '' ? null : n;
        tarifsFill();
        refChanged();
      } else if (el.dataset.rc) {
        e.stopImmediatePropagation();
        const n = parseNum(el.value);
        if (n == null || n <= 0) {
          toast('Indiquez un coefficient, par exemple 1,3.');
          tarifsFill();
          return;
        }
        const [a, b] = el.dataset.rc.split('.');
        state.REF.settings[a][b] = n;
        tarifsFill();
        refChanged();
      }
    },
    true,
  );
  document.querySelectorAll('.cfg-tabs [data-tab]').forEach(t =>
    t.addEventListener('click', () => {
      CFG_TABS.forEach(k => {
        const p = $('#tab-' + k);
        if (p) p.hidden = k !== t.dataset.tab;
      });
      ({ home: renderHome, mots: fillMots, ia: fillIA, cat: cfgRender, mat: renderMat, tech: renderTech, uni: renderUni, emp: renderEmp, brd: renderBrd, insp: renderInsp, art: renderArt, shop: tarifsFill })[
        t.dataset.tab
      ]?.();
    }),
  );
  initRubrics();
  $('#uniFilter').addEventListener('change', () => applyFilter());
}
