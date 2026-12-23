import { state } from '../core/state.js';
import { closeAllModals, esc, openModal } from '../commerce/documents.js';
import { loadImg } from '../core/dom.js';
import { $, ICO, readURL } from '../core/utils.js';
import { GTYPES, GTYPE_FR, Q, fiche, projectTechs, qualification, slotLabel, supportOf } from '../domain/fiche.js';
import { COLOR_FR, L, SUPPORT_FR, dominant } from '../domain/referentiel.js';
import { DB } from '../dressing/dressing.js';
import { sync } from '../editor/dock.js';
import { select } from '../editor/pieces.js';
import { analyzeGarment, setType } from '../garment/analyze.js';
import { renderDetails, wireDetails } from '../garment/details.js';
import { isClient } from '../commerce/catalogue.js';
import { requireAccount } from '../services/backend.js';
import { toast } from '../ui/toast.js';

/* ---------- Fiche de la pièce ---------- */
export async function photoToData(file) {
  const src = await readURL(file);
  const im = await loadImg(src);
  const s = Math.min(1, 1400 / Math.max(im.naturalWidth, im.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(im.naturalWidth * s);
  c.height = Math.round(im.naturalHeight * s);
  c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}
export function levelLabel(l) {
  return l === 'qualifiee' ? 'Pièce qualifiée' : 'Pièce repérée';
}
export function renderFiche(box, g, { onChange } = {}) {
  const f = fiche(g);
  const q = qualification(g);
  const sup = supportOf(g);
  const answered = Object.keys(Q).filter(k => q.fields.includes(k) && f[k]);
  const pending = q.fields.filter(k => !f[k]).slice(0, 3);
  const unknownN = q.fields.filter(k => f[k] === 'inconnu').length;
  box.innerHTML = `<div class="fiche-l" style="display:flex;flex-direction:column;gap:12px">
      <div class="ph"><img alt=""></div>
      <div class="kv">${isClient() ? '' : `<span>Niveau</span><span><span class="lvl ${q.level}">${levelLabel(q.level)}</span></span>`}
        <span>Couleur</span><span class="swatch" id="fCol"><i></i><em>…</em></span>
        <span>Support</span><span>${sup ? SUPPORT_FR[sup] : 'À préciser'}</span>
        <span>Techniques</span><span>${
          projectTechs(g)
            .map(t => esc(L(t)))
            .join(', ') || '—'
        }</span></div>
    </div>
    <div class="qblock">
      <div class="q ${f.type ? 'done' : ''}"><h4>Type de pièce</h4><div class="opts">${GTYPES.map(t => `<button type="button" data-f="type" data-v="${t}" aria-pressed="${f.type === t}">${GTYPE_FR[t]}</button>`).join('')}</div></div>
      <div id="gdBox">${renderDetails(g, { open: box._gdOpen !== undefined ? box._gdOpen : box.id === 'ficheBody' })}</div>
      ${box.id === 'ficheBody' ? '<button class="btn" type="button" id="gdDetect">Détecter depuis la photo</button>' : ''}
      ${!g.pieces.length ? '<p class="hint" style="margin:0">Posez des éléments sur la pièce : l’app vous demandera alors seulement ce qui change la faisabilité.</p>' : ''}
      ${answered
        .map(
          k =>
            `<div class="q done"><h4>${esc(Q[k].fr)}</h4><div class="opts">${Object.entries(Q[k].opts)
              .map(
                ([v, l]) =>
                  `<button type="button" data-f="${k}" data-v="${v}" aria-pressed="${f[k] === v}">${esc(l)}</button>`,
              )
              .join(
                '',
              )}<button type="button" class="unk" data-f="${k}" data-v="inconnu" aria-pressed="${f[k] === 'inconnu'}">Je ne sais pas</button></div></div>`,
        )
        .join('')}
      ${pending
        .map(
          k =>
            `<div class="q"><h4>${esc(Q[k].fr)}</h4><p class="why">Pourquoi : ${esc(Q[k].why)}</p><div class="opts">${Object.entries(
              Q[k].opts,
            )
              .map(
                ([v, l]) => `<button type="button" data-f="${k}" data-v="${v}" aria-pressed="false">${esc(l)}</button>`,
              )
              .join(
                '',
              )}<button type="button" class="unk" data-f="${k}" data-v="inconnu" aria-pressed="false">Je ne sais pas</button></div></div>`,
        )
        .join('')}
      ${unknownN ? `<div class="handoff">${unknownN >= 2 ? 'Un conseiller Encore confirmera ces points avec vous avant la réalisation : rien ne sera promis tant qu’ils ne sont pas vérifiés.' : 'Ce point sera vérifié par Encore à réception de la pièce.'}</div>` : ''}
      ${
        q.photos.length
          ? `<h4 style="margin:6px 0 0;font-size:13.5px">Photos pour préparer la commande</h4><p class="hint" style="margin:0">Elles permettent à l’artisan de confirmer la faisabilité et le prix sans avoir la pièce en main.</p>
      <div class="slots">${q.photos
        .map(k => {
          const s = slotLabel(k);
          const has = !!g.photos[k];
          return `<div class="slot ${has ? 'has' : ''}"><b>${esc(s.fr)}</b><div class="im">${has ? '<img alt="">' : ICO('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>')}</div><p class="hint">${esc(s.hint)}</p><label class="btn">${has ? 'Remplacer' : 'Prendre la photo'}<input type="file" accept="image/*" capture="environment" data-slot="${k}" hidden></label></div>`;
        })
        .join('')}</div>`
          : ''
      }
    </div>`;
  box.querySelector('.ph img').src = g.src;
  q.photos.forEach(k => {
    if (g.photos[k]) box.querySelector(`[data-slot="${k}"]`).closest('.slot').querySelector('img').src = g.photos[k];
  });
  (g._col ? Promise.resolve(g._col) : dominant(g.src, g.mask ? g : null).then(c => (g._col = c))).then(c => {
    const el = box.querySelector('#fCol');
    if (el && c) {
      el.querySelector('i').style.background = c.hex;
      el.querySelector('em').textContent = COLOR_FR[c.family] || c.family;
      g._fam = c.family;
    }
  });
  const gdb = box.querySelector('#gdBox');
  wireDetails(gdb, g, () => renderFiche(box, g, { onChange }));
  box.querySelector('#gdDetect')?.addEventListener('click', async () => {
    if (!(await requireAccount('Créez un compte gratuit ou connectez-vous pour utiliser l’intelligence artificielle.'))) return;
    closeAllModals();
    analyzeGarment(g).then(() => {
      if (state.cur === g) openFiche();
    });
  });
  box.onclick = e => {
    if (e.target.closest('#gdBox')) return;
    const b = e.target.closest('[data-f]');
    if (!b) return;
    if (g.fiche._auto) delete g.fiche._auto[b.dataset.f];
    if (b.dataset.f === 'type') setType(g, b.dataset.v);
    else f[b.dataset.f] = b.dataset.v;
    saveDressingMeta(g);
    renderFiche(box, g, { onChange });
    onChange && onChange();
    sync();
  };
  box.onchange = async e => {
    const inp = e.target.closest('[data-slot]');
    if (!inp || !inp.files[0]) return;
    g.photos[inp.dataset.slot] = await photoToData(inp.files[0]);
    saveDressingMeta(g);
    renderFiche(box, g, { onChange });
    onChange && onChange();
    sync();
  };
}
export function openFiche() {
  if (!state.cur) {
    toast('Choisissez d’abord un vêtement.');
    return;
  }
  select(null);
  const upd = () => {
    $('#fLevel').textContent = levelLabel(qualification(state.cur).level);
  };
  renderFiche($('#ficheBody'), state.cur, { onChange: upd });
  upd();
  openModal('#ficheModal');
}
export async function saveDressingMeta(g) {
  if (!g?.dressing || !g.dbId) return;
  try {
    const blob = await (await fetch(g.src)).blob();
    const orig = g.srcOriginal && g.srcOriginal !== g.src ? await (await fetch(g.srcOriginal)).blob() : null;
    await DB.put({
      id: g.dbId,
      key: g.key,
      name: g.name,
      blob,
      orig,
      w: g.w,
      h: g.h,
      added: g.added || Date.now(),
      fiche: g.fiche,
      photos: g.photos,
      damages: g.damages,
    });
  } catch (e) {}
}
