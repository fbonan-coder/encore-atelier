import { state } from '../core/state.js';
import { $ } from '../core/utils.js';

/* ---------- Toast ---------- */
state.tt = null;
export function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(state.tt);
  state.tt = setTimeout(() => (t.hidden = true), 3800);
}
