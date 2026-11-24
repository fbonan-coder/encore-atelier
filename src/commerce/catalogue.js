import { state } from '../core/state.js';
import { key, toggleSettings } from '../ai/settings.js';
import { $, norm } from '../core/utils.js';
import { backend, isStaff } from '../services/backend.js';
import { toast } from '../ui/toast.js';

/* ================= Commerce ================= */
state.catalogue = [];
export const SHOP0 = {
  nom: '',
  email: '',
  telephone: '',
  adresse: '',
  site: '',
  devise: 'EUR',
  tarif_pose_defaut: null,
  delai_pose_defaut_min: null,
  delai_fabrication_jours: null,
  mode: '',
};
state.shop = { ...SHOP0 };
export function parseNum(v) {
  if (v == null) return null;
  const s = String(v)
    .trim()
    .replace(/[\s €$£]/g, '')
    .replace(',', '.');
  if (s === '') return null;
  const n = parseFloat(s);
  return Number.isFinite(n) ? n : null;
}
export function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const cnt = ch => first.split(ch).length - 1;
  const d = cnt(';') >= cnt(',') && cnt(';') > 0 ? ';' : cnt('\t') > cnt(',') ? '\t' : ',';
  const rows = [];
  let row = [],
    f = '',
    q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          f += '"';
          i++;
        } else q = false;
      } else f += c;
    } else if (c === '"') q = true;
    else if (c === d) {
      row.push(f);
      f = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(f);
      rows.push(row);
      row = [];
      f = '';
    } else f += c;
  }
  if (f !== '' || row.length) {
    row.push(f);
    rows.push(row);
  }
  return rows.filter(r => r.some(x => x.trim() !== ''));
}
export const money = n => {
  if (n == null) return '—';
  try {
    return new Intl.NumberFormat(state.LANG === 'en' ? 'en-GB' : 'fr-FR', {
      style: 'currency',
      currency: state.shop.devise || 'EUR',
    }).format(n);
  } catch (e) {
    return n.toFixed(2) + ' ' + (state.shop.devise || '');
  }
};
export const num1 = n =>
  n == null
    ? '—'
    : n.toLocaleString(state.LANG === 'en' ? 'en-GB' : 'fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
export const duration = m => {
  if (!m) return '—';
  m = Math.round(m);
  const h = Math.floor(m / 60),
    r = m % 60;
  return h ? `${h} h${r ? ' ' + String(r).padStart(2, '0') : ''}` : `${r} min`;
};
export function tileMeta(def) {
  const i = def.info;
  if (!i) return '';
  const parts = [];
  if (i.prix != null) parts.push(money(i.prix));
  if (i.stock != null && i.stock <= 0) parts.push('<span class="out">Épuisé</span>');
  else if (i.stock != null && i.stock <= 3) parts.push(`${i.stock} en stock`);
  return parts.join(' · ');
}
export function shopLine() {
  const el = $('#shopInfo');
  if (!el) return;
  el.textContent =
    state.shop.nom || state.shop.email
      ? [state.shop.nom, state.shop.email, state.shop.telephone].filter(Boolean).join(' · ')
      : 'Coordonnées de la boutique à renseigner dans l’administration.';
  const n = state.lib.garments.length + state.lib.pins.length + state.lib.parts.length;
  $('#catInfo').textContent = n ? `${n} article${n > 1 ? 's' : ''} au catalogue` : 'Catalogue vide.';
}

/* ---------- Templates ---------- */
export function download(name, blobOrUrl) {
  const url = typeof blobOrUrl === 'string' ? blobOrUrl : URL.createObjectURL(blobOrUrl);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  if (typeof blobOrUrl !== 'string') setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export function csvCell(v) {
  v = v == null ? '' : String(v);
  return /[";\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
}

/* ---------- Client mode ---------- */
/* With accounts, a client account is always in client mode; staff can preview it with #client. */
export const isClient = () =>
  (backend.remote && !isStaff()) ||
  (location.hash !== '#atelier' && (location.hash === '#client' || state.shop.mode === 'client'));
export function applyMode() {
  const on = isClient();
  document.body.classList.toggle('client', on);
  $('#btnOk').hidden = on && !key();
  if (on) toggleSettings(false);
}

export function init() {
  try {
    const e = localStorage.getItem('encore.shopEmail');
    if (e) state.shop.email = e;
  } catch (err) {}
  window.addEventListener('hashchange', applyMode);
  $('#btnClientPreview').addEventListener('click', () => {
    location.hash = 'client';
    applyMode();
    toast('Mode client activé. Retirez #client de l’adresse pour revenir au mode atelier.');
  });
}
