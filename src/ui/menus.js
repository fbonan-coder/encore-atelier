import { toggleSettings } from '../ai/settings.js';
import { openSend } from '../commerce/send.js';
import { $ } from '../core/utils.js';
import { renderStrip } from '../dressing/dressing.js';

/* ---------- Menus ---------- */
export function closeMenus() {
  document.querySelectorAll('.menu,.gpanel').forEach(m => (m.hidden = true));
  document.querySelectorAll('[data-menu],#gPick').forEach(b => b.setAttribute('aria-expanded', 'false'));
}

export function init() {
  document.querySelectorAll('[data-menu]').forEach(b =>
    b.addEventListener('click', e => {
      e.stopPropagation();
      const m = document.getElementById(b.dataset.menu);
      const open = m.hidden;
      closeMenus();
      toggleSettings(false);
      m.hidden = !open;
      b.setAttribute('aria-expanded', String(open));
      if (open) m.querySelector('button:not(:disabled)')?.focus();
    }),
  );
  document.querySelectorAll('.menu').forEach(m =>
    m.addEventListener('click', e => {
      if (e.target.closest('button')) closeMenus();
    }),
  );
  $('#gPick').addEventListener('click', e => {
    e.stopPropagation();
    const open = $('#gPanel').hidden;
    closeMenus();
    toggleSettings(false);
    $('#gPanel').hidden = !open;
    $('#gPick').setAttribute('aria-expanded', String(open));
    if (open) renderStrip();
  });
  $('#garments').addEventListener('click', e => {
    const t = e.target.closest('.g-thumb');
    if (t && !e.target.closest('.g-del')) setTimeout(closeMenus, 0);
  });
  document.addEventListener('pointerdown', e => {
    if (!e.target.closest('.mwrap,.gwrap')) closeMenus();
  });
  document.addEventListener(
    'keydown',
    e => {
      if (e.key === 'Escape' && [...document.querySelectorAll('.menu,.gpanel')].some(m => !m.hidden)) {
        closeMenus();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  $('#btnSend2').addEventListener('click', () => openSend());
  $('#btnDressAdd').addEventListener('click', () => $('#dressFiles').click());
}
