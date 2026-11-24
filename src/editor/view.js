import { state } from '../core/state.js';
import { calClick } from '../commerce/calibration.js';
import { canvas, layer, stage } from '../core/dom.js';
import { $, clamp } from '../core/utils.js';
import { sync } from './dock.js';
import { maskStroke } from './mask.js';
import { place, select } from './pieces.js';
import { schedulePreview } from './realistic.js';
import { drawDamage } from '../project/damage.js';

/* ---------- View: pan & zoom ---------- */
state.view = { x: 0, y: 0, z: 1 };
state.spaceDown = false;
export function applyView() {
  stage.style.transform = `translate(${state.view.x}px,${state.view.y}px) scale(${state.view.z})`;
  stage.style.setProperty('--z', state.view.z);
  $('#zVal').textContent = Math.round(state.view.z * 100) + ' %';
  if (state.cur) state.cur.view = { ...state.view };
  if (state.cur) schedulePreview();
}
export function zoomAt(px, py, nz) {
  nz = clamp(nz, 0.25, 8);
  if (nz === state.view.z) return;
  const R = stage.getBoundingClientRect();
  const cx = R.left + R.width / 2 - state.view.x,
    cy = R.top + R.height / 2 - state.view.y,
    k = nz / state.view.z;
  state.view.x = px - cx - k * (px - cx - state.view.x);
  state.view.y = py - cy - k * (py - cy - state.view.y);
  state.view.z = nz;
  applyView();
}
export function zoomCenter(f) {
  const R = canvas.getBoundingClientRect();
  zoomAt(R.left + R.width / 2, R.top + R.height / 2, state.view.z * f);
}
export function resetView() {
  state.view = { x: 0, y: 0, z: 1 };
  applyView();
}
export const typing = t => /INPUT|TEXTAREA|SELECT/.test(t.tagName);

export function init() {
  $('#zIn').addEventListener('click', () => zoomCenter(1.25));
  $('#zOut').addEventListener('click', () => zoomCenter(1 / 1.25));
  $('#zVal').addEventListener('click', resetView);
  canvas.addEventListener(
    'wheel',
    e => {
      if (stage.hidden || e.target.closest('.canvas-top,.dock,.empty')) return;
      e.preventDefault();
      if (e.altKey && state.sel) {
        state.sel.w = clamp(state.sel.w * (e.deltaY < 0 ? 1.06 : 1 / 1.06), 0.02, 0.8);
        place(state.sel);
        sync();
        return;
      }
      const d = e.deltaMode === 1 ? e.deltaY * 33 : e.deltaY;
      zoomAt(e.clientX, e.clientY, state.view.z * Math.exp(-d * (e.ctrlKey ? 0.01 : 0.0015)));
    },
    { passive: false },
  );
  canvas.addEventListener('dblclick', e => {
    if (!stage.hidden && (e.target === canvas || e.target === stage || e.target === layer)) resetView();
  });
  canvas.addEventListener('pointerdown', e => {
    if (stage.hidden || e.target.closest('.canvas-top,.dock,.empty,.cal-banner')) return;
    if (state.dmgMode) {
      if (e.button === 0 && !state.spaceDown && !e.target.closest('.dmg span')) {
        const R = stage.getBoundingClientRect();
        if (e.clientX >= R.left && e.clientX <= R.right && e.clientY >= R.top && e.clientY <= R.bottom) {
          e.preventDefault();
          drawDamage(e);
          return;
        }
      }
      if (!state.spaceDown && e.button !== 1) return;
    }
    if (state.maskEdit) {
      if (e.button === 0 && !state.spaceDown) {
        const R = stage.getBoundingClientRect();
        if (
          e.clientX >= R.left - 60 &&
          e.clientX <= R.right + 60 &&
          e.clientY >= R.top - 60 &&
          e.clientY <= R.bottom + 60
        ) {
          e.preventDefault();
          maskStroke(e);
          return;
        }
      }
      if (!state.spaceDown && e.button !== 1) return;
    }
    if (state.cal) {
      if (state.cal.step < 3 && e.button === 0 && !state.spaceDown) {
        const R = stage.getBoundingClientRect();
        if (e.clientX >= R.left && e.clientX <= R.right && e.clientY >= R.top && e.clientY <= R.bottom) {
          e.preventDefault();
          calClick(e);
          return;
        }
      }
      if (!state.spaceDown && e.button !== 1) return;
    }
    const onEmpty = e.target === canvas || e.target === stage || e.target === layer;
    if (!(onEmpty || state.spaceDown || e.button === 1)) return;
    if (e.button !== 0 && e.button !== 1) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const sx = e.clientX,
      sy = e.clientY,
      vx = state.view.x,
      vy = state.view.y;
    let moved = false;
    const move = ev => {
      const dx = ev.clientX - sx,
        dy = ev.clientY - sy;
      if (!moved && Math.hypot(dx, dy) > 3) {
        moved = true;
        canvas.classList.add('panning');
      }
      if (moved) {
        state.view.x = vx + dx;
        state.view.y = vy + dy;
        applyView();
      }
    };
    const up = () => {
      canvas.removeEventListener('pointermove', move);
      canvas.removeEventListener('pointerup', up);
      canvas.removeEventListener('pointercancel', up);
      canvas.classList.remove('panning');
      if (!moved && onEmpty) select(null);
    };
    canvas.addEventListener('pointermove', move);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);
  });
  document.addEventListener('keydown', e => {
    if (e.code === 'Space' && !typing(e.target) && $('#modal').hidden) {
      if (!state.spaceDown) {
        state.spaceDown = true;
        canvas.classList.add('can-pan');
      }
      e.preventDefault();
    }
  });
  document.addEventListener('keyup', e => {
    if (e.code === 'Space') {
      state.spaceDown = false;
      canvas.classList.remove('can-pan');
    }
  });
  window.addEventListener('blur', () => {
    state.spaceDown = false;
    canvas.classList.remove('can-pan');
  });
}
