import { state } from '../core/state.js';
import { composite } from '../ai/composite.js';
import { calInfo, ensureAr } from '../commerce/calibration.js';
import { download, duration, isClient, money, num1 } from '../commerce/catalogue.js';
import {
  annotated,
  closeAllModals,
  esc,
  openModal,
  orderRef,
  poseRows,
  printDoc,
  recapPNG,
} from '../commerce/documents.js';
import { openSend } from '../commerce/send.js';
import { $, newId, round5 } from '../core/utils.js';
import { estimate, range, variantsOf } from '../domain/estimate.js';
import { Q, fiche, isOwn, qualification, supportOf } from '../domain/fiche.js';
import { DAMAGE_FR, L, ZONE_FR, dn } from '../domain/referentiel.js';
import { placeLabel } from '../domain/emplacements.js';
import { checkProject, damageCovered } from '../domain/rules.js';
import { backend, requireAccount } from '../services/backend.js';
import { DB } from '../dressing/dressing.js';
import { sync } from '../editor/dock.js';
import { select } from '../editor/pieces.js';
import { montageJSON } from '../montage/montage.js';
import { damageSizeText } from './damage.js';
import { levelLabel, renderFiche } from './fiche-ui.js';
import { openProjects } from './projects-list.js';
import { buildRecap, recapDoc } from './recap.js';
import { toast } from '../ui/toast.js';

/* ---------- Projet ---------- */
state.pr = null;
// {step, img}
/* no « Préparer la commande » for a garment of the shop: the atelier knows it */
export const steps = () => (isOwn(state.cur) ? ['est', 'prep', 'ctl', 'val'] : ['est', 'ctl', 'val']);
/* what makes two sendings the same project */
const sentSig = g =>
  JSON.stringify([g.pieces.map(p => [p.def.name, p.x, p.y, p.w, p.r, p.var]), (g.damages || []).length]);
const MAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export async function openProject(step = 'est') {
  if (!state.cur) {
    toast('Choisissez d’abord un vêtement.');
    return;
  }
  if (!state.cur.pieces.length) {
    toast('Posez au moins un élément pour composer un projet.');
    return;
  }
  select(null);
  fiche(state.cur);
  await Promise.all(state.cur.pieces.map(p => ensureAr(p.def)));
  /* changed since it was sent: a new project, with its own reference */
  if (state.cur.sent && state.cur.sent.sig !== sentSig(state.cur)) {
    state.cur.sent = null;
    state.cur.ref = null;
  }
  let saved = {};
  if (isClient())
    try {
      saved = JSON.parse(localStorage.getItem('encore.client') || '{}');
    } catch (e) {}
  state.pr = {
    step,
    img: null,
    deposit: false,
    client: { ...(isClient() ? { email: backend.email } : {}), ...saved, ...(state.cur.client || {}) },
    notes: '',
  };
  $('#prRef').textContent = orderRef(state.cur);
  openModal('#projModal');
  renderProject();
  const c = await composite();
  state.pr.img = c;
  const im = $('#prImg');
  if (im) im.src = c.toDataURL('image/jpeg', 0.9);
}
export function lineRange(price, spread) {
  return range(round5(price * (1 - spread)), Math.max(round5(price * (1 + spread)), round5(price * (1 - spread)) + 5));
}
export function canValidate() {
  if (state.cur.sent)
    return { ok: false, why: `Ce projet a déjà été envoyé (${state.cur.sent.ref}). Modifiez-le pour en envoyer un nouveau.` };
  const issues = checkProject(state.cur);
  const q = qualification(state.cur);
  if (issues.some(x => x.level === 'block'))
    return { ok: false, why: 'Des points bloquants empêchent la validation (étape Contrôles).' };
  if (q.missing.length)
    return { ok: false, why: 'Répondez aux questions de l’étape « Préparer la commande » (ou « Je ne sais pas »).' };
  if (isOwn(state.cur) && !fiche(state.cur).type) return { ok: false, why: 'Indiquez le type de pièce.' };
  if (q.missingPhotos.length && !state.pr.deposit)
    return {
      ok: false,
      why: `Il manque ${q.missingPhotos.length} photo${q.missingPhotos.length > 1 ? 's' : ''} à l’étape « Préparer la commande ». Vous pouvez aussi cocher « photos prises au dépôt ».`,
    };
  const c = state.pr.client;
  if (!c.name) return { ok: false, why: 'Indiquez votre nom.', soft: true };
  if (!MAIL.test(c.email || '')) return { ok: false, why: 'Indiquez une adresse e-mail valide.', soft: true };
  return { ok: true };
}
export function renderProject() {
  const g = state.cur,
    est = estimate(g),
    body = $('#prBody');
  const staff = !isClient();
  document.querySelectorAll('#prSteps [data-step]').forEach(b => {
    b.setAttribute('aria-selected', String(b.dataset.step === state.pr.step));
    const i = steps().indexOf(b.dataset.step);
    b.hidden = i < 0;
    b.querySelector('.n').textContent = i + 1;
  });
  if (state.pr.step === 'est') {
    body.innerHTML = `<div class="pr-grid"><div style="display:flex;flex-direction:column;gap:12px"><div class="doc-img"><img id="prImg" alt="Montage"></div>
      <div class="kv"><span>Vêtement</span><span>${esc(g.name)}</span><span>Éléments</span><span>${g.pieces.length}</span>${staff ? `<span>Temps de référence</span><span>${duration(est.minutes)}</span><span>Forfait artisan</span><span>${money(est.forfait)}</span>` : ''}</div></div>
      <div><p class="big-range">${range(est.low, est.high)}<small>Fourchette calculée sur les matières et le temps de pose, confirmée ensuite par l’artisan retenu. Délai indicatif : ${est.delaiJours} jours ouvrés${est.extraDelay ? ` (dont ${est.extraDelay} j d’approvisionnement ou de broderie à la main)` : ''}.</small></p>
      <table class="doc" style="margin-top:16px"><thead><tr><th>N°</th><th>Élément</th><th>Matières</th><th class="num">Estimation</th></tr></thead><tbody>
      ${est.items
        .map(
          (
            e,
            k,
          ) => `<tr class="est-line"><td><span class="no">${k + 1}</span></td><td>${esc(dn(e.p.def))}<span class="sub">${esc([e.tech ? L(e.tech) : 'Pose catalogue', placeLabel(e.p, g), num1(e.wcm) + ' cm'].join(' · '))}</span></td>
        <td><div class="mat-list">${
          e.mats.length
            ? e.mats
                .map(x => {
                  const vs = variantsOf(x.m);
                  return `<span>${esc(x.m.ref)} · ${esc(L(x.m))}${vs.length > 1 ? ` <select data-pv="${e.p.id}" data-line="${x.line.mat}">${vs.map(v => `<option value="${v.id}"${v.id === x.m.id ? ' selected' : ''}>${esc(v.size)}${v.status === 'fournisseur' ? ' · délai' : ''}</option>`).join('')}</select>` : x.m.size ? ' ' + esc(x.m.size) : ''} × ${x.qty}${x.m.family === 'tissu' ? ' cm²' : x.m.family === 'fil' || x.m.family === 'ruban' ? ' m' : ''}</span>`;
                })
                .join('')
            : `<span>${e.article ? 'Article du catalogue' : '—'}</span>`
        }</div></td>
        <td class="num">${lineRange(e.price, est.spread)}</td></tr>`,
        )
        .join('')}
      </tbody></table>
      <div class="doc-notes">${est.approx ? '<span>Fourchette élargie : ' + [!calInfo(g) ? (staff ? 'vêtement non étalonné' : 'taille du vêtement non précisée') : '', !supportOf(g) && (staff || isOwn(g)) ? 'matière de la pièce non précisée' : '', est.items.some(e => !e.article && !e.mats.length) ? 'élément sans prix ni composition' : ''].filter(Boolean).join(', ') + '.</span>' : ''}
        <span>Le prix ne bouge pas s’il reste dans cette fourchette. S’il en sort à réception, vous validez à nouveau ou récupérez votre pièce.</span></div></div></div>`;
    if (state.pr.img) $('#prImg').src = state.pr.img.toDataURL('image/jpeg', 0.9);
    body.querySelectorAll('[data-pv]').forEach(s =>
      s.addEventListener('change', () => {
        const p = g.pieces.find(x => x.id == s.dataset.pv);
        if (p) {
          p.var = p.var || {};
          p.var[s.dataset.line] = s.value;
          renderProject();
          sync();
        }
      }),
    );
  } else if (state.pr.step === 'prep') {
    body.innerHTML = '<div class="fiche-body" style="padding:0" id="prFiche"></div>';
    renderFiche($('#prFiche'), g, { onChange: () => footer() });
  } else if (state.pr.step === 'ctl') {
    const issues = checkProject(g);
    const q = qualification(g);
    body.innerHTML = `<div style="display:flex;flex-direction:column;gap:8px;max-width:760px">
      ${issues.length ? issues.map(x => `<div class="issue ${x.level}"><span class="b">${x.level === 'block' ? 'BLOQUANT' : 'À VÉRIFIER'}</span><span>${esc(x.msg)}</span></div>`).join('') : '<div class="issue ok"><span class="b">OK</span><span>Catalogue, règles de style et faisabilité connue : rien à signaler.</span></div>'}
      ${q.unknown.length ? `<div class="issue"><span class="b">À CONFIRMER</span><span>${q.unknown.map(k => esc(Q[k].fr)).join(' · ')} : Encore confirmera avant la réalisation. La faisabilité n’est pas promise sur ces points.</span></div>` : ''}
      ${(g.damages || [])
        .filter(d => d.ask)
        .map(
          d =>
            `<div class="issue"><span class="b">AVIS ARTISAN</span><span>${DAMAGE_FR[d.type]} (${damageSizeText(d, g)}) : solution sur mesure demandée.</span></div>`,
        )
        .join('')}
    </div>`;
  } else if (state.pr.step === 'val') {
    const est2 = estimate(g);
    const q = qualification(g);
    body.innerHTML = `<div class="pr-grid"><div class="kv" style="align-content:start"><span>Référence</span><span>${esc(orderRef(g))}</span><span>Fourchette</span><span>${range(est2.low, est2.high)}</span><span>Délai</span><span>${est2.delaiJours} jours ouvrés</span>${staff ? `<span>Pièce</span><span>${levelLabel(q.level)}</span>` : ''}</div>
      <form class="form" style="padding:0" id="prForm" onsubmit="return false">
        <label class="lbl">Nom et prénom<input class="input" data-c="name" value="${esc(state.pr.client.name || '')}"></label>
        <label class="lbl">E-mail<input class="input" type="email" data-c="email" value="${esc(state.pr.client.email || '')}"></label>
        <label class="lbl">Téléphone<input class="input" type="tel" data-c="phone" value="${esc(state.pr.client.phone || '')}"></label>
        <label class="lbl full">Précisions pour l’artisan<textarea class="input" data-c="notes">${esc(state.pr.notes || '')}</textarea></label>
        ${q.missingPhotos.length ? `<label class="check full"><input type="checkbox" id="prDeposit" ${state.pr.deposit ? 'checked' : ''}> Les photos seront prises au dépôt de la pièce (${q.missingPhotos.length} manquante${q.missingPhotos.length > 1 ? 's' : ''})</label>` : ''}
      </form></div>`;
    body.querySelectorAll('[data-c]').forEach(i =>
      i.addEventListener('input', () => {
        if (i.dataset.c === 'notes') state.pr.notes = i.value;
        else state.pr.client[i.dataset.c] = i.value.trim();
        footer();
      }),
    );
    $('#prDeposit')?.addEventListener('change', e => {
      state.pr.deposit = e.target.checked;
      footer();
    });
  }
  footer();
}
export function footer() {
  const i = steps().indexOf(state.pr.step);
  $('#prPrev').hidden = i === 0;
  const nx = $('#prNext');
  const note = $('#prNote');
  note.className = 'pr-foot-note';
  note.textContent = '';
  if (state.pr.step === 'val') {
    nx.textContent = isClient() ? 'Envoyer à l’atelier' : 'Valider le projet';
    const v = canValidate();
    nx.disabled = !v.ok || !!state.pr.busy;
    if (!v.ok) {
      note.textContent = v.why;
      note.classList.toggle('err', !v.soft);
    }
  } else {
    nx.disabled = false;
    nx.textContent = 'Suivant';
    if (state.pr.step === 'ctl') {
      const nb = checkProject(state.cur).filter(x => x.level === 'block').length;
      if (nb) {
        note.textContent = `${nb} point${nb > 1 ? 's' : ''} bloquant${nb > 1 ? 's' : ''} à corriger dans l’atelier.`;
        note.classList.add('err');
      }
    }
  }
  const q = qualification(state.cur);
  document.querySelector('#prSteps [data-step="prep"]').classList.toggle('done', q.level === 'qualifiee');
  document
    .querySelector('#prSteps [data-step="ctl"]')
    .classList.toggle('done', !checkProject(state.cur).some(x => x.level === 'block'));
}
export const PSTATUS = {
  a_attribuer: 'À attribuer',
  attribue: 'Attribué',
  en_cours: 'En cours',
  controle: 'Contrôle qualité',
  termine: 'Terminé',
  annule: 'Annulé',
};
export async function createProject() {
  /* a guest sends the project to the atelier: an account is needed (the project and the dressing follow) */
  if (!(await requireAccount('Créez un compte gratuit ou connectez-vous pour envoyer votre projet à l’atelier. Votre dressing vous suivra.')))
    return;
  const g = state.cur;
  const est = estimate(g);
  const q = qualification(g);
  const issues = checkProject(g);
  const ann = await annotatedFull(g);
  const thumbC = await composite();
  const sm = document.createElement('canvas');
  const s = 320 / Math.max(thumbC.width, thumbC.height);
  sm.width = Math.round(thumbC.width * s);
  sm.height = Math.round(thumbC.height * s);
  sm.getContext('2d').drawImage(thumbC, 0, 0, sm.width, sm.height);
  const rows = poseRows(g);
  const f = fiche(g);
  const rec = {
    id: newId(),
    ref: orderRef(g),
    status: 'a_attribuer',
    created: Date.now(),
    updated: Date.now(),
    name: g.name,
    dressing: isOwn(g),
    thumb: sm.toDataURL('image/jpeg', 0.85),
    client: { ...state.pr.client },
    notes: state.pr.notes || '',
    deposit: state.pr.deposit,
    estimate: { low: est.low, high: est.high, minutes: est.minutes, delaiJours: est.delaiJours },
    techs: [...new Set(est.items.map(e => e.tech?.id).filter(Boolean))],
    fiche: { ...f, support: supportOf(g) },
    level: q.level,
    toConfirm: q.unknown,
    warnings: issues.filter(x => x.level === 'warn').map(x => x.msg),
    photos: { ...g.photos },
    damages: (g.damages || []).map(d => ({
      type: d.type,
      size: damageSizeText(d, g),
      zone: d.zone,
      ask: !!d.ask,
      covered: damageCovered(d, g),
    })),
    tech: {
      img: ann.toDataURL('image/jpeg', 0.88),
      cal: g.cal ? num1(g.cal.cm) : null,
      rows: rows.map((r, k) => {
        const e = est.items.find(x => x.p === r.p);
        return {
          n: r.i,
          name: dn(r.p.def),
          ref: r.p.def.info?.reference || '',
          tech: e?.tech ? L(e.tech) : '',
          zone: placeLabel(r.p, g),
          pos: r.pos,
          size: r.size,
          angle: r.angle,
          minutes: Math.round(e?.minutes || 0),
          mats: (e?.mats || []).map(x => `${x.m.ref} · ${L(x.m)}${x.m.size ? ' ' + x.m.size : ''} × ${x.qty}`),
        };
      }),
    },
    montage: await montageJSON(),
    artisan: null,
    history: [{ t: Date.now(), status: 'a_attribuer', note: 'Projet validé' }],
  };
  try {
    await DB.put(rec, 'projects');
  } catch (e) {
    toast('Le projet n’a pas pu être envoyé : ' + e.message);
    return;
  }
  g.client = { ...(g.client || {}), ...state.pr.client };
  if (isClient())
    try {
      const { name, email, phone } = state.pr.client;
      localStorage.setItem('encore.client', JSON.stringify({ name, email, phone }));
    } catch (e) {}
  /* with the database the project is at the atelier: nothing else to send */
  if (isClient() && !backend.remote) {
    closeAllModals();
    openSend();
    return;
  }
  g.sent = { ref: rec.ref, sig: sentSig(g) };
  sync();
  closeAllModals();
  if (isClient()) {
    $('#doneRef').textContent = rec.ref;
    $('#donePrice').textContent = range(rec.estimate.low, rec.estimate.high);
    $('#doneMail').textContent = rec.client.email;
    $('#doneImg').src = rec.thumb;
    openModal('#doneModal');
    return;
  }
  toast(`Projet ${rec.ref} validé : ${range(rec.estimate.low, rec.estimate.high)}.`);
  openProjects();
}
export async function annotatedFull(g) {
  const c = await annotated(g);
  const ctx = c.getContext('2d');
  const W = c.width,
    H = c.height;
  for (const dm of g.damages || []) {
    ctx.save();
    ctx.strokeStyle = '#e0301e';
    ctx.lineWidth = Math.max(2, W * 0.003);
    ctx.setLineDash([W * 0.01, W * 0.007]);
    ctx.beginPath();
    ctx.ellipse(dm.x * W, dm.y * H, dm.rx * W, dm.ry * H, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  return c;
}

export function init() {
  $('#doneProjects').addEventListener('click', () => openProjects());
  $('#prSteps').addEventListener('click', e => {
    const b = e.target.closest('[data-step]');
    if (!b || !state.pr) return;
    state.pr.step = b.dataset.step;
    renderProject();
  });
  $('#prPrev').addEventListener('click', () => {
    const i = steps().indexOf(state.pr.step);
    if (i > 0) {
      state.pr.step = steps()[i - 1];
      renderProject();
    }
  });
  $('#prNext').addEventListener('click', async () => {
    const i = steps().indexOf(state.pr.step);
    if (state.pr.step !== 'val') {
      state.pr.step = steps()[i + 1];
      renderProject();
      return;
    }
    if (state.pr.busy) return;
    state.pr.busy = true;
    footer();
    try {
      await createProject();
    } finally {
      state.pr.busy = false;
      if (!$('#projModal').hidden) footer();
    }
  });
  $('#prPng').addEventListener('click', async () => {
    const R = buildRecap(state.cur);
    R.img = state.pr.img || (await composite());
    const c = await recapPNG(R);
    c.toBlob(b => download(`${R.ref}-proposition.png`, b), 'image/png');
  });
  $('#prPrint').addEventListener('click', async () => {
    const R = buildRecap(state.cur);
    const img = state.pr.img || (await composite());
    printDoc(recapDoc(R, img), img.toDataURL('image/png'));
  });
}
