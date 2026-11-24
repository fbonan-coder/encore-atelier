import { setStep } from '../ai/tryon.js';
import { applyMode, shopLine } from '../commerce/catalogue.js';
import { $ } from '../core/utils.js';
import { sync } from '../editor/dock.js';

/* ---------- Theme ---------- */
export function setTheme(t, save = true) {
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  else document.documentElement.removeAttribute('data-theme');
  document
    .querySelectorAll('[data-theme-set]')
    .forEach(b => b.setAttribute('aria-pressed', String(b.dataset.themeSet === t)));
  if (save) {
    try {
      localStorage.setItem('encore.theme', t);
    } catch (e) {}
  } /* light by default: 'auto' is saved too */
}
export const THEME_ICONS = {
  auto: ['<rect x="3" y="4" width="18" height="12" rx="2"/><path d="M8 20h8M12 16v4"/>', 'Thème automatique'],
  light: [
    '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    'Thème clair',
  ],
  dark: ['<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>', 'Thème sombre'],
};
export const curTheme = () => document.documentElement.getAttribute('data-theme') || 'auto';
export function themeBtn() {
  const [d, t] = THEME_ICONS[curTheme()];
  const b = $('#btnTheme');
  b.querySelector('svg').innerHTML = d;
  b.querySelector('.tip').textContent = t + ' · cliquer pour changer';
  b.setAttribute('aria-label', t);
}

export function init() {
  document.querySelectorAll('[data-theme-set]').forEach(b =>
    b.addEventListener('click', () => {
      setTheme(b.dataset.themeSet);
      themeBtn();
    }),
  );
  $('#btnTheme').addEventListener('click', () => {
    const order = ['auto', 'light', 'dark'];
    setTheme(order[(order.indexOf(curTheme()) + 1) % 3]);
    themeBtn();
  });
  setTheme(document.documentElement.getAttribute('data-theme') || 'auto', false);
  themeBtn();
  shopLine();
  applyMode();
  setStep(1);
  sync();
}
