import { state } from '../core/state.js';
import { calInfo, endCal, ensureAr } from '../commerce/calibration.js';
import { isClient, num1 } from '../commerce/catalogue.js';
import { closeAllModals, esc, openModal } from '../commerce/documents.js';
import { canvas, stage } from '../core/dom.js';
import { $, clamp } from '../core/utils.js';
import { fiche, supportOf } from '../domain/fiche.js';
import { DAMAGE_FR, L, ZONE_FR, designDefaults, dn, newKey, techById } from '../domain/referentiel.js';
import { damageCovered } from '../domain/rules.js';
import { sync } from '../editor/dock.js';
import { endMaskEdit } from '../editor/mask.js';
import { addPiece, select } from '../editor/pieces.js';
import { saveDressingMeta } from './fiche-ui.js';
import { zoneOptions } from './ui-common.js';
import { toast } from '../ui/toast.js';

/* ---------- Accidents ---------- */
state.dmgMode = null;
export function renderDamages() {
  const L = $('#dmgLayer');
  if (!L) return;
  L.innerHTML = '';
  if (!state.cur) return;
  for (const dm of state.cur.damages || []) {
    const ok = damageCovered(dm, state.cur);
    const el = document.createElement('div');
    el.className = 'dmg' + (ok ? ' ok' : '');
    el.style.left = dm.x * 100 + '%';
    el.style.top = dm.y * 100 + '%';
    el.style.width = dm.rx * 200 + '%';
    el.style.height = dm.ry * 200 + '%';
    const s = document.createElement('span');
    s.textContent = DAMAGE_FR[dm.type] + (ok ? ' · couvert' : ' · à couvrir');
    s.title = 'Voir les réparations proposées';
    s.addEventListener('pointerdown', ev => ev.stopPropagation());
    s.addEventListener('click', ev => {
      ev.stopPropagation();
      openSuggest(dm);
    });
    el.appendChild(s);
    L.appendChild(el);
  }
}
export function dmgBanner() {
  const b = $('#dmgBanner');
  if (!state.dmgMode) {
    b.hidden = true;
    canvas.classList.remove('damaging');
    return;
  }
  b.hidden = false;
  canvas.classList.add('damaging');
  b.innerHTML = `<span class="n">Accident</span><span>Entourez la zone abîmée sur la photo</span>
    <span class="seg2">${Object.keys(DAMAGE_FR)
      .map(
        k => `<button type="button" data-dt="${k}" aria-pressed="${state.dmgMode.type === k}">${DAMAGE_FR[k]}</button>`,
      )
      .join('')}</span>
    <label style="display:inline-flex;align-items:center;gap:6px;font-size:12.5px">Zone <select data-dz style="height:28px;border-radius:7px;border:0">${zoneOptions(state.dmgMode.zone)}</select></label>
    <button type="button" data-dm="cancel">Annuler</button>`;
}
export function startDamage() {
  if (!state.cur) {
    toast('Choisissez d’abord un vêtement.');
    return;
  }
  if (state.maskEdit) endMaskEdit();
  if (state.cal) endCal();
  closeAllModals();
  select(null);
  fiche(state.cur);
  state.dmgMode = { type: 'trou', zone: 'plat' };
  dmgBanner();
}
export function endDamage() {
  state.dmgMode = null;
  dmgBanner();
  $('.dmg-draft')?.remove();
}
export function drawDamage(e) {
  const R = stage.getBoundingClientRect();
  const fx = ev => clamp((ev.clientX - R.left) / R.width, 0, 1),
    fy = ev => clamp((ev.clientY - R.top) / R.height, 0, 1);
  const x0 = fx(e),
    y0 = fy(e);
  const dr = document.createElement('div');
  dr.className = 'dmg-draft';
  stage.appendChild(dr);
  canvas.setPointerCapture(e.pointerId);
  let x1 = x0,
    y1 = y0;
  const upd = () => {
    dr.style.left = Math.min(x0, x1) * 100 + '%';
    dr.style.top = Math.min(y0, y1) * 100 + '%';
    dr.style.width = Math.abs(x1 - x0) * 100 + '%';
    dr.style.height = Math.abs(y1 - y0) * 100 + '%';
  };
  const move = ev => {
    x1 = fx(ev);
    y1 = fy(ev);
    upd();
  };
  const up = () => {
    canvas.removeEventListener('pointermove', move);
    canvas.removeEventListener('pointerup', up);
    dr.remove();
    let rx = Math.abs(x1 - x0) / 2,
      ry = Math.abs(y1 - y0) / 2;
    const cx = (x0 + x1) / 2,
      cy = (y0 + y1) / 2;
    if (rx < 0.012 && ry < 0.012) {
      rx = 0.03;
      ry = (0.03 * state.cur.w) / state.cur.h;
    }
    rx = Math.max(rx, 0.008);
    ry = Math.max(ry, 0.008);
    const dm = { id: newKey('d'), x: cx, y: cy, rx, ry, type: state.dmgMode.type, zone: state.dmgMode.zone };
    fiche(state.cur);
    state.cur.damages.push(dm);
    endDamage();
    saveDressingMeta(state.cur);
    sync();
    openSuggest(dm);
  };
  canvas.addEventListener('pointermove', move);
  canvas.addEventListener('pointerup', up);
}
export function damageSizeText(dm, g) {
  const ci = calInfo(g);
  if (!ci) return `${num1(dm.rx * 200)} % × ${num1(dm.ry * 200)} % de la photo`;
  return `${num1(dm.rx * 2 * g.w * ci.s)} × ${num1(dm.ry * 2 * g.h * ci.s)} cm`;
}
export function suggestFor(dm, g) {
  const sup = supportOf(g),
    ci = calInfo(g);
  const needPx = Math.max(dm.rx * 2 * g.w, dm.ry * 2 * g.h) * 1.25,
    needCm = ci ? needPx * ci.s : null;
  const unis = new Set(g.pieces.flatMap(p => p.def.info?.univers || []));
  const out = [];
  for (const d of [...state.lib.parts, ...state.lib.pins]) {
    if (d.hidden) continue;
    designDefaults(d);
    const i = d.info;
    if (isClient() && !i.valide) continue;
    const t = techById(i.technique);
    if (!t || !(t.repairs || []).includes(dm.type)) continue;
    if (sup && !t.supports.includes(sup)) continue;
    if (i.zones?.length && !i.zones.includes(dm.zone || 'plat')) continue;
    if (needCm && i.largeur && i.largeur * 1.5 < needCm) continue;
    const same = (i.univers || []).some(u => unis.has(u));
    out.push({
      d,
      t,
      score: (i.valide ? 4 : 0) + (same ? 2 : 0) + (i.largeur && needCm && i.largeur >= needCm ? 1 : 0),
    });
  }
  return out.sort((a, b) => b.score - a.score).slice(0, 12);
}
export function openSuggest(dm) {
  const g = state.cur;
  const list = suggestFor(dm, g);
  $('#sgSub').textContent = `${DAMAGE_FR[dm.type]} · ${damageSizeText(dm, g)} · ${ZONE_FR[dm.zone || 'plat']}`;
  const body = $('#sgBody');
  if (!list.length) {
    body.innerHTML = `<div class="sg-empty"><p style="margin:0">Aucune réparation de la bibliothèque ne convient à cet accident (taille, zone ou matière). Un artisan Encore proposera une solution sur mesure.</p>
    <div style="display:flex;gap:8px"><button class="btn primary" data-sg="ask" type="button">Demander l’avis d’un artisan</button><button class="btn" data-sg="del" type="button">Retirer cet accident</button></div></div>`;
  } else
    body.innerHTML =
      list
        .map(
          (s, k) =>
            `<div class="sg-card"><div class="im"><img alt=""></div><b>${esc(dn(s.d))}</b><small>${esc(L(s.t))}${s.d.info.valide ? '' : ' · brouillon'}</small><button class="btn primary" data-sg="use" data-k="${k}" type="button">Couvrir avec ce design</button></div>`,
        )
        .join('') +
      `<div class="sg-empty" style="grid-column:1/-1"><button class="btn" data-sg="del" type="button">Retirer cet accident</button></div>`;
  body.querySelectorAll('.sg-card img').forEach((im, k) => (im.src = list[k].d.src));
  body.onclick = e => {
    const b = e.target.closest('[data-sg]');
    if (!b) return;
    if (b.dataset.sg === 'del') {
      g.damages = g.damages.filter(x => x !== dm);
      closeAllModals();
      saveDressingMeta(g);
      sync();
      toast('Accident retiré.');
      return;
    }
    if (b.dataset.sg === 'ask') {
      dm.ask = true;
      closeAllModals();
      saveDressingMeta(g);
      toast('Demande notée : elle figurera dans le projet pour l’artisan.');
      sync();
      return;
    }
    if (b.dataset.sg === 'use') coverDamage(dm, list[+b.dataset.k].d);
  };
  openModal('#suggestModal');
}
export async function coverDamage(dm, d) {
  const g = state.cur;
  await ensureAr(d);
  const ar = d.ar || 1;
  const ci = calInfo(g);
  const needW = dm.rx * 2 * g.w * 1.3,
    needH = dm.ry * 2 * g.h * 1.3;
  let wpx = Math.max(needW, needH * ar);
  if (ci && d.info?.largeur) {
    const ref = d.info.largeur / ci.s;
    if (ref >= wpx) wpx = ref;
  }
  const p = addPiece(d, dm.x, dm.y, { w: clamp(wpx / g.w, 0.02, 0.8), r: 0, zone: dm.zone || 'plat' });
  if (p) p.repairs = dm.id;
  closeAllModals();
  sync();
  toast(damageCovered(dm, g) ? 'Accident couvert.' : 'Agrandissez légèrement l’élément pour couvrir tout l’accident.');
}

export function init() {
  $('#dmgBanner').addEventListener('click', e => {
    const t = e.target.closest('[data-dt]');
    if (t) {
      state.dmgMode.type = t.dataset.dt;
      dmgBanner();
    }
    if (e.target.closest('[data-dm="cancel"]')) endDamage();
  });
  $('#dmgBanner').addEventListener('change', e => {
    if (e.target.matches('[data-dz]')) state.dmgMode.zone = e.target.value;
  });
}
