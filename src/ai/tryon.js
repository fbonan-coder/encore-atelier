import { state } from '../core/state.js';
import { composite } from './composite.js';
import { api, key, model, needKey } from './settings.js';
import { $, norm } from '../core/utils.js';
import { select } from '../editor/pieces.js';
import { updateOff } from '../editor/realistic.js';
import { toast } from '../ui/toast.js';

/* ---------- Try-on ---------- */
export const STYLES = {
  dress: "a matte ivory tailor's dress form (couture bust) on a dark wooden tripod stand",
  store: 'a full-body faceless matte light-grey store mannequin standing straight',
  model: 'a person wearing it, framed from chin to hips so the face is not visible, arms relaxed',
};
export const STYLE_FR = { dress: 'buste de couture', store: 'mannequin de vitrine', model: 'porté' };
export const styleVal = () => document.querySelector('input[name=style]:checked').value;
state.timer = null;
export function buildPrompt() {
  return (
    `Photorealistic studio product photo. Show the exact garment from the input image worn by ${STYLES[styleVal()]}, front view, whole garment visible, closed as in the input. ` +
    `Keep the garment identical: same cut, color, fabric, stitching, buttons and hardware. Reproduce every patch, pin, brooch and decorative piece exactly as placed in the input: same design, colors, text, size, position and angle, now physically attached to the fabric (patches sewn on, pins and brooches clipped through the fabric, following the folds). ` +
    `Do not add, remove, move or redesign any decoration. Plain light-grey seamless studio background, soft diffused lighting, realistic fabric drape.`
  );
}
export function setStep(n) {
  ['st1', 'st2', 'st3'].forEach((id, i) => {
    const el = $('#' + id);
    el.classList.toggle('on', i + 1 === n);
    el.classList.toggle('done', i + 1 < n);
  });
}
export function closeModal() {
  $('#modal').hidden = true;
  clearInterval(state.timer);
  setStep(state.cur ? 2 : 1);
}
export async function tryOn() {
  if (state.cur) {
    const n = updateOff() || 0;
    if (n) toast(`${n} élément${n > 1 ? 's' : ''} hors du vêtement (contour orange) : vérifiez avant l’essayage.`);
  }
  if (!state.cur) {
    toast('Ouvrez d’abord un répertoire et choisissez un vêtement.');
    return;
  }
  if (needKey()) return;
  select(null);
  const box = $('#mResult'),
    dl = $('#mDownload');
  $('#modal').hidden = false;
  setStep(3);
  dl.hidden = true;
  $('#mRedo').disabled = true;
  $('#mStyleName').textContent = STYLE_FR[styleVal()];
  box.innerHTML =
    '<div class="loading"><div class="t1">Mise en forme…</div><div class="bar"></div><div class="time" id="tElapsed">0 s</div><div>Comptez 30 à 90 secondes selon la qualité choisie.</div></div>';
  const t0 = Date.now();
  clearInterval(state.timer);
  state.timer = setInterval(() => {
    const t = $('#tElapsed');
    if (t) t.textContent = Math.round((Date.now() - t0) / 1000) + ' s';
  }, 500);
  try {
    const c = await composite();
    const m = $('#mMontage');
    m.src = c.toDataURL('image/png');
    m.hidden = false;
    const blob = await new Promise(r => c.toBlob(r, 'image/png'));
    const fd = new FormData();
    fd.append('model', model());
    fd.append('image', blob, 'montage.png');
    fd.append('prompt', buildPrompt());
    fd.append('size', '1024x1536');
    fd.append('quality', $('#quality').value);
    fd.append('n', '1');
    const url = await api('images/edits', { method: 'POST', headers: { Authorization: 'Bearer ' + key() }, body: fd });
    box.innerHTML = '';
    const im = new Image();
    im.alt = 'Vêtement sur mannequin';
    im.src = url;
    box.appendChild(im);
    dl.href = url;
    dl.download = 'encore-' + norm(state.cur.name).replace(/[^a-z0-9]+/g, '-') + '-essayage.png';
    dl.hidden = false;
  } catch (err) {
    box.innerHTML = '';
    const d = document.createElement('div');
    d.className = 'err-box';
    d.textContent = err.message;
    box.appendChild(d);
  } finally {
    clearInterval(state.timer);
    $('#mRedo').disabled = false;
  }
}

export function init() {
  $('#mClose').addEventListener('click', closeModal);
  $('#modal').addEventListener('pointerdown', e => {
    if (e.target.id === 'modal') closeModal();
  });
  document
    .querySelectorAll('input[name=style]')
    .forEach(r => r.addEventListener('change', () => ($('#mStyleName').textContent = STYLE_FR[styleVal()])));
  $('#btnOk').addEventListener('click', tryOn);
  $('#mRedo').addEventListener('click', tryOn);
}
