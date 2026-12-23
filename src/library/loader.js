import { state } from '../core/state.js';
import { reattachAI } from '../ai/ai-library.js';
import { setStep } from '../ai/tryon.js';
import { calBanner, drawCal } from '../commerce/calibration.js';
import { SHOP0, applyMode, isClient, shopLine } from '../commerce/catalogue.js';
import { allDefs, markClean, markDirty } from '../config/config.js';
import { markSaved, markShopSaved } from '../config/persist.js';
import { catalog, isStaff, settings } from '../services/backend.js';
import { fillUniFilter } from '../config/tables.js';
import { FILE_OF, canvas, els, fileSrc, imgCache, jacketImg, layer, loadImg, prettify, stage } from '../core/dom.js';
import { $, DW, IMG_EXT } from '../core/utils.js';
import { applyDesignDefaults } from '../domain/referentiel.js';
import { addDressingFiles, renderStrip } from '../dressing/dressing.js';
import { sync } from '../editor/dock.js';
import { autoMaskOnShow, endMaskEdit } from '../editor/mask.js';
import { makeEl } from '../editor/pieces.js';
import { applyView } from '../editor/view.js';
import { details } from '../garment/details.js';
import { faceUI } from '../garment/back.js';
import { seedOnce } from '../config/seed-defaults.js';
import { renderPanel } from './palettes.js';
import { loadMontage } from '../montage/montage.js';
import { toast } from '../ui/toast.js';

/* ---------- Catalogue loading (from the database) ---------- */
export const isImage = f => (f.type && f.type.startsWith('image/')) || IMG_EXT.test(f.name);
export function rowToDef(r, src) {
  const c = r.kind;
  const d = {
    id: c + '-' + ++state.uid,
    dbId: r.id,
    name: r.name || (c === 'pins' ? 'Broche' : c === 'parts' ? 'Pièce' : 'Vêtement'),
    src,
    dw: DW[c] || 0.15,
    cat: c,
    group: r.section || '',
    path: 'db:' + r.id,
    hidden: !!r.hidden,
    info: r.info && Object.keys(r.info).length ? r.info : { nom: r.name },
  };
  if (r.cut) d.cut = true;
  if (c === 'garments') {
    d.w = r.w;
    d.h = r.h;
    d.pieces = [];
    if (r.details) d.details = r.details;
  }
  return d;
}
export async function loadCatalog() {
  const tok = ++state.loadSeq;
  let rows = [];
  try {
    rows = await catalog.list();
  } catch (e) {
    toast('Catalogue indisponible : ' + e.message);
  }
  if (tok !== state.loadSeq) return;
  state.urls.forEach(u => {
    URL.revokeObjectURL(u);
    FILE_OF.delete(u);
  });
  state.urls = [];
  imgCache.clear();
  state.tiles = [];
  $('#pins').innerHTML = '';
  $('#parts').innerHTML = '';
  clearStage();
  state.cur = null;
  const coll = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
  rows.sort((a, b) => coll.compare((a.section || '') + '/' + a.name, (b.section || '') + '/' + b.name));
  state.lib = { garments: [], pins: [], parts: [] };
  state.catIds = new Set();
  let failed = 0;
  for (const r of rows) {
    if (!state.lib[r.kind]) continue;
    if (!r.image) {
      failed++;
      continue;
    }
    const src = await fileSrc(r.image);
    if (src.startsWith('blob:')) state.urls.push(src);
    const d = rowToDef(r, src);
    if (d.cat === 'garments' && !(d.w && d.h)) {
      try {
        const im = await loadImg(src);
        d.w = im.naturalWidth || 1000;
        d.h = im.naturalHeight || 1200;
      } catch (e) {
        failed++;
        continue;
      }
    }
    state.lib[d.cat].push(d);
    /* only what is really shown can later be deleted: a piece whose image did not load stays in the base */
    state.catIds.add(r.id);
  }
  if (failed && isStaff())
    toast(
      failed > 1
        ? `${failed} articles du catalogue n’ont pas pu être affichés (image non chargée). Ils sont conservés : rechargez la page.`
        : '1 article du catalogue n’a pas pu être affiché (image non chargée). Il est conservé : rechargez la page.',
    );
  if (tok !== state.loadSeq) return;
  reattachAI();
  state.catalogue = [];
  let se = '';
  try {
    se = localStorage.getItem('encore.shopEmail') || '';
  } catch (e) {}
  state.shop = { ...SHOP0, email: se, ...(settings.get('shop') || {}) };
  markShopSaved();
  shopLine();
  applyMode();
  applyDesignDefaults();
  for (const d of allDefs()) if (!d.ai) markSaved(d);
  fillUniFilter();
  renderPanel('pins');
  renderPanel('parts');
  state.stripSrc = 'shop';
  renderStrip();
  markClean();
  refreshCounts();
  /* the default bead shapes, added once for the atelier (config/seed-defaults.js) */
  await seedOnce();
  const g0 = state.lib.garments.find(g => !g.hidden);
  if (g0) showGarment(g0);
  else if (state.dressing.length && !isStaff()) showGarment(state.dressing[0]);
}
export function refreshCounts() {
  const np = state.lib.pins.filter(d => !d.hidden).length,
    nq = state.lib.parts.filter(d => !d.hidden && !['broderie', 'perlage'].includes(d.info?.technique)).length; // motifs and shapes are in Broderie
  $('#cPins').textContent = np;
  $('#cParts').textContent = nq;
  $('#pinsEmpty').hidden = np > 0;
  $('#partsEmpty').hidden = nq > 0;
}
export function addGarmentThumb(g) {
  state.stripSrc = g.dressing ? 'dressing' : 'shop';
  renderStrip();
}
export function updateBadge(g) {
  if (!g?.thumb) return;
  const n = g.pieces.length,
    bd = g.thumb.querySelector('.badge');
  bd.hidden = !n;
  bd.textContent = n;
}
export function clearStage() {
  layer.innerHTML = '';
  els.clear();
  state.sel = null;
}
export function showGarment(g) {
  try {
    details(g);
  } catch (e) {}
  if (state.cal) {
    state.cal = null;
    calBanner();
    drawCal();
  }
  if (state.maskEdit) endMaskEdit();
  clearStage();
  state.cur = g;
  state.pieces = g.pieces;
  jacketImg.src = g.src;
  stage.style.setProperty('--ar', (g.w / g.h).toFixed(4));
  stage.classList.add('photo');
  stage.hidden = false;
  $('#dock').hidden = false;
  $('#empty').hidden = true;
  $('#canvasTop').hidden = false;
  if ((state.stripSrc === 'dressing') !== !!g.dressing) {
    state.stripSrc = g.dressing ? 'dressing' : 'shop';
    renderStrip();
  }
  [...state.lib.garments, ...state.dressing].forEach(x => x.thumb?.classList.toggle('on', x === g));
  state.pieces.forEach(makeEl);
  state.view = g.view ? { ...g.view } : { x: 0, y: 0, z: 1 };
  applyView();
  setStep(2);
  sync();
  autoMaskOnShow(g);
  state.face = 'both';
  faceUI();
}
/* a photo added from the "+" of the shop strip: staff add it to the catalogue, clients to Mon dressing */
export async function addGarmentFile(f) {
  if (!isStaff() || isClient()) return addDressingFiles([f]);
  const src = await fileSrc(f);
  if (src.startsWith('blob:')) state.urls.push(src);
  const name = prettify(f.name);
  const g = {
    id: 'garments-' + ++state.uid,
    name,
    src,
    cat: 'garments',
    group: '',
    path: '',
    pieces: [],
    info: { nom: name },
    _new: true,
  };
  try {
    const im = await loadImg(src);
    g.w = im.naturalWidth;
    g.h = im.naturalHeight;
  } catch (err) {
    toast('Image illisible : ' + f.name);
    return;
  }
  state.lib.garments.push(g);
  $('#canvasTop').hidden = false;
  addGarmentThumb(g);
  showGarment(g);
  markDirty();
  toast(`« ${name} » ajouté au catalogue de la boutique.`);
}

export function init() {
  $('#filePhoto').addEventListener('change', async e => {
    const fs = [...e.target.files].filter(isImage);
    e.target.value = '';
    for (const f of fs) await addGarmentFile(f);
  });
  canvas.addEventListener('dragover', e => {
    if ([...e.dataTransfer.types].includes('Files')) {
      e.preventDefault();
      canvas.classList.add('drop');
    }
  });
  canvas.addEventListener('dragleave', e => {
    if (e.target === canvas) canvas.classList.remove('drop');
  });
  canvas.addEventListener('drop', async e => {
    e.preventDefault();
    canvas.classList.remove('drop');
    const files = [...e.dataTransfer.files];
    const jsons = files.filter(f => /\.json$/i.test(f.name));
    if (jsons.length) {
      for (const f of jsons) await loadMontage(f);
      return;
    }
    const fs = files.filter(isImage);
    if (!fs.length) return; // something else than photos (a design dragged from the page…)
    if (state.stripSrc === 'dressing' || isClient()) await addDressingFiles(fs);
    else for (const f of fs) await addGarmentFile(f);
  });
}
