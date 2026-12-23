import { state } from '../core/state.js';
import { fileSrc, loadImg, prettify, stage } from '../core/dom.js';
import { $ } from '../core/utils.js';
import { analyzeGarment } from '../garment/analyze.js';
import { clearStage, isImage, showGarment, updateBadge } from '../library/loader.js';
import { toast } from '../ui/toast.js';
import { isClient } from '../commerce/catalogue.js';
import { openConfig } from '../config/tables.js';
import { records } from '../services/backend.js';

/* ================= Mon dressing ================= */
state.dressing = [];
state.stripSrc = 'shop';
state.dbOK = true;
/* storage of Mon dressing, the AI pieces and the projects: see services/backend.js */
export const DB = records;
let dressingLoaded;
export const dressingReady = new Promise(r => (dressingLoaded = r));
export function dbFail() {
  if (state.dbOK) {
    state.dbOK = false;
    toast(
      'Mon dressing n’a pas pu être enregistré : vos photos resteront disponibles jusqu’à la fermeture de la page.',
    );
  }
}
export function dressGarment(rec, src) {
  return {
    id: 'dr-' + rec.id,
    dbId: rec.id,
    key: rec.key,
    name: rec.name,
    src,
    w: rec.w,
    h: rec.h,
    cat: 'garments',
    group: '',
    path: '',
    pieces: [],
    dressing: true,
    added: rec.added,
    fiche: rec.fiche || null,
    photos: rec.photos || {},
    damages: rec.damages || [],
    _origBlob: rec.orig || null,
  };
}
export async function addDressingFiles(files, { quiet = false, show = true } = {}) {
  const fs = [...files].filter(isImage);
  let added = 0,
    last = null;
  for (const f of fs) {
    const key = f.name + '|' + f.size;
    if (state.dressing.some(g => g.key === key)) continue;
    const src = await fileSrc(f);
    let w, h;
    try {
      const im = await loadImg(src);
      w = im.naturalWidth;
      h = im.naturalHeight;
    } catch (e) {
      if (src.startsWith('blob:')) URL.revokeObjectURL(src);
      continue;
    }
    const rec = {
      id: crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2),
      key,
      name: prettify(f.name),
      blob: f,
      w,
      h,
      added: Date.now() + added,
    };
    try {
      await DB.put(rec);
    } catch (e) {
      console.warn(e);
      dbFail();
    }
    const g = dressGarment(rec, src);
    state.dressing.push(g);
    added++;
    last = g;
  }
  if (!quiet || added) {
    if (added)
      toast(
        `${added} vêtement${added > 1 ? 's' : ''} ajouté${added > 1 ? 's' : ''} à Mon dressing` +
          (fs.length > added ? ` · ${fs.length - added} déjà présent${fs.length - added > 1 ? 's' : ''}` : '') +
          '.',
      );
    else if (!quiet) toast('Ces photos sont déjà dans Mon dressing.');
  }
  $('#canvasTop').hidden = false;
  if (show && last) {
    state.stripSrc = 'dressing';
    renderStrip();
    showGarment(last);
  } else renderStrip();
}
export async function removeDressing(g) {
  state.dressing = state.dressing.filter(x => x !== g);
  try {
    await DB.del(g.dbId);
  } catch (e) {}
  if (state.cur === g) {
    const n = state.dressing[0] || state.lib.garments.find(x => !x.hidden);
    if (n) showGarment(n);
    else {
      clearStage();
      state.cur = null;
      state.pieces = [];
      stage.hidden = true;
      $('#dock').hidden = true;
    }
  }
  renderStrip();
  toast(`« ${g.name} » retiré de Mon dressing.`);
}
export function renderStrip() {
  const box = $('#garments');
  if (!box) return;
  box.innerHTML = '';
  const list = (state.stripSrc === 'dressing' ? state.dressing : state.lib.garments).filter(g => !g.hidden);
  for (const g of list) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'g-thumb' + (g === state.cur ? ' on' : '');
    b.setAttribute('aria-label', 'Vêtement : ' + g.name);
    b.title = g.fromFile ? 'Montage enregistré · ' + g.name : g.group ? g.group + ' / ' + g.name : g.name;
    b.innerHTML =
      '<img alt=""><span class="badge" hidden></span>' +
      (g.dressing
        ? '<span class="g-del" role="button" tabindex="0" title="Retirer de Mon dressing" aria-label="Retirer de Mon dressing">×</span>'
        : '');
    b.querySelector('img').src = g.src;
    g.thumb = b;
    b.addEventListener('click', e => {
      const del = e.target.closest('.g-del');
      if (del) {
        e.stopPropagation();
        if (!del.classList.contains('armed')) {
          del.classList.add('armed');
          del.textContent = 'Retirer ?';
          setTimeout(() => {
            if (del.isConnected) {
              del.classList.remove('armed');
              del.textContent = '×';
            }
          }, 3000);
          return;
        }
        removeDressing(g);
        return;
      }
      showGarment(g);
    });
    box.appendChild(b);
    updateBadge(g);
  }
  const mk = (cls, html, title, fn) => {
    const a = document.createElement('button');
    a.type = 'button';
    a.className = cls;
    a.title = title;
    a.setAttribute('aria-label', title);
    a.innerHTML = html;
    a.addEventListener('click', fn);
    box.appendChild(a);
  };
  const plus = '<svg class="i" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>';
  if (state.stripSrc === 'dressing') {
    if (!list.length)
      mk('g-hint', plus + 'Ajoutez des photos de vos vêtements', 'Ajouter des photos à Mon dressing', () =>
        $('#dressFiles').click(),
      );
    else mk('g-add', plus, 'Ajouter des photos à Mon dressing', () => $('#dressFiles').click());
  } else if (!isClient()) {
    if (!list.length)
      mk('g-hint', plus + 'Ajoutez les vêtements de la boutique', 'Ajouter des vêtements au catalogue', () =>
        openConfig(),
      );
    else mk('g-add', plus, 'Ajouter une photo de vêtement au catalogue', () => $('#filePhoto').click());
  }
  document
    .querySelectorAll('.src-sw [data-src]')
    .forEach(x => x.setAttribute('aria-pressed', String(x.dataset.src === state.stripSrc)));
  $('#cShopN').textContent = state.lib.garments.filter(g => !g.hidden).length;
  $('#cDress').textContent = state.dressing.length;
  $('#dress0Lbl').textContent = state.dressing.length
    ? `Mon dressing · ${state.dressing.length} vêtement${state.dressing.length > 1 ? 's' : ''}`
    : 'Mon dressing';
}

export function init() {
  document.querySelectorAll('.src-sw [data-src]').forEach(b =>
    b.addEventListener('click', () => {
      state.stripSrc = b.dataset.src;
      renderStrip();
      const list = (state.stripSrc === 'dressing' ? state.dressing : state.lib.garments).filter(g => !g.hidden);
      if (list.length && !list.includes(state.cur)) showGarment(list[0]);
    }),
  );
  $('#dressFiles').addEventListener('change', async e => {
    const fs = [...e.target.files];
    e.target.value = '';
    const before = state.cur;
    await addDressingFiles(fs);
    if (
      fs.length === 1 &&
      state.cur &&
      state.cur !== before &&
      state.cur.dressing &&
      !document.body.classList.contains('guided')
    )
      analyzeGarment(state.cur);
  });
  $('#btnDress0').addEventListener('click', () => {
    if (state.dressing.length) {
      $('#canvasTop').hidden = false;
      state.stripSrc = 'dressing';
      renderStrip();
      showGarment(state.dressing[0]);
    } else $('#dressFiles').click();
  });
  (async () => {
    try {
      const recs = (await DB.all()).sort((a, b) => a.added - b.added);
      for (const r of recs) {
        const src = await fileSrc(r.blob);
        const g = dressGarment(r, src);
        if (r.orig) {
          g.srcOriginal = await fileSrc(r.orig);
          g.srcClean = src;
        }
        state.dressing.push(g);
      }
    } catch (e) {
      console.warn(e);
      state.dbOK = false;
    }
    renderStrip();
    dressingLoaded();
  })();
}
