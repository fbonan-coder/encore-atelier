import { state } from '../core/state.js';
import { loadImg } from '../core/dom.js';
import { renderPieces } from '../editor/realistic.js';

/* ---------- Composite ---------- */
export async function composite() {
  const jim = await loadImg(state.cur.src);
  let W = state.cur.w,
    H = state.cur.h;
  const sc = Math.min(1, 1536 / Math.max(W, H));
  W = Math.round(W * sc);
  H = Math.round(H * sc);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.drawImage(jim, 0, 0, W, H);
  ctx.drawImage(await renderPieces(state.cur, W, H), 0, 0);
  return c;
}
