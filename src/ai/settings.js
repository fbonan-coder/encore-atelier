import { backend, openaiFetch } from '../services/backend.js';
import { $ } from '../core/utils.js';
import { closeMenus } from '../ui/menus.js';
import { toast } from '../ui/toast.js';

/* ---------- Settings / key ---------- */
export const keyEl = $('#key'),
  rem = $('#remember'),
  modelEl = $('#model');
export function persist() {
  try {
    if (rem.checked) localStorage.setItem('encore.key', keyEl.value.trim());
    else localStorage.removeItem('encore.key');
    localStorage.setItem('encore.model', modelEl.value.trim());
  } catch (e) {}
  keyState();
}
export function keyState() {
  $('#keyDot').classList.toggle('ok', !!key());
}
/* with the database version the key stays on the server (Edge Function "openai") */
export const key = () => (backend.remote ? 'server' : keyEl.value.trim());
export const normModel = v =>
  v
    .trim()
    .toLowerCase()
    .replace(/[\s_]+/g, '-')
    .replace(/-+/g, '-');
export const model = () => normModel(modelEl.value) || 'gpt-image-2';
export function toggleSettings(open) {
  if (open) closeMenus();
  const s = $('#settings');
  s.hidden = !open;
  $('#btnSettings').setAttribute('aria-expanded', open);
  if (open) setTimeout(() => keyEl.focus(), 0);
}
export function needKey() {
  if (key()) return false;
  toggleSettings(true);
  toast('Renseignez votre clé OpenAI pour lancer la génération.');
  return true;
}
export async function parse(res) {
  let j = null;
  try {
    j = await res.json();
  } catch (e) {}
  if (!res.ok) {
    const m = j?.error?.message || '';
    if (res.status === 401)
      throw new Error(
        backend.remote
          ? 'Session expirée ou clé OpenAI du serveur refusée. ' + m
          : 'La clé API a été refusée. Vérifiez qu’elle est complète et toujours active.',
      );
    if (res.status === 429) throw new Error('Limite de requêtes ou de crédit atteinte chez OpenAI. ' + m);
    if (res.status === 403)
      throw new Error(
        'Accès refusé par OpenAI. ' +
          (m || 'Votre organisation doit peut-être être vérifiée pour utiliser les modèles GPT Image.'),
      );
    throw new Error(m || `Erreur HTTP ${res.status}.`);
  }
  const d = j?.data?.[0];
  if (d?.b64_json) return 'data:image/png;base64,' + d.b64_json;
  if (d?.url) return d.url;
  throw new Error('La réponse ne contient pas d’image.');
}
export async function api(path, opts) {
  try {
    return await parse(await openaiFetch(path, opts));
  } catch (e) {
    if (e instanceof TypeError) throw new Error('Impossible de joindre l’API OpenAI. Vérifiez votre connexion.');
    throw e;
  }
}

export function init() {
  try {
    const k = localStorage.getItem('encore.key');
    if (k) {
      keyEl.value = k;
      rem.checked = true;
    }
    const m = localStorage.getItem('encore.model');
    if (m) modelEl.value = m;
  } catch (e) {}
  keyEl.addEventListener('input', keyState);
  keyEl.addEventListener('change', persist);
  rem.addEventListener('change', persist);
  modelEl.addEventListener('change', () => {
    modelEl.value = normModel(modelEl.value);
    persist();
  });
  $('#btnSettings').addEventListener('click', e => {
    e.stopPropagation();
    toggleSettings($('#settings').hidden);
  });
  document.addEventListener('pointerdown', e => {
    if (!$('#settings').hidden && !e.target.closest('#settings,#btnSettings')) toggleSettings(false);
  });
  keyState();
}
