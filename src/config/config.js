import { state } from '../core/state.js';
import { downloadDefs, persistAI } from '../ai/ai-library.js';
import { SHOP0, applyMode, csvCell, download, parseNum, shopLine } from '../commerce/catalogue.js';
import { scheduleSave } from './persist.js';
import { cfgRender, setField } from './library-config.js';
import { openConfig, refreshLibraryUI } from './tables.js';
import { loadImg, prettify, stage } from '../core/dom.js';
import { $, DW, norm, readURL } from '../core/utils.js';
import { REF0, mergeRef, saveRef } from '../domain/referentiel.js';
import { addGarmentThumb, clearStage, isImage, showGarment } from '../library/loader.js';
import { toDataURL } from '../montage/montage.js';
import { toast } from '../ui/toast.js';

state.cfgDirty = false;
state.cfgTimer = null;
/* the catalogue: a garment opened from a montage or a client's project is not part of it */
export const allDefs = () => [...state.lib.parts, ...state.lib.pins, ...state.lib.garments].filter(d => !d.fromFile);
export const defById = id => allDefs().find(d => d.id === id);
export const KIND = { parts: 'Pièce', pins: 'Broche', garments: 'Vêtement' };
export const numFR = v => (v == null || v === '' ? '' : String(v).replace('.', ','));
/* every admin edit lands here: AI pieces are saved for the user, the catalogue and the shop in the database */
export function markDirty() {
  persistAI();
  state.cfgDirty = true;
  scheduleSave();
}
export function markClean() {
  state.cfgDirty = false;
}
export function scheduleRefresh() {
  clearTimeout(state.cfgTimer);
  state.cfgTimer = setTimeout(refreshLibraryUI, 250);
}
export function info(d) {
  if (!d.info) d.info = {};
  return d.info;
}

/* ---------- Table ---------- */
export function cfgList() {
  const q = norm($('#cfgQ').value.trim()),
    f = $('#cfgFilter').value;
  return allDefs().filter(d => {
    if (f === 'parts' || f === 'pins' || f === 'garments') {
      if (d.cat !== f) return false;
    }
    /* motifs and bead shapes: the pieces offered in Broderie → Motif and Perlé */
    if (f === 'motifs' && !(d.cat === 'parts' && ['broderie', 'perlage'].includes(d.info?.technique))) return false;
    if (f === 'parts' && ['broderie', 'perlage'].includes(d.info?.technique)) return false;
    if (f === 'hidden' && !d.hidden) return false;
    /* pieces sold as such (garments and embroidery motifs are priced otherwise) */
    if (f === 'noprice' && (d.info?.prix != null || d.cat === 'garments' || ['broderie', 'perlage'].includes(d.info?.technique)))
      return false;
    if (f === 'draft' && !(d.cat !== 'garments' && d.info?.valide === false)) return false;
    if (f === 'nouni' && (d.cat === 'garments' || (d.info?.univers || []).length)) return false;
    if (f === 'new' && !d._new) return false;
    if (
      q &&
      !(norm(d.name).includes(q) || norm(d.info?.reference || '').includes(q) || norm(d.group || '').includes(q))
    )
      return false;
    return true;
  });
}
export function removeDef(d) {
  state.lib[d.cat] = state.lib[d.cat].filter(x => x !== d);
  if (d.cat === 'garments') {
    d.thumb?.remove();
    if (state.cur === d) {
      if (state.lib.garments.length) showGarment(state.lib.garments[0]);
      else {
        clearStage();
        state.cur = null;
        state.pieces = [];
        stage.hidden = true;
        $('#dock').hidden = true;
      }
    }
  }
}

/* ---------- Shop form ---------- */
export function shopFormFill() {
  document.querySelectorAll('#shopForm [data-s]').forEach(el => {
    const v = state.shop[el.dataset.s];
    el.value = v == null ? '' : el.dataset.n !== undefined ? numFR(v) : v;
  });
  $('#shopClient').checked = state.shop.mode === 'client';
}

/* ---------- Export / import JSON ---------- */
export async function exportConfig(withImages) {
  const items = [];
  for (const d of allDefs()) {
    const i = d.info || {};
    const it = {
      id: d.dbId || '',
      path: d.info?.source || '',
      cat: d.cat,
      group: d.group || '',
      name: d.name,
      reference: i.reference || '',
      prix: i.prix ?? null,
      stock: i.stock ?? null,
      pose: i.pose ?? null,
      delai: i.delai ?? null,
      largeur: i.largeur ?? null,
      description: i.description || '',
      hidden: !!d.hidden,
      cut: !!d.cut,
      nom_en: i.nom_en || '',
      technique: i.technique ?? null,
      univers: i.univers || [],
      zones: i.zones || [],
      valide: i.valide ?? null,
      compo: i.compo || [],
    };
    if (withImages) it.image = await toDataURL(d.src);
    items.push(it);
  }
  const s = { ...state.shop };
  delete s.__proto__;
  return { app: 'encore-config', version: 2, savedAt: new Date().toISOString(), shop: s, ref: state.REF, items };
}
export async function applyConfig(data) {
  const r = { updated: 0, added: 0, missing: 0 };
  if (data.ref && data.ref.settings) {
    state.REF = mergeRef(REF0(), data.ref);
    saveRef();
  }
  if (data.shop) {
    for (const k of Object.keys(SHOP0))
      if (data.shop[k] !== undefined && data.shop[k] !== '') state.shop[k] = data.shop[k];
    shopLine();
    applyMode();
  }
  const idx = new Map();
  allDefs().forEach(d => {
    if (d.dbId) idx.set('id:' + d.dbId, d);
    if (d.info?.source) idx.set(norm(d.info.source), d);
  });
  for (const it of data.items || []) {
    const cat = ['pins', 'parts', 'garments'].includes(it.cat) ? it.cat : 'parts';
    let d = (it.id && idx.get('id:' + it.id)) || (it.path ? idx.get(norm(it.path)) : null);
    if (!d) {
      if (!it.image) {
        r.missing++;
        continue;
      }
      d = {
        id: cat + '-' + ++state.uid,
        name: it.name || 'Article',
        src: it.image,
        dw: DW[cat] || 0.15,
        cat,
        group: it.group || '',
        path: '',
        _new: true,
      };
      if (cat === 'garments') {
        try {
          const im = await loadImg(d.src);
          d.w = im.naturalWidth;
          d.h = im.naturalHeight;
        } catch (err) {
          r.missing++;
          continue;
        }
        d.pieces = [];
        state.lib.garments.push(d);
        addGarmentThumb(d);
      } else state.lib[cat].push(d);
      if (it.path) idx.set(norm(it.path), d);
      r.added++;
    } else {
      if (it.cut && it.image) {
        d.src = it.image;
        d.cut = true;
      }
      if (d.cat !== cat && cat !== 'garments' && d.cat !== 'garments') {
        state.lib[d.cat] = state.lib[d.cat].filter(x => x !== d);
        d.cat = cat;
        d.dw = DW[cat];
        state.lib[cat].push(d);
      }
      r.updated++;
    }
    d.name = it.name || d.name;
    d.group = cat === 'garments' ? d.group || '' : (it.group ?? d.group);
    d.hidden = !!it.hidden;
    d.info = {
      ...(d.info || {}),
      nom: d.name,
      reference: it.reference || '',
      prix: it.prix ?? null,
      stock: it.stock ?? null,
      pose: it.pose ?? null,
      delai: it.delai ?? null,
      largeur: it.largeur ?? null,
      description: it.description || '',
    };
    if (it.path && !d.dbId) d.info.source = it.path; // keeps the link with an older folder-based configuration
    for (const k of ['nom_en', 'technique', 'univers', 'zones', 'valide', 'compo'])
      if (it[k] !== undefined && it[k] !== null) d.info[k] = it[k];
  }
  markDirty();
  refreshLibraryUI();
  if (state.lib.garments.length) {
    $('#canvasTop').hidden = false;
    if (!state.cur) {
      const g = state.lib.garments.find(x => !x.hidden) || state.lib.garments[0];
      showGarment(g);
    }
  }
  return r;
}

export function init() {
  $('#cfgRows').addEventListener('change', e => {
    const el = e.target.closest('[data-f]');
    if (!el) return;
    const d = defById(el.closest('tr').dataset.id);
    if (!d) return;
    if (!setField(d, el.dataset.f, el.value)) {
      toast('Valeur non valide.');
      cfgRender();
      return;
    }
    if (['prix', 'stock', 'pose', 'delai', 'largeur'].includes(el.dataset.f)) el.value = numFR(d.info[el.dataset.f]);
    markDirty();
    scheduleRefresh();
  });
  $('#cfgRows').addEventListener('keydown', e => {
    if (e.key !== 'Enter' || !e.target.matches('input')) return;
    e.preventDefault();
    const td = e.target.closest('td'),
      tr = td.closest('tr'),
      idx = [...tr.children].indexOf(td);
    const next = (e.shiftKey ? tr.previousElementSibling : tr.nextElementSibling)?.children[idx]?.querySelector(
      'input',
    );
    e.target.blur();
    next?.focus();
    next?.select();
  });
  $('#cfgRows').addEventListener('click', e => {
    const b = e.target.closest('[data-act]');
    if (!b) return;
    const tr = b.closest('tr');
    const d = defById(tr.dataset.id);
    if (!d) return;
    if (b.dataset.act === 'dl') {
      downloadDefs([d]);
      return;
    }
    if (b.dataset.act === 'hide') {
      d.hidden = !d.hidden;
      markDirty();
      cfgRender();
      scheduleRefresh();
      return;
    }
    if (b.dataset.act === 'del') {
      if (!b.dataset.armed) {
        b.dataset.armed = '1';
        b.classList.add('confirm');
        b.textContent = 'Supprimer ?';
        setTimeout(() => {
          if (b.isConnected && b.dataset.armed) {
            delete b.dataset.armed;
            cfgRender();
          }
        }, 3500);
        return;
      }
      removeDef(d);
      markDirty();
      cfgRender();
      scheduleRefresh();
      toast(`« ${d.name} » supprimé du catalogue.`);
    }
  });
  $('#bulkField').addEventListener('change', () => {
    const u = ['uniAdd', 'uniDel'].includes($('#bulkField').value);
    $('#bulkUni').hidden = !u;
    $('#bulkVal').hidden = u;
    $('#bulkBtn').textContent = 'Appliquer';
    delete $('#bulkBtn').dataset.armed;
  });
  $('#bulkUni').addEventListener('change', () => {
    $('#bulkBtn').textContent = 'Appliquer';
    delete $('#bulkBtn').dataset.armed;
  });
  $('#cfgQ').addEventListener('input', cfgRender);
  $('#cfgFilter').addEventListener('change', cfgRender);

  /* ---------- Bulk edit ---------- */
  $('#bulkBtn').addEventListener('click', () => {
    const list = cfgList(),
      f = $('#bulkField').value,
      v = $('#bulkVal').value.trim(),
      b = $('#bulkBtn');
    if (!list.length) {
      toast('Aucune ligne affichée.');
      return;
    }
    const uni = f === 'uniAdd' || f === 'uniDel' ? $('#bulkUni').value : null;
    if (uni !== null && !state.REF.univers.some(u => u.id === uni)) {
      toast('Créez d’abord un univers dans l’onglet Univers et règles.');
      return;
    }
    if (uni === null && f !== 'group' && f !== 'description' && v !== '' && parseNum(v) == null) {
      toast('Indiquez un nombre, par exemple 12,50.');
      return;
    }
    if (!b.dataset.armed) {
      b.dataset.armed = '1';
      b.textContent = `Confirmer (${list.length} ligne${list.length > 1 ? 's' : ''})`;
      return;
    }
    let n = 0;
    for (const d of list) {
      if (f === 'pct') {
        const p = parseNum(v);
        const i = info(d);
        if (i.prix != null && p != null) {
          i.prix = Math.round(i.prix * (1 + p / 100) * 100) / 100;
          n++;
        }
      } else if (uni !== null) {
        if (d.cat === 'garments') continue;
        const i = info(d);
        const arr = Array.isArray(i.univers) ? i.univers : [];
        const has = arr.includes(uni);
        if (f === 'uniAdd' && !has) i.univers = [...arr, uni];
        else if (f === 'uniDel' && has) i.univers = arr.filter(x => x !== uni);
        else continue;
        n++;
      } else if (f === 'group' && d.cat === 'garments') continue;
      else if (setField(d, f, v)) n++;
    }
    markDirty();
    cfgRender();
    scheduleRefresh();
    toast(`${n} article${n > 1 ? 's' : ''} modifié${n > 1 ? 's' : ''}.`);
  });

  /* ---------- Add images ---------- */
  $('#cfgAddBtn').addEventListener('click', () => $('#cfgAdd').click());
  $('#cfgAdd').addEventListener('change', async e => {
    const fs = [...e.target.files].filter(isImage);
    e.target.value = '';
    if (!fs.length) return;
    const c = $('#cfgAddCat').value,
      group = $('#cfgAddGroup')
        .value.split('/')
        .map(s => s.trim())
        .filter(Boolean)
        .join(' / ');
    for (const f of fs) {
      const src = await readURL(f);
      const name = prettify(f.name);
      const d = {
        id: c + '-' + ++state.uid,
        name,
        src,
        dw: DW[c] || 0.15,
        cat: c,
        group: c === 'garments' ? '' : group,
        path: '',
        info: { nom: name },
        _new: true,
      };
      if (c === 'garments') {
        try {
          const im = await loadImg(src);
          d.w = im.naturalWidth;
          d.h = im.naturalHeight;
        } catch (err) {
          continue;
        }
        d.pieces = [];
        state.lib.garments.push(d);
        addGarmentThumb(d);
        $('#canvasTop').hidden = false;
        if (!state.cur) showGarment(d);
      } else state.lib[c].push(d);
    }
    $('#cfgFilter').value = 'all';
    $('#cfgQ').value = '';
    markDirty();
    cfgRender();
    $('#cfgRows tr.is-new')?.scrollIntoView({ block: 'nearest' });
    refreshLibraryUI();
    toast(
      `${fs.length} image${fs.length > 1 ? 's' : ''} ajoutée${fs.length > 1 ? 's' : ''} : complétez les noms et les prix.`,
    );
  });
  $('#shopForm').addEventListener('change', e => {
    const el = e.target;
    if (el.id === 'shopClient') {
      state.shop.mode = el.checked ? 'client' : '';
      markDirty();
      if (el.checked) toast('Le mode client s’appliquera à l’ouverture de l’application avec cette configuration.');
      return;
    }
    const k = el.dataset.s;
    if (!k) return;
    if (el.dataset.n !== undefined) {
      const n = parseNum(el.value);
      if (el.value.trim() !== '' && n == null) {
        toast('Indiquez un nombre.');
        el.value = numFR(state.shop[k]);
        return;
      }
      state.shop[k] = el.value.trim() === '' ? null : n;
      el.value = numFR(state.shop[k]);
    } else state.shop[k] = k === 'devise' ? el.value.trim().toUpperCase() || 'EUR' : el.value.trim();
    if (k === 'email') {
      try {
        localStorage.setItem('encore.shopEmail', state.shop.email);
      } catch (err) {}
    }
    markDirty();
    shopLine();
    scheduleRefresh();
  });
  $('#shopForm').addEventListener('submit', e => e.preventDefault());

  /* ---------- Tabs / open ---------- */
  document.querySelectorAll('.cfg-tabs [data-tab]').forEach(t =>
    t.addEventListener('click', () => {
      document.querySelectorAll('.cfg-tabs [data-tab]').forEach(x => x.setAttribute('aria-selected', String(x === t)));
      $('#tab-cat').hidden = t.dataset.tab !== 'cat';
      $('#tab-shop').hidden = t.dataset.tab !== 'shop';
    }),
  );
  $('#btnConfig').addEventListener('click', openConfig);
  $('#cfgCsv').addEventListener('click', () => {
    const all = allDefs();
    if (!all.length) {
      toast('Le catalogue est vide.');
      return;
    }
    const lines = ['type;section;nom;reference;prix;stock;pose;delai_pose_min;largeur_cm;masque;description'];
    for (const d of all) {
      const i = d.info || {};
      lines.push(
        [
          KIND[d.cat],
          d.group || '',
          d.name,
          i.reference || '',
          numFR(i.prix),
          i.stock ?? '',
          numFR(i.pose),
          i.delai ?? '',
          numFR(i.largeur),
          d.hidden ? 'oui' : '',
          i.description || '',
        ]
          .map(csvCell)
          .join(';'),
      );
    }
    download('catalogue.csv', new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
  });
  $('#cfgExportBtn').addEventListener('click', async () => {
    if (!allDefs().length && !state.shop.nom) {
      toast('Rien à exporter pour l’instant.');
      return;
    }
    const b = $('#cfgExportBtn');
    b.disabled = true;
    try {
      const data = await exportConfig($('#cfgWithImg').checked);
      const json = JSON.stringify(data, null, 1);
      const name = 'encore-config.json';
      if (window.showSaveFilePicker) {
        try {
          const h = await window.showSaveFilePicker({
            suggestedName: name,
            types: [{ description: 'Configuration Encore', accept: { 'application/json': ['.json'] } }],
          });
          const w = await h.createWritable();
          await w.write(json);
          await w.close();
          markClean();
          toast('Configuration exportée : ' + h.name);
          return;
        } catch (e) {
          if (e.name === 'AbortError') return;
        }
      }
      download(name, new Blob([json], { type: 'application/json' }));
      markClean();
      toast(`Sauvegarde exportée (${(json.length / 1048576).toFixed(1).replace('.', ',')} Mo).`);
    } catch (err) {
      toast('Export impossible : ' + err.message);
    } finally {
      b.disabled = false;
    }
  });
  $('#cfgImportBtn').addEventListener('click', () => $('#cfgImport').click());
  $('#cfgImport').addEventListener('change', async e => {
    const f = e.target.files[0];
    e.target.value = '';
    if (!f) return;
    let data;
    try {
      data = JSON.parse(await f.text());
    } catch (err) {
      toast('Ce fichier n’est pas un JSON lisible.');
      return;
    }
    if (data?.app !== 'encore-config') {
      toast('Ce fichier n’est pas une configuration Encore.');
      return;
    }
    const r = await applyConfig(data);
    cfgRender();
    shopFormFill();
    markClean();
    toast(
      `Configuration importée : ${r.updated} mis à jour, ${r.added} ajouté${r.added > 1 ? 's' : ''}` +
        (r.missing ? `, ${r.missing} image${r.missing > 1 ? 's' : ''} introuvable${r.missing > 1 ? 's' : ''}` : '') +
        '.',
    );
  });
}
