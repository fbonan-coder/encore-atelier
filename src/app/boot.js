import { state } from '../core/state.js';
import { calInfo } from '../commerce/calibration.js';
import { isClient } from '../commerce/catalogue.js';
import { closeAllModals, esc, openModal } from '../commerce/documents.js';
import { els } from '../core/dom.js';
import { $ } from '../core/utils.js';
import { L, colorFamily, dn, forbiddenIn, techById, uniById } from '../domain/referentiel.js';
import { beads, mending } from '../embroidery/stitches.js';
import { showFaceOf } from '../garment/back.js';
import { empAvailable, empXY, empsFor, moveTo, spotOf } from '../domain/emplacements.js';
import { damageCovered } from '../domain/rules.js';
import { addDressingFiles } from '../dressing/dressing.js';
import { sync } from '../editor/dock.js';
import { startMaskEdit } from '../editor/mask.js';
import { addPiece, place } from '../editor/pieces.js';
import { createEmbroidery } from '../embroidery/embroidery.js';
import { createDraw } from '../embroidery/draw.js';
import { isOwn } from '../domain/fiche.js';
import { analyzeGarment, setType, typeOptions } from '../garment/analyze.js';
import { createGuide } from '../guide/guide.js';
import { setLang } from '../i18n/i18n.js';
import { showGarment } from '../library/loader.js';
import { applyFilter } from '../library/palettes.js';
import { endDamage, openSuggest, startDamage } from '../project/damage.js';
import { openProject } from '../project/project.js';
import { toast } from '../ui/toast.js';
import { openConfig } from '../config/tables.js';

export function init() {
  state.guide = createGuide({
    $,
    cur: () => state.cur,
    lib: () => state.lib,
    dressing: () => state.dressing,
    pieces: () => (state.cur ? state.cur.pieces : []),
    REF: () => state.REF,
    damageCovered,
    dmgActive: () => !!state.dmgMode,
    startDamage,
    endDamage,
    openSuggest,
    startMaskEdit,
    openProject,
    openModal,
    closeAllModals,
    applyFilter,
    showGarment,
    esc,
    L,
    addPhoto: f => addDressingFiles([f], { show: true }),
    /* right column: show a tab, or the embroidery panel in text or motif mode */
    setTab: k => state.rtabs?.set(k),
    mendOver: dm => {
      state.rtabs?.set('emb');
      state.emb?.setMode('rep');
      state.emb?.open(true);
      state.emb?.target(dm);
    },
    insp: () => state.REF.inspirations || [],
    beadCount: () => state.REF.matieres.filter(m => ['perle', 'sequin'].includes(m.family) && m.status !== 'hors').length,
    showEmb: m => {
      /* text, motif, beads or visible mending */
      state.rtabs?.set('emb');
      state.emb?.setMode(m);
      state.emb?.open(true);
    },
    analyze: g => analyzeGarment(g),
    askType: g => !!g && isOwn(g),
    typeOptions,
    setType,
    openDirectory: () => openConfig(),
    prefGet: k => {
      try {
        return localStorage.getItem('encore.' + k);
      } catch (e) {
        return null;
      }
    },
    prefSet: (k, v) => {
      try {
        localStorage.setItem('encore.' + k, v);
      } catch (e) {}
    },
  });
  state.guide.init();
  state.emb = createEmbroidery({
    $,
    draw: createDraw({ closeAllModals }),
    cur: () => state.cur,
    sel: () => state.sel,
    REF: () => state.REF,
    lang: () => state.LANG,
    calInfo,
    colorFamily,
    toast,
    esc,
    dn,
    emps: g => empsFor(g),
    empXY,
    empAvailable,
    spotOf,
    moveTo: (p, g, e) => {
      const ok = moveTo(p, g, e);
      if (ok) showFaceOf(e);
      return ok;
    },
    forbidden: t => forbiddenIn(t),
    uniName: id => (id ? L(uniById(id)) : ''),
    /* motifs: pieces of the catalogue whose technique is embroidery or beading (the same silhouettes can be
       embroidered in thread or covered with beads) */
    motifs: () =>
      state.lib.parts.filter(
        d =>
          !d.hidden &&
          ['broderie', 'perlage'].includes(d.info?.technique) &&
          !(isClient() && d.info?.valide === false),
      ),
    /* shapes for beading: embroidery motifs and pieces whose technique is beading */
    shapes: () =>
      state.lib.parts.filter(
        d =>
          !d.hidden &&
          ['broderie', 'perlage'].includes(d.info?.technique) &&
          !(isClient() && d.info?.valide === false),
      ),
    findDef: id => state.lib.parts.find(d => d.id === id),
    tech: id => techById(id),
    beads,
    mending,
    addPiece: (d, x, y, e) => addPiece(d, x, y, e),
    refreshPiece: p => {
      p.def.v = (p.def.v || 0) + 1;
      const el = els.get(p.id);
      if (el) {
        el.querySelector('img').src = p.def.src;
        el.setAttribute('aria-label', p.def.name);
      }
      place(p);
      sync();
    },
  });
  state.emb.init();

  /* ---------- Tabs of the right column: Broderie · Pièces · Broches · IA ---------- */

  /* ---------- Resizable right column (width kept in this browser) ---------- */
  (() => {
    const work = $('.work'),
      panel = $('.panel.right');
    if (!work || !panel) return;
    const MIN = 260,
      maxW = () => Math.round(window.innerWidth * 0.6);
    const clampW = w => Math.max(MIN, Math.min(maxW(), Math.round(w)));
    const apply = w => {
      work.style.setProperty('--rcol', w + 'px');
      place();
    };
    const grip = document.createElement('div');
    grip.className = 'rcol-grip';
    grip.tabIndex = 0;
    grip.setAttribute('role', 'separator');
    grip.setAttribute('aria-orientation', 'vertical');
    grip.setAttribute('aria-label', 'Largeur de la colonne de droite');
    grip.title = 'Glisser pour redimensionner · double-clic pour revenir à la largeur d’origine';
    document.body.appendChild(grip);
    function place() {
      const r = panel.getBoundingClientRect();
      grip.style.left = r.left + 'px';
      grip.style.top = r.top + 'px';
      grip.style.height = r.height + 'px';
      grip.style.bottom = 'auto';
      grip.setAttribute('aria-valuenow', String(Math.round(r.width)));
    }
    let w = null;
    try {
      w = +localStorage.getItem('encore.rcolW') || null;
    } catch (e) {}
    if (w) apply(clampW(w));
    else place();
    const save = () => {
      try {
        localStorage.setItem('encore.rcolW', String(Math.round(panel.getBoundingClientRect().width)));
      } catch (e) {}
    };
    grip.addEventListener('pointerdown', e => {
      e.preventDefault();
      grip.setPointerCapture(e.pointerId);
      grip.classList.add('drag');
      document.body.classList.add('rcol-resizing');
      const move = ev => apply(clampW(window.innerWidth - ev.clientX));
      const up = () => {
        grip.classList.remove('drag');
        document.body.classList.remove('rcol-resizing');
        grip.removeEventListener('pointermove', move);
        grip.removeEventListener('pointerup', up);
        grip.removeEventListener('pointercancel', up);
        save();
        window.dispatchEvent(new Event('resize'));
      };
      grip.addEventListener('pointermove', move);
      grip.addEventListener('pointerup', up);
      grip.addEventListener('pointercancel', up);
    });
    grip.addEventListener('dblclick', () => {
      work.style.removeProperty('--rcol');
      try {
        localStorage.removeItem('encore.rcolW');
      } catch (e) {}
      place();
      window.dispatchEvent(new Event('resize'));
    });
    grip.addEventListener('keydown', e => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      apply(clampW(panel.getBoundingClientRect().width + (e.key === 'ArrowLeft' ? 20 : -20)));
      save();
      window.dispatchEvent(new Event('resize'));
    });
    window.addEventListener('resize', place);
    new ResizeObserver(place).observe(panel);
  })();
  state.rtabs = (() => {
    const panel = $('.panel.right'),
      searchSec = $('#q').closest('.sec');
    const panes = {
      emb: $('#embSec'),
      parts: $('#parts').closest('.sec'),
      pins: $('#pins').closest('.sec'),
      ai: $('#genPrompt').closest('.sec'),
    };
    const TABS = [
      ['emb', 'Broderie'],
      ['parts', 'Pièces', 'cParts'],
      ['pins', 'Broches', 'cPins'],
      ['ai', 'IA'],
    ];
    const bar = document.createElement('div');
    bar.className = 'rtabs';
    bar.setAttribute('role', 'tablist');
    bar.setAttribute('aria-label', 'Bibliothèque');
    bar.innerHTML = TABS.map(
      ([k, l, c]) =>
        `<button type="button" role="tab" id="rt-${k}" data-tab="${k}" aria-controls="rp-${k}"${k === 'ai' ? ' class="staff"' : ''}><span class="l">${l}</span>${c ? `<span class="c" data-count="${c}"></span>` : ''}</button>`,
    ).join('');
    searchSec.after(bar);
    panel.classList.add('tabbed');
    for (const [k] of TABS) {
      const el = panes[k];
      el.id = el.id || 'rp-' + k;
      el.setAttribute('role', 'tabpanel');
      el.setAttribute('aria-labelledby', 'rt-' + k);
      el.classList.add('rpane');
      bar.querySelector(`[data-tab="${k}"]`).setAttribute('aria-controls', el.id);
    }
    let cur = 'parts';
    try {
      cur = localStorage.getItem('encore.rtab') || 'parts';
    } catch (e) {}
    function set(k) {
      if (!panes[k] || (k === 'ai' && isClient())) k = 'parts';
      cur = k;
      try {
        localStorage.setItem('encore.rtab', k);
      } catch (e) {}
      for (const [t] of TABS) {
        const on = t === k;
        panes[t].hidden = !on;
        const b = bar.querySelector(`[data-tab="${t}"]`);
        b.setAttribute('aria-selected', String(on));
        b.tabIndex = on ? 0 : -1;
      }
      panel.scrollTop = 0;
    }
    function counts() {
      bar.querySelectorAll('[data-count]').forEach(c => {
        c.textContent = $('#' + c.dataset.count).textContent;
      });
    }
    bar.addEventListener('click', e => {
      const b = e.target.closest('[data-tab]');
      if (b) set(b.dataset.tab);
    });
    bar.addEventListener('keydown', e => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const vis = [...bar.querySelectorAll('[data-tab]')].filter(b => b.offsetParent);
      const i = vis.findIndex(b => b.dataset.tab === cur);
      const n = vis[(i + (e.key === 'ArrowRight' ? 1 : -1) + vis.length) % vis.length];
      set(n.dataset.tab);
      n.focus();
    });
    ['cParts', 'cPins'].forEach(id =>
      new MutationObserver(counts).observe($('#' + id), { childList: true, characterData: true, subtree: true }),
    );
    let selSeen = null;
    function sync() {
      counts();
      if (state.sel !== selSeen) {
        selSeen = state.sel;
        if (state.sel && state.sel.def && state.sel.def.info && (state.sel.def.info.txt || state.sel.def.info.motif || state.sel.def.info.perle || state.sel.def.info.reparation)) set('emb');
      }
      if (cur === 'ai' && isClient()) set('parts');
    }
    set(cur);
    counts();
    return { set, sync };
  })();
  if (state.LANG === 'en') setLang('en', { silent: true });
  else {
    $('#langLbl').textContent = 'FR';
  }
}
