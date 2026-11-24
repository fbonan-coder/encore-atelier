import { state } from './state.js';

export const $ = s => document.querySelector(s);
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const norm = s => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
export const IMG_EXT = /\.(png|jpe?g|webp|gif|svg|avif|bmp)$/i;
state.LANG = 'fr';
export const DW = { pins: 0.08, parts: 0.15 };

/* ---------- Save / load montage ---------- */
export const slug = t =>
  norm(t)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'montage';

/* ================= Configuration ================= */
export const readURL = f =>
  new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(r.result);
    r.onerror = rej;
    r.readAsDataURL(f);
  });
export const newId = () =>
  crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2);

/* ---------- estimate (fourchette) ---------- */
export const round5 = v => Math.max(0, Math.round(v / 5) * 5);

/* ================= V1 · Interface ================= */
export const ICO = d => `<svg class="i" viewBox="0 0 24 24">${d}</svg>`;

export function init() {
  try {
    state.LANG = localStorage.getItem('encore.lang') || 'fr';
  } catch (e) {}
}
