import { state } from '../core/state.js';
import { downloadDefs } from '../ai/ai-library.js';
import { isClient, tileMeta } from '../commerce/catalogue.js';
import { stage } from '../core/dom.js';
import { $, norm } from '../core/utils.js';
import { designDefaults, dn } from '../domain/referentiel.js';
import { addPiece } from '../editor/pieces.js';
import { freeSpot } from '../domain/emplacements.js';
import { showFaceOf } from '../garment/back.js';

/* ---------- Palettes ---------- */
export function tile(def, container, filter = true) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'tile';
  b.setAttribute('aria-label', 'Ajouter : ' + def.name);
  b.innerHTML =
    '<span class="thumb"><img alt="" draggable="false"></span><span class="name"></span><span class="meta"></span>';
  b.querySelector('.meta').innerHTML = tileMeta(def);
  if (def.info?.stock != null && def.info.stock <= 0) b.classList.add('is-out');
  designDefaults(def);
  b.querySelector('img').src = def.src;
  b.querySelector('.name').textContent = dn(def);
  b.title = dn(def);
  if (def.info?.valide === false && def.cat !== 'garments')
    b.querySelector('.name').insertAdjacentHTML('beforeend', '<span class="draft">brouillon</span>');
  container.appendChild(b);
  bindPalette(b, def);
  state.tiles.push({ b, def });
  def.tile = b;
  if (filter) applyFilter();
}
export const CHEV = '<svg class="i chev" viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>';
export const openState = {};
export function saveOpen() {
  try {
    localStorage.setItem('encore.groups', JSON.stringify(openState));
  } catch (e) {}
}
export function renderPanel(c) {
  const box = $('#' + c);
  box.innerHTML = '';
  state.tiles = state.tiles.filter(t => t.def.cat !== c);
  const coll = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });
  const groups = new Map();
  for (const d of state.lib[c]) {
    if (d.hidden || (isClient() && d.info?.valide === false)) continue;
    if (c === 'parts' && ['broderie', 'perlage'].includes(d.info?.technique)) continue; // motifs and shapes: Broderie tab
    if (!groups.has(d.group)) groups.set(d.group, []);
    groups.get(d.group).push(d);
  }
  const keys = [...groups.keys()].sort(
    (a, b) =>
      (a === '' ? -1 : b === '' ? 1 : 0) ||
      (a.startsWith('Créées') ? 1 : b.startsWith('Créées') ? -1 : 0) ||
      coll.compare(a, b),
  );
  for (const k of keys) {
    const grid = document.createElement('div');
    grid.className = 'grid';
    if (k === '') {
      box.appendChild(grid);
    } else {
      const det = document.createElement('details');
      det.className = 'group';
      const sk = c + ':' + k;
      det.open = openState[sk] !== false;
      det.dataset.key = sk;
      const parts = k.split(' / ');
      const leaf = parts.pop();
      det.innerHTML = `<summary>${CHEV}<span class="gname"></span>${groups.get(k).some(d => d.ai) ? '<button type="button" class="linkbtn ai-dl" title="Télécharger ces pièces en PNG pour les ranger dans le dossier pieces">Télécharger</button>' : ''}<span class="count" style="margin-left:${groups.get(k).some(d => d.ai) ? '10px' : 'auto'}">${groups.get(k).length}</span></summary>`;
      det.querySelector('.ai-dl')?.addEventListener('click', ev => {
        ev.preventDefault();
        ev.stopPropagation();
        downloadDefs(groups.get(k));
      });
      const gn = det.querySelector('.gname');
      if (parts.length) {
        const sp = document.createElement('span');
        sp.className = 'gpath';
        sp.textContent = parts.join(' / ') + ' / ';
        gn.appendChild(sp);
      }
      gn.append(document.createTextNode(leaf));
      det.addEventListener('toggle', () => {
        if (!det.dataset.filtering) {
          openState[sk] = det.open;
          saveOpen();
          updateToggle(c);
        }
      });
      det.appendChild(grid);
      box.appendChild(det);
    }
    groups.get(k).forEach(d => tile(d, grid, false));
  }
  updateToggle(c);
  applyFilter();
}
export function updateToggle(c) {
  const btn = document.querySelector(`[data-toggle="${c}"]`);
  const dets = [...$('#' + c).querySelectorAll('details.group')];
  btn.hidden = dets.length < 2;
  btn.textContent = dets.some(d => d.open) ? 'Tout replier' : 'Tout déplier';
}
export function applyFilter() {
  const q = norm($('#q').value.trim());
  const uf = $('#uniFilter')?.value || '';
  state.tiles.forEach(({ b, def }) => {
    b.hidden =
      (!!q &&
        !(
          norm(dn(def)).includes(q) ||
          norm(def.name).includes(q) ||
          norm(def.group || '').includes(q) ||
          norm(def.info?.reference || '').includes(q)
        )) ||
      (!!uf && !(def.info?.univers || []).includes(uf));
  });
  document.querySelectorAll('details.group').forEach(d => {
    const vis = [...d.querySelectorAll('.tile')].some(t => !t.hidden);
    d.hidden = !!q && !vis;
    d.dataset.filtering = '1';
    d.open = q ? vis : openState[d.dataset.key] !== false;
    setTimeout(() => delete d.dataset.filtering, 0);
  });
}
export function inStage(ev) {
  if (stage.hidden) return false;
  const R = stage.getBoundingClientRect();
  return ev.clientX >= R.left && ev.clientX <= R.right && ev.clientY >= R.top && ev.clientY <= R.bottom;
}
/* a tap on a design: it goes to the first free emplacement it is allowed on (or the middle of the garment) */
export function addAtSpot(def) {
  const at = state.cur && freeSpot(state.cur, def);
  if (at) showFaceOf(at.e);
  const p = at
    ? addPiece(def, at.x, at.y, { zone: at.e.zone, spot: at.e.id })
    : addPiece(def, 0.5 + (Math.random() - 0.5) * 0.24, 0.42 + (Math.random() - 0.5) * 0.24);
  /* on a phone the library is under the garment: bring the garment back into view */
  if (p && window.matchMedia('(max-width: 760px)').matches)
    document.getElementById('canvas')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  return p;
}
export function bindPalette(btn, def) {
  /* touch: a tap adds the design, a swipe scrolls the list (no drag and drop with a finger) */
  let touched = false;
  btn.addEventListener('click', () => {
    if (touched) {
      touched = false;
      addAtSpot(def);
    }
  });
  btn.addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch') {
      touched = true;
      return;
    }
    if (e.button !== 0) return;
    e.preventDefault();
    btn.setPointerCapture(e.pointerId);
    const sx = e.clientX,
      sy = e.clientY;
    let ghost = null;
    const move = ev => {
      if (!ghost && Math.hypot(ev.clientX - sx, ev.clientY - sy) > 5) {
        ghost = document.createElement('img');
        ghost.src = def.src;
        ghost.className = 'drag-ghost';
        const W = stage.hidden ? 500 : stage.getBoundingClientRect().width;
        ghost.style.width = def.dw * W + 'px';
        document.body.appendChild(ghost);
      }
      if (ghost) {
        ghost.style.left = ev.clientX + 'px';
        ghost.style.top = ev.clientY + 'px';
        stage.classList.toggle('drop-piece', inStage(ev));
      }
    };
    const up = ev => {
      btn.removeEventListener('pointermove', move);
      btn.removeEventListener('pointerup', up);
      btn.removeEventListener('pointercancel', up);
      if (ghost) {
        ghost.remove();
        stage.classList.remove('drop-piece');
        if (ev.type === 'pointerup' && inStage(ev)) {
          const R = stage.getBoundingClientRect();
          addPiece(def, (ev.clientX - R.left) / R.width, (ev.clientY - R.top) / R.height);
        }
      } else if (ev.type === 'pointerup') {
        addAtSpot(def);
      }
    };
    btn.addEventListener('pointermove', move);
    btn.addEventListener('pointerup', up);
    btn.addEventListener('pointercancel', up);
  });
  btn.addEventListener('keydown', e => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      addAtSpot(def);
    }
  });
}

export function init() {
  try {
    Object.assign(openState, JSON.parse(localStorage.getItem('encore.groups') || '{}'));
  } catch (e) {}
  document.querySelectorAll('[data-toggle]').forEach(btn =>
    btn.addEventListener('click', () => {
      const c = btn.dataset.toggle;
      const dets = [...$('#' + c).querySelectorAll('details.group')];
      const open = !dets.some(d => d.open);
      dets.forEach(d => {
        d.open = open;
        openState[d.dataset.key] = open;
      });
      saveOpen();
      updateToggle(c);
    }),
  );
  $('#q').addEventListener('input', applyFilter);
}
