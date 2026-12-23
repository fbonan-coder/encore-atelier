import { markDirty } from '../config/config.js';
import { backend, isStaff, openaiFetch } from '../services/backend.js';
import { state } from '../core/state.js';
import { key } from '../ai/settings.js';
import { startCal } from '../commerce/calibration.js';
import { isClient, num1, parseNum } from '../commerce/catalogue.js';
import { esc, openModal } from '../commerce/documents.js';
import { loadImg } from '../core/dom.js';
import { $ } from '../core/utils.js';
import { GTYPES, GTYPE_FR, fiche } from '../domain/fiche.js';
import { sync } from '../editor/dock.js';
import { cleanBlock, cleanOn, runClean, useGarmentImage } from './cleanup.js';
import { FIBRES, GD, details, gdApply, gdSave, renderDetails, wireDetails } from './details.js';
import { openFiche, photoToData, saveDressingMeta } from '../project/fiche-ui.js';
import { addBack, hasBackPhoto } from './back.js';
import { toast } from '../ui/toast.js';

/* ---------- Analyse de la photo : détection automatique, puis confirmation ----------
   Right after a photo is added, GPT (vision) proposes the garment type and its characteristics; the window
   shows them as "supposé" until the client confirms or corrects them. It also proposes the calibration:
   two points found on the outline (middle of the collar, bottom) and a length estimated from type and size. */
export const VISION_MODEL0 = 'gpt-4.1-mini';
export const visionModel = () => {
  /* with accounts, the atelier's choice applies to every client */
  if (backend.remote) return state.REF.settings.iaVision || VISION_MODEL0;
  try {
    return localStorage.getItem('encore.visionModel') || VISION_MODEL0;
  } catch (e) {
    return VISION_MODEL0;
  }
};
/* usual length from the middle of the collar (or the waist) to the bottom, size 38 / M */
export const GLEN = {
  veste: 66,
  blouson: 63,
  manteau: 100,
  chemise: 76,
  pull: 64,
  robe: 95,
  jupe: 55,
  jean: 102,
  pantalon: 102,
  sac: 55,
  autre: 66,
};
export const BOTTOMS = ['jean', 'pantalon', 'jupe'];
export function lengthGuess(type, size) {
  let L = GLEN[type] || GLEN.autre;
  const t = String(size || '')
    .trim()
    .toUpperCase();
  const n = parseInt(t, 10),
    steps = { XXS: -3, XS: -2, S: -1, M: 0, L: 1, XL: 2, XXL: 3, '2XL': 3, '3XL': 4 };
  if (n >= 30 && n <= 60) L += ((n - 38) / 2) * (type === 'jean' || type === 'pantalon' ? 0.6 : 1);
  else if (t in steps) L += steps[t] * 2;
  return Math.round(L);
}
export function smallJpeg(src, max = 1024) {
  return loadImg(src).then(im => {
    const s = Math.min(1, max / Math.max(im.naturalWidth, im.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(im.naturalWidth * s);
    c.height = Math.round(im.naturalHeight * s);
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, c.width, c.height);
    x.drawImage(im, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.85);
  });
}
/* outline (detected, or a coarse one) → the two calibration points on the front garment */
export async function coarseAlpha(g) {
  if (g.mask && g.mask.alpha) return g.mask;
  const im = await loadImg(g.src);
  const w = 120,
    h = Math.max(8, Math.round((120 * g.h) / g.w));
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(im, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data;
  const bi = [];
  for (let i = 0; i < w; i++) bi.push(i, (h - 1) * w + i);
  for (let j = 0; j < h; j++) bi.push(j * w, j * w + w - 1);
  const med = k => bi.map(i => d[i * 4 + k]).sort((a, b) => a - b)[bi.length >> 1];
  const r = med(0),
    gg = med(1),
    b = med(2);
  const alpha = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    const k = i * 4,
      dr = d[k] - r,
      dg = d[k + 1] - gg,
      db = d[k + 2] - b;
    alpha[i] = dr * dr + dg * dg + db * db > 20 * 20 ? 255 : 0;
  }
  return { w, h, alpha };
}
export async function calPoints(g) {
  const m = await coarseAlpha(g);
  const W = m.w,
    H = m.h,
    A = m.alpha;
  let x0 = W,
    x1 = 0,
    y0 = H,
    y1 = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (A[y * W + x] > 127) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 <= x0 || y1 <= y0) return { ax: 0.5, ay: 0.12, bx: 0.5, by: 0.9 };
  let fx1 = x1;
  if (((x1 - x0) * g.w) / W / (((y1 - y0) * g.h) / H) > 1.15) fx1 = x0 + Math.round((x1 - x0) / 2); // front + back side by side
  const cx = Math.round((x0 + fx1) / 2),
    band = Math.max(1, Math.round((fx1 - x0) * 0.08));
  let top = H,
    bot = 0;
  for (let x = cx - band; x <= cx + band; x++) {
    for (let y = 0; y < H; y++)
      if (A[y * W + x] > 127) {
        if (y < top) top = y;
        break;
      }
    for (let y = H - 1; y >= 0; y--)
      if (A[y * W + x] > 127) {
        if (y > bot) bot = y;
        break;
      }
  }
  if (top >= bot) {
    top = y0;
    bot = y1;
  }
  return { ax: cx / W, ay: top / H, bx: cx / W, by: bot / H };
}
export const VALID = () => ({
  type: GTYPES,
  compoFibres: Object.keys(FIBRES),
  ...Object.fromEntries(GD.filter(F => F.opts).map(F => [F.k, Object.keys(F.opts)])),
});
export async function visionAnalyze(g) {
  const k = key();
  if (!k) return { error: 'nokey' };
  const imgs = [await smallJpeg(g.src)];
  if (g.photos?.etiquette) imgs.push(g.photos.etiquette);
  const V = VALID();
  const sys = `Tu es un expert en vêtements qui prépare une fiche pour un atelier de couture. Réponds uniquement par un objet JSON. N'invente rien : laisse un champ vide ("" , null ou []) si l'image ne permet pas de le voir. Valeurs autorisées :
type: ${V.type.join('|')}
compo: liste de {"m": ${V.compoFibres.join('|')}, "p": pourcentage entier ou null} (ne donne des pourcentages que s'ils sont lisibles sur une étiquette)
${GD.filter(F => F.opts)
  .map(F => `${F.k}: ${(F.multi ? 'liste de ' : '') + Object.keys(F.opts).join('|')}`)
  .join('\n')}
nbBoutons: entier visible ou null
marque: texte lu sur une étiquette ou ""
taille: texte lu sur une étiquette ou ""
couleur: couleur principale en un ou deux mots
longueurCm: longueur estimée du milieu du col (ou de la taille pour un bas) jusqu'au bas, en cm, ou null
confiance: objet {champ: nombre de 0 à 1} pour chaque champ rempli`;
  const content = [
    { type: 'text', text: imgs.length > 1 ? 'Photo du vêtement, puis photo de son étiquette.' : 'Photo du vêtement.' },
    ...imgs.map(u => ({ type: 'image_url', image_url: { url: u, detail: 'high' } })),
  ];
  const res = await openaiFetch('chat/completions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + k },
    body: JSON.stringify({
      model: visionModel(),
      response_format: { type: 'json_object' },
      temperature: 0.2,
      messages: [
        { role: 'system', content: sys },
        { role: 'user', content },
      ],
    }),
  });
  const j = await res.json().catch(() => null);
  if (!res.ok) throw new Error(j?.error?.message || 'Erreur ' + res.status);
  return JSON.parse(j.choices[0].message.content || '{}');
}
/* keep only allowed values; low confidence fields are left empty */
export function applyAnalysis(g, r) {
  const f = fiche(g),
    d = details(g),
    V = VALID(),
    conf = r.confiance || {},
    ok = k => !(conf[k] < 0.35);
  const assumed = new Set(d._assumed || []);
  if (r.type && V.type.includes(r.type) && ok('type') && (!f.type || f._autoType)) {
    f.type = r.type;
    f._autoType = true;
    assumed.add('type');
  }
  if (Array.isArray(r.compo) && ok('compo') && !(d.compo || []).some(x => x.m)) {
    const c = r.compo
      .filter(x => V.compoFibres.includes(x?.m))
      .map(x => ({ m: x.m, p: Number.isFinite(+x.p) && x.p !== null && x.p !== '' ? Math.round(+x.p) : '' }));
    if (c.length) {
      if (c.length === 1 && c[0].p === '') c[0].p = 100;
      d.compo = c;
      assumed.add('compo');
    }
  }
  for (const F of GD) {
    const v = r[F.k];
    if (
      v == null ||
      v === '' ||
      (Array.isArray(v) && !v.length) ||
      !ok(F.k) ||
      (d[F.k] && !(d._assumed || []).includes(F.k))
    )
      continue;
    if (F.multi) {
      const a = (Array.isArray(v) ? v : [v]).filter(x => F.opts[x]);
      if (a.length) {
        d[F.k] = a;
        assumed.add(F.k);
      }
    } else if (F.opts) {
      if (F.opts[v]) {
        d[F.k] = v;
        assumed.add(F.k);
      }
    } else if (F.type === 'number') {
      const n = parseInt(v, 10);
      if (n > 0 && n < 41) {
        d[F.k] = n;
        assumed.add(F.k);
      }
    } else if (F.k !== 'notes' && typeof v === 'string') {
      d[F.k] = v.slice(0, 40);
      assumed.add(F.k);
    }
  }
  d._assumed = [...assumed];
  d._len = +r.longueurCm > 10 && +r.longueurCm < 200 ? Math.round(+r.longueurCm) : null;
  d._color = r.couleur || '';
  gdApply(g);
  gdSave(g);
}
state.anaResolve = null;
export function renderAnalyze(g, state) {
  const f = fiche(g),
    d = details(g);
  const box = $('#anaBody');
  const pts = g._calPts || { ax: 0.5, ay: 0.1, bx: 0.5, by: 0.9 };
  const bottom = BOTTOMS.includes(f.type);
  const guess = lengthGuess(f.type || 'autre', d.taille);
  const lenVal = g.cal?.cm || d._lenChosen || d._len || guess;
  const typeSup = (d._assumed || []).includes('type') ? '<em class="gd-sup">supposé</em>' : '';
  box.innerHTML = `<div class="ana-l">
      <div class="ana-ph"><img alt=""><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><line x1="${pts.ax * 100}" y1="${pts.ay * 100}" x2="${pts.bx * 100}" y2="${pts.by * 100}"/></svg>
        <span class="ana-pt" style="left:${pts.ax * 100}%;top:${pts.ay * 100}%"></span><span class="ana-pt" style="left:${pts.bx * 100}%;top:${pts.by * 100}%"></span></div>
      ${cleanBlock(g)}
      <div class="ana-cal">
        <label class="gd-l" for="anaLen">${f.type === 'sac' ? 'Hauteur du sac, anses comprises' : bottom ? 'Longueur de la taille au bas' : 'Longueur du milieu du col au bas'}${g.cal ? '' : '<em class="gd-sup">supposé</em>'}</label>
        <div class="ana-len"><input class="input" id="anaLen" type="number" min="10" max="200" step="0.5" value="${esc(lenVal)}"><span>cm</span></div>
        <p class="hint">${d._len ? `Estimation d’après la photo : ${d._len} cm.` : `Estimation pour ${esc((GTYPE_FR[f.type] || 'ce vêtement').toLowerCase())}${d.taille ? ' taille ' + esc(d.taille) : ''} : ${guess} cm.`} ${f.type === 'sac' ? 'Mesurez-le pour plus de précision.' : 'Mesurez le dos posé à plat pour plus de précision.'} Elle sert à poser les éléments à leur taille réelle.</p>
        <button class="linkbtn" type="button" id="anaPts">Placer les deux points moi-même</button>
      </div>
      <label class="btn ana-lab">${g.photos?.etiquette ? 'Remplacer la photo de l’étiquette' : 'Ajouter la photo de l’étiquette'}<input type="file" accept="image/*" capture="environment" id="anaLabel" hidden></label>
      <p class="hint" style="margin:0">L’étiquette permet de lire la composition, la taille et la marque.</p>
      <label class="btn ana-lab">${hasBackPhoto(g) ? 'Remplacer la photo du dos' : 'Ajouter la photo du dos (facultatif)'}<input type="file" accept="image/*" capture="environment" id="anaBack" hidden></label>
      <p class="hint" style="margin:0">Pour poser aussi des éléments dans le dos.</p>
    </div>
    <div class="ana-r">
      <p class="ana-state ${state.cls || ''}">${state.msg}</p>
      <label class="gd-f" for="anaType"><span class="gd-l">Type de pièce${typeSup}</span><select class="input" id="anaType"><option value="">—</option>${GTYPES.map(t => `<option value="${t}"${f.type === t ? ' selected' : ''}>${esc(GTYPE_FR[t])}</option>`).join('')}</select></label>
      <div id="anaGd">${renderDetails(g, { open: !isClient() || !!box._gdOpen })}</div>
    </div>`;
  box.querySelector('.ana-ph img').src = g.src;
  $('#anaModal')._state = state;
  box.querySelectorAll('[data-img]').forEach(
    b =>
      (b.onclick = () => {
        const v = b.dataset.img;
        if (v === 'clean') useGarmentImage(g, g.srcClean);
        else if (v === 'orig') useGarmentImage(g, g.srcOriginal);
        else runClean(g);
      }),
  );
  wireDetails(box.querySelector('#anaGd'), g, () => renderAnalyze(g, state));
  box.querySelector('#anaGd details')?.addEventListener('toggle', e => (box._gdOpen = e.target.open));
  box.querySelector('#anaType').onchange = e => {
    setType(g, e.target.value);
    d._assumed = (d._assumed || []).filter(x => x !== 'type');
    saveDressingMeta(g);
    renderAnalyze(g, state);
    sync();
  };
  box.querySelector('#anaLen').oninput = e => {
    d._lenChosen = parseNum(e.target.value);
  };
  box.querySelector('#anaPts').onclick = () => {
    closeAnalyze(true);
    startCal();
  };
  box.querySelector('#anaBack').onchange = async e => {
    const fl = e.target.files[0];
    if (!fl) return;
    await addBack(g, fl);
    renderAnalyze(g, $('#anaModal')._state || { msg: '' });
  };
  box.querySelector('#anaLabel').onchange = async e => {
    const fl = e.target.files[0];
    if (!fl) return;
    g.photos.etiquette = await photoToData(fl);
    saveDressingMeta(g);
    runAnalysis(g);
  };
}
export async function runAnalysis(g) {
  renderAnalyze(g, { msg: 'Analyse de la photo…', cls: 'busy' });
  g._calPts = (await calPoints(g).catch(() => null)) || g._calPts;
  let state;
  try {
    const r = await visionAnalyze(g);
    if (r.error === 'nokey')
      state = {
        msg: 'Analyse automatique indisponible : ajoutez votre clé OpenAI dans les réglages pour pré-remplir la fiche. Vous pouvez la compléter à la main.',
        cls: 'warn',
      };
    else {
      applyAnalysis(g, r);
      const n = (details(g)._assumed || []).length;
      state = {
        msg: n
          ? `${n} information${n > 1 ? 's' : ''} supposée${n > 1 ? 's' : ''} d’après la photo. Vérifiez-les, corrigez si besoin, puis confirmez.`
          : 'La photo ne permet pas de déduire grand-chose : complétez ce que vous savez.',
      };
    }
  } catch (e) {
    state = { msg: 'Analyse impossible : ' + e.message + ' Vous pouvez compléter la fiche à la main.', cls: 'warn' };
  }
  if (!g.mask)
    setTimeout(async () => {
      if (g.mask && !$('#anaModal').hidden) {
        g._calPts = await calPoints(g);
        renderAnalyze(g, state);
      }
    }, 1500);
  if (!$('#anaModal').hidden) renderAnalyze(g, state);
}
/* a guest is not asked for an account just after the first photo: no AI, straight to the creation. What the
   atelier needs to know is asked when the project is sent. */
export function analyzeGarment(g) {
  if (!g || backend.guest) return Promise.resolve();
  $('#anaModal')._g = g;
  $('#anaBody')._gdOpen = false;
  openModal('#anaModal');
  runAnalysis(g);
  if (cleanOn() && !g.srcClean && !g.pieces.length && key()) runClean(g);
  return new Promise(res => {
    state.anaResolve = res;
  });
}
export function closeAnalyze(skipResolve) {
  const m = $('#anaModal');
  m.hidden = true;
  if (!skipResolve && state.anaResolve) {
    const r = state.anaResolve;
    state.anaResolve = null;
    r();
  }
}
export function confirmAnalyze() {
  const g = $('#anaModal')._g;
  if (!g) return closeAnalyze();
  const d = details(g),
    f = fiche(g);
  const cm = parseNum($('#anaLen')?.value);
  if (cm > 0 && g._calPts) {
    g.cal = { ...g._calPts, cm };
    d.cal = { ...g.cal };
  }
  d._assumed = [];
  delete f._autoType;
  delete d._lenChosen;
  gdApply(g);
  gdSave(g);
  saveDressingMeta(g);
  sync();
  closeAnalyze();
  toast(g.cal ? `Fiche confirmée · vêtement étalonné sur ${num1(g.cal.cm)} cm.` : 'Fiche confirmée.');
}

/* the type decides the emplacements offered (sleeves or legs); for a garment of the shop it is kept with it */
export function setType(g, t) {
  const f = fiche(g);
  f.type = t;
  delete f._autoType;
  if (g.dressing) saveDressingMeta(g);
  else if (isStaff() && !isClient() && !g.fromFile) {
    g.info = { ...(g.info || {}), type: t };
    markDirty();
  }
  sync();
  state.emb?.sync();
}
export const typeOptions = g =>
  `<option value="">À préciser</option>${GTYPES.map(t => `<option value="${t}"${fiche(g).type === t ? ' selected' : ''}>${esc(GTYPE_FR[t])}</option>`).join('')}`;
export function init() {
  $('#gType').addEventListener('change', e => state.cur && setType(state.cur, e.target.value));
  /* quick actions under the garment title */
  $('#gLinks').addEventListener('click', e => {
    const b = e.target.closest('[data-g-act]');
    if (!b || !state.cur) return;
    const a = b.dataset.gAct;
    if (a === 'fiche') openFiche();
    else if (a === 'cal') startCal();
    else if (a === 'mask') $('#btnMask').click();
    else if (a === 'detect') analyzeGarment(state.cur);
  });
  $('#anaOk').addEventListener('click', confirmAnalyze);
  {
    const cp = $('#cleanPhotosIn');
    if (cp) {
      cp.checked = cleanOn();
      cp.addEventListener('change', () => {
        try {
          localStorage.setItem('encore.cleanPhotos', cp.checked ? '1' : '0');
        } catch (e) {}
      });
    }
  }
  {
    const vi = $('#visionModelIn');
    if (vi) {
      vi.value = visionModel();
      vi.addEventListener('change', () => {
        if (backend.remote) return;
        try {
          localStorage.setItem('encore.visionModel', vi.value.trim() || VISION_MODEL0);
        } catch (e) {}
      });
    }
  }
  $('#anaLater').addEventListener('click', () => closeAnalyze());
  new MutationObserver(() => {
    if ($('#anaModal').hidden && state.anaResolve) {
      const r = state.anaResolve;
      state.anaResolve = null;
      r();
    }
  }).observe($('#anaModal'), { attributes: true, attributeFilter: ['hidden'] });
}
