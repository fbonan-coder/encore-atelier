import { state } from '../core/state.js';
import { $ } from '../core/utils.js';
import { catalog, isStaff, settings } from '../services/backend.js';
import { srcToBlob } from '../services/blobs.js';
import { allDefs } from './config.js';

/* ---------- Saving the catalogue to the database ----------
   The admin edits the library objects in memory (state.lib) as before; every edit calls markDirty(),
   which schedules a save. The save compares each article with what was last saved and writes only the
   differences: new articles (image upload + insert), changed fields, replaced images (white background
   cut-out), deleted articles, and the shop details. */

export const rowOf = d => ({
  kind: d.cat,
  name: d.name,
  section: d.cat === 'garments' ? '' : d.group || '',
  hidden: !!d.hidden,
  cut: !!d.cut,
  info: d.info || {},
  details: d.cat === 'garments' ? d.details || null : null,
  w: d.cat === 'garments' ? d.w || null : null,
  h: d.cat === 'garments' ? d.h || null : null,
});
const snapOf = d => JSON.stringify(rowOf(d));
export function markSaved(d) {
  d._snap = snapOf(d);
  d._src = d.src;
}
let lastShop = null;
export const markShopSaved = () => (lastShop = JSON.stringify(state.shop));

let timer = null,
  running = null,
  again = false;
export const savePending = () => !!(timer || running);

function status(s, msg = '') {
  const n = $('#cfgDirtyNote'),
    dot = $('#cfgDot');
  if (!n) return;
  n.dataset.state = s;
  n.classList.toggle('saving', s === 'saving');
  n.classList.toggle('err', s === 'err');
  n.textContent =
    s === 'saving'
      ? 'Enregistrement…'
      : s === 'err'
        ? 'Erreur d’enregistrement : ' + msg
        : s === 'ok'
          ? 'Enregistré'
          : '';
  dot.hidden = s !== 'err' && s !== 'saving';
  dot.classList.toggle('dirty', s === 'err' || s === 'saving');
}

export function scheduleSave(delay = 600) {
  if (!isStaff()) return;
  clearTimeout(timer);
  status('saving');
  timer = setTimeout(() => {
    timer = null;
    saveNow();
  }, delay);
}

export async function saveNow() {
  if (!isStaff()) return;
  if (running) {
    again = true;
    return running;
  }
  running = doSave();
  try {
    await running;
  } finally {
    running = null;
    if (again) {
      again = false;
      scheduleSave(0);
    }
  }
}

async function doSave() {
  let err = null;
  const live = allDefs().filter(d => !d.ai);
  for (const d of live) {
    const snap = snapOf(d),
      src = d.src;
    const imgChanged = src !== d._src;
    if (d.dbId && snap === d._snap && !imgChanged) continue;
    try {
      const row = JSON.parse(snap);
      if (d.dbId) row.id = d.dbId;
      const blob = !d.dbId || imgChanged ? await srcToBlob(src) : null;
      const saved = await catalog.save(row, blob);
      if (!d.dbId) {
        d.dbId = saved.id;
        d.path = 'db:' + saved.id;
        state.catIds.add(saved.id);
      }
      d._snap = snap;
      d._src = src;
    } catch (e) {
      console.warn('catalogue', d.name, e);
      err = e;
    }
  }
  const liveIds = new Set(live.map(d => d.dbId).filter(Boolean));
  for (const id of [...state.catIds])
    if (!liveIds.has(id))
      try {
        await catalog.remove(id);
        state.catIds.delete(id);
      } catch (e) {
        err = e;
      }
  const shop = JSON.stringify(state.shop);
  if (shop !== lastShop)
    try {
      await settings.set('shop', JSON.parse(shop));
      lastShop = shop;
    } catch (e) {
      err = e;
    }
  status(err ? 'err' : 'ok', err?.message);
}

export function init() {
  window.addEventListener('beforeunload', e => {
    if (savePending()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
}
