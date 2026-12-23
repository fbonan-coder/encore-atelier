import { state } from '../core/state.js';
import { persistAI } from '../ai/ai-library.js';
import { toggleSettings } from '../ai/settings.js';
import { calInfo, endCal, pieceGeom } from '../commerce/calibration.js';
import { money, num1 } from '../commerce/catalogue.js';
import { closeAllModals } from '../commerce/documents.js';
import { els, stage } from '../core/dom.js';
import { $, clamp } from '../core/utils.js';
import { dn } from '../domain/referentiel.js';
import { addPiece, place, removePiece, select } from './pieces.js';
import { schedulePreview, updateOff } from './realistic.js';
import { resetView, zoomCenter } from './view.js';
import { knockout } from './white-bg.js';
import { updateBadge } from '../library/loader.js';
import { v1Sync } from '../project/ui-common.js';
import { scheduleDraft } from '../montage/draft.js';
import { track } from './history.js';
import { toast } from '../ui/toast.js';

/* ---------- Dock ---------- */
export const size = $('#size'),
  rot = $('#rot');
export function sync() {
  const n = state.pieces.length;
  $('#dockIdle').hidden = !!state.sel;
  $('#dockSel').hidden = !state.sel;
  if (state.sel) {
    $('#selName').textContent = dn(state.sel.def);
    size.value = (state.sel.w * 100).toFixed(1);
    rot.value = state.sel.r;
    $('#sizeOut').textContent = Math.round(state.sel.w * 100) + ' %';
    $('#rotOut').textContent = state.sel.r + '°';
  }
  updateBadge(state.cur);
  $('#btnSave').disabled = !state.cur;
  const offN = updateOff() || 0;
  $('#btnMask').classList.toggle('on', !!state.cur?.mask);
  $('#maskTip').textContent = state.cur?.mask
    ? 'Contour du vêtement · ' +
      (state.cur.mask.method === 'ai'
        ? 'détecté par l’IA'
        : state.cur.mask.method === 'edited'
          ? 'retouché'
          : 'détecté')
    : 'Contour du vêtement';
  const meta = [];
  if (state.sel) {
    const i = state.sel.def.info;
    if (i?.reference) meta.push(i.reference);
    if (i?.prix != null) meta.push(money(i.prix));
    if (state.cur && calInfo(state.cur) && state.sel.def.ar) {
      const gm = pieceGeom(state.sel, state.cur);
      meta.push(num1(gm.wcm) + ' × ' + num1(gm.hcm) + ' cm');
    }
  }
  if (state.sel?.off)
    meta.unshift(state.sel.def.cat === 'pins' ? '⚠ point d’attache hors du vêtement' : '⚠ hors du vêtement');
  $('#selMeta').textContent = meta.join(' · ');
  $('#selMeta').hidden = !meta.length;
  schedulePreview();
  $('#btnReal').hidden = !(state.sel && state.sel.def.info?.largeur && state.cur && calInfo(state.cur));
  $('#calLbl').textContent = state.cur?.cal
    ? 'Étalonné · ' + num1(state.cur.cal.cm) + ' cm (cliquer pour refaire)'
    : 'Étalonner le vêtement';
  $('#btnCal').classList.toggle('on', !!state.cur?.cal);
  if (state.cur) {
    if ($('#gPickImg').getAttribute('src') !== state.cur.src) $('#gPickImg').src = state.cur.src;
    $('#gPickImg').hidden = false;
    $('#gPickKick').textContent = state.cur.dressing ? 'Mon dressing' : 'Boutique';
    $('#gPickName').textContent = state.cur.name;
    $('#gPickSub').textContent =
      (n ? n + ' élément' + (n > 1 ? 's' : '') + ' posé' + (n > 1 ? 's' : '') : 'aucun élément posé') +
      (state.cur.cal ? ' · étalonné' : '');
    $('#gLinks').hidden = false;
  } else {
    $('#gPickImg').hidden = true;
    $('#gPickKick').textContent = 'Vêtement';
    $('#gPickName').textContent = 'Choisir un vêtement';
    $('#gPickSub').textContent = '';
    $('#gLinks').hidden = true;
  }
  v1Sync();
  track();
  scheduleDraft();
}

export function init() {
  size.addEventListener('input', () => {
    if (!state.sel) return;
    state.sel.w = size.value / 100;
    place(state.sel);
    sync();
  });
  rot.addEventListener('input', () => {
    if (!state.sel) return;
    state.sel.r = +rot.value;
    place(state.sel);
    sync();
  });
  /* phone: bigger / smaller buttons instead of the slider */
  const step = k => {
    if (!state.sel) return;
    state.sel.w = clamp(state.sel.w * k, 0.02, 0.8);
    place(state.sel);
    sync();
  };
  $('#mSizeDn').addEventListener('click', () => step(1 / 1.15));
  $('#mSizeUp').addEventListener('click', () => step(1.15));
  $('#btnFront').addEventListener('click', () => {
    if (state.sel) {
      state.sel.z = ++state.zTop;
      place(state.sel);
      sync();
    }
  });
  $('#btnDup').addEventListener('click', () => {
    if (state.sel) {
      const s = state.sel;
      addPiece(s.def, s.x + 0.04, s.y + 0.04, { w: s.w, r: s.r });
    }
  });
  $('#btnDel').addEventListener('click', () => {
    if (state.sel) removePiece(state.sel);
  });
  $('#btnCut').addEventListener('click', async () => {
    if (!state.sel) return;
    const def = state.sel.def,
      btn = $('#btnCut');
    btn.disabled = true;
    try {
      const out = await knockout(def.src);
      def.src = out;
      def.cut = true;
      if (def.ai) persistAI();
      if (def.tile) def.tile.querySelector('img').src = out;
      for (const p of state.pieces) {
        if (p.def === def) els.get(p.id)?.querySelector('img') && (els.get(p.id).querySelector('img').src = out);
      }
      toast('Fond blanc retiré pour « ' + def.name + ' ».');
    } catch (err) {
      toast('Impossible de traiter cette image.');
    } finally {
      btn.disabled = false;
    }
  });
  document.addEventListener('keydown', e => {
    if ([...document.querySelectorAll('.modal')].some(m => !m.hidden)) {
      if (e.key === 'Escape') closeAllModals();
      return;
    }
    if (state.cal) {
      if (e.key === 'Escape') endCal();
      return;
    }
    if (e.key === 'Escape' && !$('#settings').hidden) {
      toggleSettings(false);
      return;
    }
    if (/INPUT|TEXTAREA|SELECT/.test(e.target.tagName)) return;
    if (!stage.hidden && !e.ctrlKey && !e.metaKey) {
      if (e.key === '+' || e.key === '=') {
        e.preventDefault();
        zoomCenter(1.25);
        return;
      }
      if (e.key === '-' || e.key === '_') {
        e.preventDefault();
        zoomCenter(1 / 1.25);
        return;
      }
      if (e.key === '0') {
        e.preventDefault();
        resetView();
        return;
      }
    }
    if (!state.sel) return;
    const st = e.shiftKey ? 0.02 : 0.004;
    if (e.key === 'Delete' || e.key === 'Backspace') {
      e.preventDefault();
      removePiece(state.sel);
    } else if (e.key === 'Escape') {
      select(null);
    } else if (e.key.startsWith('Arrow')) {
      e.preventDefault();
      if (e.key === 'ArrowLeft') state.sel.x -= st;
      if (e.key === 'ArrowRight') state.sel.x += st;
      if (e.key === 'ArrowUp') state.sel.y -= st;
      if (e.key === 'ArrowDown') state.sel.y += st;
      state.sel.x = clamp(state.sel.x, 0, 1);
      state.sel.y = clamp(state.sel.y, 0, 1);
      place(state.sel);
      sync();
    }
  });
}
