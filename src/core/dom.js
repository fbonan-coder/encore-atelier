import { state } from './state.js';
import { $ } from './utils.js';

/* ---------- State ---------- */
export const canvas = $('#canvas'),
  stage = $('#stage'),
  layer = $('#layer'),
  jacketImg = $('#jacketImg');
state.lib = { garments: [], pins: [], parts: [] };
state.cur = null;
// current garment {id,name,src,w,h,pieces:[]}
state.pieces = [];
state.sel = null;
state.uid = 0;
state.zTop = 1;
export const els = new Map();
state.tiles = [];
state.urls = [];
export const prettify = f => {
  const b = f
    .replace(/\.[^.]+$/, '')
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return b.charAt(0).toUpperCase() + b.slice(1);
};
/* Image sources for local files: blob URLs when the browser allows them, data URLs otherwise.
   If a blob URL fails later (revoked, blocked), images switch to a data URL read from the same file. */
export const FILE_OF = new Map();
state.blobProbe = null;
state.loadSeq = 0;
export function blobOK() {
  if (!state.blobProbe)
    state.blobProbe = new Promise(res => {
      try {
        const bin = atob(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
        );
        const u = URL.createObjectURL(new Blob([Uint8Array.from(bin, c => c.charCodeAt(0))], { type: 'image/png' }));
        const im = new Image();
        const t = setTimeout(() => res(false), 3000);
        im.onload = () => {
          clearTimeout(t);
          URL.revokeObjectURL(u);
          res(true);
        };
        im.onerror = () => {
          clearTimeout(t);
          res(false);
        };
        im.src = u;
      } catch (e) {
        res(false);
      }
    });
  return state.blobProbe;
}
export const fileToDataURL = f =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = () => rej(r.error);
    r.readAsDataURL(f);
  });
export async function fileSrc(f) {
  if (await blobOK()) {
    const u = URL.createObjectURL(f);
    FILE_OF.set(u, f);
    return u;
  }
  return fileToDataURL(f);
}
export async function rescueSrc(u) {
  const f = FILE_OF.get(u);
  if (!f) return null;
  FILE_OF.delete(u);
  let d;
  try {
    d = await fileToDataURL(f);
  } catch (e) {
    return null;
  }
  for (const x of [...state.lib.garments, ...state.lib.pins, ...state.lib.parts, ...state.dressing])
    if (x.src === u) x.src = d;
  if (state.cur && state.cur.src === u) state.cur.src = d;
  imgCache.delete(u);
  document.querySelectorAll('img').forEach(im => {
    if (im.getAttribute('src') === u) im.src = d;
  });
  return d;
}
export const imgCache = new Map();
export function loadImg(src) {
  if (!imgCache.has(src))
    imgCache.set(
      src,
      new Promise((res, rej) => {
        const i = new Image();
        i.onload = () => res(i);
        i.onerror = async () => {
          imgCache.delete(src);
          const d = FILE_OF.has(src) ? await rescueSrc(src) : null;
          if (d) {
            const j = new Image();
            j.onload = () => res(j);
            j.onerror = () => rej(new Error('Image illisible'));
            j.src = d;
          } else rej(new Error('Image illisible'));
        };
        i.src = src;
      }),
    );
  return imgCache.get(src);
}

export function init() {
  document.addEventListener(
    'error',
    e => {
      const im = e.target;
      if (im instanceof HTMLImageElement) {
        const u = im.getAttribute('src') || '';
        if (FILE_OF.has(u)) rescueSrc(u);
      }
    },
    true,
  );
}
