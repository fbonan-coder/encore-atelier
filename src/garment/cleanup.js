import { state } from '../core/state.js';
import { api, key, model } from '../ai/settings.js';
import { esc } from '../commerce/documents.js';
import { loadImg } from '../core/dom.js';
import { $ } from '../core/utils.js';
import { renderStrip } from '../dressing/dressing.js';
import { sync } from '../editor/dock.js';
import { autoMaskOnShow } from '../editor/mask.js';
import { calPoints, renderAnalyze } from './analyze.js';
import { details, gdSave } from './details.js';
import { showGarment } from '../library/loader.js';
import { saveDressingMeta } from '../project/fiche-ui.js';
import { toast } from '../ui/toast.js';

/* ---------- Mise au propre de la photo (GPT Image) ----------
   Right after the photo: white background, garment laid out neatly, closed and unfolded, every detail and
   every defect kept. The original stays available (switch in the review window). */
export function cleanOn() {
  try {
    return localStorage.getItem('encore.cleanPhotos') !== '0';
  } catch (e) {
    return true;
  }
}
export const CLEAN_PROMPT = `Product photo of this exact garment, for a tailoring workshop that will customise it.
Remove the background completely and replace it with a pure white background (#FFFFFF), with no shadow on it.
Present the garment neatly: front view, centred, flat and symmetrical, fully unfolded, sleeves laid naturally along the body, collar in place, closed as it is designed to be worn (buttoned, zipped or snapped).
If the photo shows the front and the back, keep both side by side, the front on the left.
Keep the garment strictly identical: same cut, proportions, length, colour, fabric texture, seams, topstitching, buttons and their number, zips, pockets, labels and trims.
Keep every defect exactly where it is and as visible as it is: holes, stains, tears, snags, worn or faded areas.
Do not add or remove any detail, logo, text or decoration. No person, no mannequin, no hanger, no props. Soft, even studio lighting.`;
export async function cleanPhoto(g) {
  if (!key()) return { error: 'nokey' };
  const im = await loadImg(g.srcOriginal || g.src);
  const r = im.naturalHeight / im.naturalWidth;
  const size = r > 1.15 ? '1024x1536' : r < 0.87 ? '1536x1024' : '1024x1024';
  const s = Math.min(1, 1536 / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(im.naturalWidth * s);
  c.height = Math.round(im.naturalHeight * s);
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  const blob = await new Promise(res => c.toBlob(res, 'image/png'));
  const fd = new FormData();
  fd.append('model', model());
  fd.append('image', blob, 'photo.png');
  fd.append('prompt', CLEAN_PROMPT);
  fd.append('size', size);
  fd.append('quality', 'medium');
  fd.append('n', '1');
  return {
    src: await api('images/edits', { method: 'POST', headers: { Authorization: 'Bearer ' + key() }, body: fd }),
  };
}
/* switch the garment's picture (cleaned ↔ original): outline, colours and calibration points follow */
export async function useGarmentImage(g, src) {
  if (!src || g.src === src) return;
  const im = await loadImg(src);
  g.src = src;
  g.w = im.naturalWidth;
  g.h = im.naturalHeight;
  g.mask = null;
  g.maskTried = false;
  g._shade = null;
  g._col = null;
  g._rough = null;
  const d = details(g);
  if (g.cal && !d._calManual) {
    const pts = await calPoints(g).catch(() => null);
    if (pts) {
      g.cal = { ...pts, cm: g.cal.cm };
      d.cal = { ...g.cal };
    }
  }
  g._calPts = await calPoints(g).catch(() => g._calPts);
  if (state.cur === g) showGarment(g);
  else renderStrip();
  autoMaskOnShow(g);
  saveDressingMeta(g);
  gdSave(g);
  sync();
  if (!$('#anaModal').hidden && $('#anaModal')._g === g) renderAnalyze(g, $('#anaModal')._state || { msg: '' });
}
export async function runClean(g) {
  if (g._clean?.status === 'busy') return;
  if (g.pieces.length) {
    g._clean = { status: 'off' };
    return;
  } // never move a garment that already has pieces on it
  g._clean = { status: 'busy' };
  if (!g.srcOriginal) g.srcOriginal = g.src;
  refreshAna(g);
  try {
    const r = await cleanPhoto(g);
    if (r.error === 'nokey') {
      g._clean = { status: 'nokey' };
      refreshAna(g);
      return;
    }
    g.srcClean = r.src;
    g._clean = { status: 'done' };
    if (!g.pieces.length) await useGarmentImage(g, g.srcClean);
    if ($('#anaModal').hidden) toast('Photo mise au propre : fond blanc, vêtement déplié.');
  } catch (e) {
    g._clean = { status: 'error', msg: e.message };
  }
  refreshAna(g);
}
export function refreshAna(g) {
  if (!$('#anaModal').hidden && $('#anaModal')._g === g) renderAnalyze(g, $('#anaModal')._state || { msg: '' });
}
export function cleanBlock(g) {
  const c = g._clean || {};
  if (c.status === 'busy')
    return `<p class="ana-clean busy">Mise au propre de la photo par l’IA : fond blanc, vêtement déplié et fermé… (30 à 90 secondes)</p>`;
  if (g.srcClean && g.srcOriginal)
    return `<div class="ana-clean"><div class="seg-ana" role="group" aria-label="Photo"><button type="button" data-img="clean" aria-pressed="${g.src === g.srcClean}">Photo retouchée</button><button type="button" data-img="orig" aria-pressed="${g.src !== g.srcClean}">Photo d’origine</button></div><p class="hint">Vérifiez que la retouche n’a rien changé au vêtement, surtout les accidents à réparer.</p></div>`;
  if (c.status === 'error')
    return `<p class="ana-clean warn">Mise au propre impossible : ${esc(c.msg || '')} <button class="linkbtn" type="button" data-img="retry">Réessayer</button></p>`;
  if (c.status === 'nokey')
    return `<p class="ana-clean warn">Ajoutez votre clé OpenAI dans les réglages pour mettre la photo au propre.</p>`;
  if (!g.pieces.length)
    return `<button class="linkbtn ana-cleanbtn" type="button" data-img="retry">Mettre la photo au propre (fond blanc, vêtement déplié)</button>`;
  return '';
}
