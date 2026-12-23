import { state } from '../core/state.js';
import { SHOP0, shopLine } from '../commerce/catalogue.js';
import { applyConfig, markClean } from '../config/config.js';
import { loadImg, prettify } from '../core/dom.js';
import { $, clamp, norm, slug } from '../core/utils.js';
import { maskFromCanvas } from '../editor/mask.js';
import { addGarmentThumb, showGarment } from '../library/loader.js';
import { backend, isStaff } from '../services/backend.js';
import { relinkShape } from './draft.js';
import { toast } from '../ui/toast.js';

export async function toDataURL(src) {
  if (src.startsWith('data:')) return src;
  const b = await (await fetch(src)).blob();
  return await new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(b);
  });
}
export async function montageJSON() {
  const defs = [...new Set(state.pieces.map(p => p.def))];
  const images = [];
  for (const d of defs)
    images.push({
      cat: d.cat,
      name: d.name,
      group: d.group || '',
      path: d.path || '',
      cut: !!d.cut,
      dw: d.dw,
      info: d.info || null,
      src: await toDataURL(d.src),
    });
  const data = {
    app: 'encore-atelier',
    version: 2,
    savedAt: new Date().toISOString(),
    garment: {
      name: state.cur.name,
      group: state.cur.group || '',
      path: state.cur.path || '',
      w: state.cur.w,
      h: state.cur.h,
      info: state.cur.info || null,
      cal: state.cur.cal || null,
      ref: state.cur.ref || null,
      client: state.cur.client || null,
      mask: state.cur.mask ? state.cur.mask.canvas.toDataURL('image/png') : null,
      maskMethod: state.cur.mask?.method || null,
      fiche: state.cur.fiche || null,
      photos: state.cur.photos || null,
      damages: state.cur.damages || null,
      dressing: !!(state.cur.dressing || state.cur.own),
      src: await toDataURL(state.cur.src),
    },
    view: { ...state.view },
    images,
    shop: state.shop.nom || state.shop.email ? { ...state.shop, mode: '' } : null,
    pieces: [...state.pieces]
      .sort((a, b) => a.z - b.z)
      .map(p => ({
        img: defs.indexOf(p.def),
        x: +p.x.toFixed(5),
        y: +p.y.toFixed(5),
        w: +p.w.toFixed(5),
        r: p.r,
        z: p.z,
        zone: p.zone || 'plat',
        spot: p.spot || undefined,
        var: p.var || null,
        repairs: p.repairs || null,
      })),
  };
  return JSON.stringify(data);
}
export async function saveMontage() {
  if (!state.cur) {
    toast('Choisissez d’abord un vêtement.');
    return;
  }
  const btn = $('#btnSave');
  btn.disabled = true;
  try {
    const json = await montageJSON();
    const fname = slug(state.cur.name) + '-montage.encore.json';
    if (window.showSaveFilePicker) {
      try {
        const h = await window.showSaveFilePicker({
          suggestedName: fname,
          types: [{ description: 'Montage Encore', accept: { 'application/json': ['.json'] } }],
        });
        const w = await h.createWritable();
        await w.write(json);
        await w.close();
        toast('Montage enregistré : ' + h.name);
        return;
      } catch (e) {
        if (e.name === 'AbortError') return;
      }
    }
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = fname;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
    toast('Montage enregistré dans vos téléchargements : ' + fname);
  } catch (err) {
    toast('Enregistrement impossible : ' + err.message);
  } finally {
    btn.disabled = !state.cur;
  }
}
export async function loadMontage(file) {
  let data;
  try {
    data = JSON.parse(await file.text());
  } catch (e) {
    toast('« ' + file.name + ' » n’est pas un montage lisible.');
    return;
  }
  if (data?.app === 'encore-config' && isStaff()) {
    const r = await applyConfig(data);
    markClean();
    toast(`Configuration chargée : ${r.updated + r.added} articles.`);
    return;
  }
  /* pictures must be inside the file: nothing is fetched from elsewhere */
  const inside = v => typeof v === 'string' && /^data:image\//.test(v);
  if (data?.app !== 'encore-atelier' || !inside(data.garment?.src)) {
    toast('« ' + file.name + ' » n’est pas un montage Encore.');
    return;
  }
  if (!backend.remote && data.shop && !state.shop.nom && !state.catalogue.length) {
    for (const k of Object.keys(SHOP0))
      if (k !== 'mode' && data.shop[k] != null && data.shop[k] !== '') state.shop[k] = data.shop[k];
    shopLine();
  }
  const all = [...state.lib.pins, ...state.lib.parts];
  const defs = (data.images || []).map(im => {
    if (!inside(im.src)) return null;
    const same = !im.cut && im.path && all.find(d => d.path === im.path && !d.cut);
    return (
      same || {
        id: (im.cat || 'parts') + '-' + ++state.uid,
        name: im.name || 'Pièce',
        src: im.src,
        dw: im.dw || 0.15,
        cat: im.cat || 'parts',
        group: im.group || '',
        path: im.path || '',
        cut: !!im.cut,
        /* prices and technique of the catalogue as it is now, when the piece is still in it */
        info: (im.path && all.find(d => d.path === im.path)?.info) || relinkShape(im.info) || null,
      }
    );
  });
  const G = data.garment;
  const g = {
    id: 'garments-' + ++state.uid,
    name: G.name || prettify(file.name.replace(/(\.encore)?\.json$/i, '')),
    src: G.src,
    group: G.group || '',
    path: G.path || '',
    cat: 'garments',
    pieces: [],
    info: G.info || null,
    cal: G.cal || null,
    ref: G.ref || null,
    client: G.client || null,
    fiche: G.fiche || null,
    photos: G.photos || {},
    damages: G.damages || [],
    view:
      data.view && typeof data.view.z === 'number'
        ? { x: +data.view.x || 0, y: +data.view.y || 0, z: clamp(+data.view.z, 0.25, 8) }
        : null,
    fromFile: file.name,
    own: !!G.dressing, // the client's own garment, not one of the shop
  };
  try {
    const im = await loadImg(g.src);
    g.w = im.naturalWidth;
    g.h = im.naturalHeight;
  } catch (e) {
    toast('L’image du vêtement de ce montage est illisible.');
    return;
  }
  if (G.mask) {
    try {
      const mi = await loadImg(G.mask);
      const mc = document.createElement('canvas');
      mc.width = mi.naturalWidth;
      mc.height = mi.naturalHeight;
      mc.getContext('2d').drawImage(mi, 0, 0);
      g.mask = Object.assign(maskFromCanvas(mc), { method: G.maskMethod || 'edited' });
      g.maskVer = 1;
      g.maskTried = true;
    } catch (e) {}
  }
  for (const p of data.pieces || []) {
    const def = defs[p.img];
    if (!def) continue;
    const z = Number.isFinite(+p.z) ? +p.z : ++state.zTop;
    state.zTop = Math.max(state.zTop, z);
    g.pieces.push({
      id: ++state.uid,
      def,
      x: clamp(+p.x, 0, 1) || 0,
      y: clamp(+p.y, 0, 1) || 0,
      w: clamp(+p.w || def.dw, 0.02, 0.8),
      r: +p.r || 0,
      z,
      zone: p.zone || 'plat',
      spot: p.spot || undefined,
      var: p.var || undefined,
      repairs: p.repairs || undefined,
    });
  }
  await state.emb?.refresh(g.pieces);
  state.lib.garments.push(g);
  $('#canvasTop').hidden = false;
  if (!$('#folderChip').textContent.trim()) $('#folderChip').textContent = 'Montages';
  addGarmentThumb(g);
  showGarment(g);
  toast(`Montage « ${g.name} » chargé · ${g.pieces.length} élément${g.pieces.length > 1 ? 's' : ''}`);
}

export function init() {
  $('#btnSave').addEventListener('click', saveMontage);
  $('#btnLoad').addEventListener('click', () => $('#fileMontage').click());
  $('#btnLoad2').addEventListener('click', () => $('#fileMontage').click());
  $('#fileMontage').addEventListener('change', async e => {
    const fs = [...e.target.files];
    e.target.value = '';
    for (const f of fs) await loadMontage(f);
  });
  document.addEventListener('keydown', e => {
    if (!(e.ctrlKey || e.metaKey) || !$('#modal').hidden) return;
    const k = e.key.toLowerCase();
    if (k === 's') {
      e.preventDefault();
      saveMontage();
    } else if (k === 'o') {
      e.preventDefault();
      $('#fileMontage').click();
    }
  });
}
