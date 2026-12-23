/* ================= Emplacements : une silhouette, des points =================
   The placements (domain/emplacements.js) are shown as numbered points on a drawing of the garment, front or back.
   A point is dragged (or moved with the arrow keys); its twin on the other side follows. fx, fy are fractions of
   the garment's box, exactly what the drawing fills. */
import { state } from '../core/state.js';
import { parseNum } from '../commerce/catalogue.js';
import { esc } from '../commerce/documents.js';
import { $, clamp, norm } from '../core/utils.js';
import { KIND_FR } from '../domain/emplacements.js';
import { L, REF0, ZONE_FR, newKey } from '../domain/referentiel.js';
import { toast } from '../ui/toast.js';
import { numFR } from './config.js';
import { choose, english, foot, line, num, sec, text } from './sheets.js';
import { refChanged } from './tables.js';

const { tous, ...KINDS } = KIND_FR;
const NEW = 'Nouvel emplacement';
const S = { kind: 'haut', face: 'devant', id: null, twin: true };
const all = () => state.REF.emplacements;
const shown = () => all().filter(e => (e.kind === S.kind || e.kind === 'tous') && (e.face || 'devant') === S.face);
const cur = () => shown().find(e => e.id === S.id) || null;

/* ---------- drawings (each fills its box: 100 wide) ---------- */
const FIG = {
  haut: {
    h: 108,
    shape: 'M40 4 Q50 9 60 4 L63 5 L79 11 Q90 15 93 30 L100 73 L87 77 L77 43 L76 108 L24 108 L23 43 L13 77 L0 73 L7 30 Q10 15 21 11 L37 5 Z',
    devant:
      '<path d="M40 4 L37 5 L50 24 L63 5 L60 4 Q50 9 40 4 Z M50 24 V108 M77 43 Q75 28 79 11 M23 43 Q25 28 21 11 M30 76 H44 V90 H30 Z M56 76 H70 V90 H56 Z M24 102 H76 M1 68 L13 72 M99 68 L87 72"/><path d="M53.5 34v.1M53.5 48v.1M53.5 62v.1M53.5 96v.1" class="dot"/>',
    dos: '<path d="M40 4 Q50 13 60 4 M77 43 Q75 28 79 11 M23 43 Q25 28 21 11 M23 27 Q50 33 77 27 M24 102 H76 M1 68 L13 72 M99 68 L87 72"/>',
  },
  bas: {
    h: 140,
    shape: 'M13 0 H87 L94 34 L100 140 H60 L51 48 H49 L40 140 H0 L6 34 Z',
    devant: '<path d="M12 8 H88 M50 8 V48 M50 8 Q58 34 50 40 M15 8 Q18 24 7 27 M85 8 Q82 24 93 27 M0 134 H40.6 M59.4 134 H100"/><path d="M50 4v.1" class="dot"/>',
    dos: '<path d="M12 8 H88 M50 8 V48 M10 18 L50 24 L90 18 M20 29 H42 V46 L31 51 L20 46 Z M58 29 H80 V46 L69 51 L58 46 Z M0 134 H40.6 M59.4 134 H100"/>',
  },
  jupe: {
    h: 100,
    shape: 'M27 0 H73 L100 95 Q50 104 0 95 Z',
    devant: '<path d="M25 7 H75 M40 22 L33 99 M60 22 L67 99 M1 90 Q50 99 99 90"/>',
    dos: '<path d="M25 7 H75 M50 0 V30 M1 90 Q50 99 99 90"/>',
  },
  robe: {
    h: 160,
    shape: 'M41 2 Q50 16 59 2 L72 7 L90 32 L78 40 L70 29 L67 66 L100 154 Q50 164 0 154 L33 66 L30 29 L22 40 L10 32 L28 7 Z',
    devant: '<path d="M33 66 Q50 70 67 66 M72 7 Q68 18 70 29 M28 7 Q32 18 30 29 M41 69 L30 159 M59 69 L70 159"/>',
    dos: '<path d="M33 66 Q50 70 67 66 M72 7 Q68 18 70 29 M28 7 Q32 18 30 29 M41 2 Q50 7 59 2 M50 9 V84"/>',
  },
  sac: {
    h: 118,
    shape:
      'M6 42 H28 V20 Q28 0 50 0 Q72 0 72 20 V42 H94 L100 118 H0 Z M34 42 H66 V21 Q66 6 50 6 Q34 6 34 21 Z',
    devant: '<path d="M5.4 49 H94.6 M28 42 V56 H34 V42 M66 42 V56 H72 V42"/>',
    dos: '<path d="M5.4 49 H94.6 M28 42 V56 H34 V42 M66 42 V56 H72 V42 M30 66 H70 V98 H30 Z"/>',
  },
};

/* « Poche gauche » ↔ « Poche droite » */
const SIDE = /\b(gauche|droite?)\b/;
function twinOf(e) {
  const n = norm(e.fr || '');
  if (!SIDE.test(n)) return null;
  const left = /\bgauche\b/.test(n),
    base = n.replace(SIDE, '').trim();
  return (
    shown().find(o => {
      const m = norm(o.fr || '');
      return o !== e && SIDE.test(m) && /\bgauche\b/.test(m) !== left && m.replace(SIDE, '').trim() === base;
    }) || null
  );
}
const origin = e => REF0().emplacements.find(o => o.id === e.id) || null;

/* ---------- render ---------- */
const seg = (k, opts) =>
  `<div class="emb-mode" role="group">${Object.entries(opts)
    .map(([v, l]) => `<button type="button" data-seg="${k}" data-v="${v}" aria-selected="${S[k] === v}">${l}</button>`)
    .join('')}</div>`;
function list() {
  $('#empBox .emp-list').innerHTML =
    shown()
      .map(
        (e, i) =>
          `<button type="button" class="md-item" data-id="${esc(e.id)}" aria-current="${e.id === S.id}"><i class="emp-n">${i + 1}</i><span class="md-txt"><b>${esc(L(e) || '—')}</b><small><span>${e.broderie === 'main' ? 'brodé à la main' : 'brodé à la machine'}</span>${e.maxw ? ` · <span>${numFR(e.maxw)} cm max</span>` : ''}</small></span></button>`,
      )
      .join('') || '<p class="hint md-none">Aucun emplacement de ce côté.</p>';
}
function figure() {
  const F = FIG[S.kind];
  $('#empBox .emp-fig').innerHTML =
    `<svg viewBox="0 0 100 ${F.h}" aria-hidden="true"><path class="sh" fill-rule="evenodd" d="${F.shape}"/>${F[S.face]}</svg>` +
    shown()
      .map(
        (e, i) =>
          `<button type="button" class="emp-pt" data-pt="${esc(e.id)}" aria-pressed="${e.id === S.id}" aria-label="${esc(L(e))}" style="left:${(e.fx ?? 0.5) * 100}%;top:${(e.fy ?? 0.5) * 100}%"><i>${i + 1}</i><span>${esc(L(e))}</span></button>`,
      )
      .join('');
  $('#empBox .emp-note').textContent =
    S.kind === 'sac' ? 'Gauche et droite : comme sur la photo.' : 'Gauche et droite : du point de vue de la personne qui porte le vêtement.';
  $('#empBox .emp-fig').style.aspectRatio = `100 / ${F.h}`;
  $('#empBox .emp-fig').style.setProperty('--r', 100 / F.h);
}
const extra = z => {
  const c = state.REF.settings.coefZone?.[z] || 1;
  return c === 1 ? 'temps normal' : `${c > 1 ? '+' : '−'}${Math.abs(Math.round((c - 1) * 100))} % de temps`;
};
function sheet() {
  const e = cur(),
    st = state.REF.settings;
  const box = $('#empBox .emp-sheet');
  if (!e) return void (box.innerHTML = '<p class="hint">Choisissez un point sur la silhouette, ou ajoutez un emplacement.</p>');
  const o = origin(e),
    moved = o && (Math.abs(o.fx - e.fx) > 0.004 || Math.abs(o.fy - e.fy) > 0.004),
    twin = twinOf(e);
  box.innerHTML =
    `<h3>${esc(L(e) || NEW)}</h3>` +
    sec('Nom', text('fr', 'Nom affiché au client', e.fr) + english(e.en)) +
    sec(
      'Position',
      (twin
        ? `<label class="check"><input type="checkbox" data-twin ${S.twin ? 'checked' : ''}> <span>Déplacer aussi</span> « ${esc(L(twin))} »</label>`
        : '') + (moved ? '<p style="margin:8px 0 0"><button type="button" class="linkbtn" data-origin>Revenir à la position d’origine</button></p>' : ''),
      'Glissez le point sur la silhouette, ou utilisez les flèches du clavier.',
    ) +
    sec(
      'Broderie',
      `<div class="emb-mode" role="group"><button type="button" data-exec="machine" aria-selected="${e.broderie !== 'main'}">Brodé à la machine</button><button type="button" data-exec="main" aria-selected="${e.broderie === 'main'}">Brodé à la main</button></div>` +
        (e.broderie === 'main'
          ? `<p class="hint" style="margin-top:8px"><span>Temps multiplié par ${numFR(st.coefMain || 1)}, délai allongé de ${numFR(st.delaiMain || 0)} jours.</span></p>`
          : '') +
        line('Largeur maximale', '', num('maxw', e.maxw, '—'), 'cm'),
    ) +
    sec(
      'Type d’endroit',
      choose('zone', 'Influe sur le temps de travail, donc sur le prix', Object.fromEntries(Object.entries(ZONE_FR).map(([z, l]) => [z, `${l} · ${extra(z)}`])), e.zone),
    ) +
    sec(
      'Proposé pour',
      '<div class="md-two">' +
        choose('kind', 'Vêtements', KIND_FR, e.kind) +
        choose('face', 'Côté', { devant: 'Devant', dos: 'Dos' }, e.face || 'devant') +
        '</div>',
      e.face === 'dos' ? 'Le client peut l’utiliser seulement s’il ajoute une photo du dos.' : '',
    ) +
    foot({ html: '' }, '');
}
function segs() {
  $('#empBox .emp-segs').innerHTML =
    seg('kind', KINDS) + seg('face', { devant: 'Devant', dos: 'Dos' });
}
export function renderEmp() {
  if (!cur()) S.id = shown()[0]?.id || null;
  segs();
  list();
  figure();
  sheet();
}

/* ---------- moving ---------- */
const at = (e, x, y) => {
  e.fx = Math.round(clamp(x, 0, 1) * 1000) / 1000;
  e.fy = Math.round(clamp(y, 0, 1) * 1000) / 1000;
};
function move(e, x, y) {
  at(e, x, y);
  const t = S.twin && twinOf(e);
  if (t) at(t, 1 - e.fx, e.fy);
  for (const o of [e, t])
    if (o) {
      const p = $('#empBox .emp-fig').querySelector(`[data-pt="${CSS.escape(o.id)}"]`);
      if (p) {
        p.style.left = o.fx * 100 + '%';
        p.style.top = o.fy * 100 + '%';
      }
    }
}
function pick(id) {
  S.id = id;
  list();
  $('#empBox .emp-fig')
    .querySelectorAll('.emp-pt')
    .forEach(p => p.setAttribute('aria-pressed', String(p.dataset.pt === id)));
  sheet();
  $('#empBox .emp-sheet').scrollTop = 0;
}

export function initPlaces() {
  const b = $('#empBox');
  b.innerHTML =
    '<div class="md-list emp-list"></div><div class="emp-mid"><div class="emp-segs"></div><div class="emp-fig"></div><p class="hint emp-note">Gauche et droite : du point de vue de la personne qui porte le vêtement.</p></div><div class="md-sheet emp-sheet"></div>';
  const fig = b.querySelector('.emp-fig');
  fig.addEventListener('pointerdown', ev => {
    const p = ev.target.closest('.emp-pt');
    if (!p) return;
    ev.preventDefault();
    p.focus();
    pick(p.dataset.pt);
    const e = cur(),
      R = fig.getBoundingClientRect(),
      dx = ev.clientX - (R.left + e.fx * R.width),
      dy = ev.clientY - (R.top + e.fy * R.height);
    let moved = false;
    p.setPointerCapture(ev.pointerId);
    const mv = m => {
      if (!moved && Math.hypot(m.clientX - ev.clientX, m.clientY - ev.clientY) < 3) return;
      moved = true;
      move(e, (m.clientX - dx - R.left) / R.width, (m.clientY - dy - R.top) / R.height);
    };
    const up = () => {
      p.removeEventListener('pointermove', mv);
      p.removeEventListener('pointerup', up);
      p.removeEventListener('pointercancel', up);
      if (moved) {
        refChanged();
        sheet();
      }
    };
    p.addEventListener('pointermove', mv);
    p.addEventListener('pointerup', up);
    p.addEventListener('pointercancel', up);
  });
  fig.addEventListener('focusin', ev => {
    const p = ev.target.closest('.emp-pt');
    if (p && p.dataset.pt !== S.id) pick(p.dataset.pt);
  });
  fig.addEventListener('keydown', ev => {
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[ev.key],
      e = ev.target.closest('.emp-pt') && cur();
    if (!d || !e) return;
    ev.preventDefault();
    const k = ev.shiftKey ? 0.05 : 0.01;
    move(e, e.fx + d[0] * k, e.fy + d[1] * k);
    refChanged();
    sheet();
  });
  b.addEventListener('click', ev => {
    const g = ev.target.closest('[data-seg]');
    if (g) {
      S[g.dataset.seg] = g.dataset.v;
      S.id = null;
      renderEmp();
      return void (b.querySelector('.emp-sheet').scrollTop = 0);
    }
    const it = ev.target.closest('.md-item');
    if (it) return pick(it.dataset.id);
    const e = cur();
    if (!e) return;
    const x = ev.target.closest('[data-exec]');
    if (x) {
      e.broderie = x.dataset.exec;
      refChanged();
      list();
      return sheet();
    }
    if (ev.target.closest('[data-origin]')) {
      const o = origin(e);
      move(e, o.fx, o.fy);
      refChanged();
      return sheet();
    }
    const d = ev.target.closest('[data-remove]');
    if (!d) return;
    if (!d.dataset.armed) {
      d.dataset.armed = '1';
      d.textContent = 'Confirmer la suppression';
      setTimeout(() => {
        if (d.isConnected) {
          delete d.dataset.armed;
          d.textContent = 'Supprimer';
        }
      }, 3500);
      return;
    }
    all().splice(all().indexOf(e), 1);
    S.id = null;
    refChanged();
    renderEmp();
  });
  b.addEventListener('change', ev => {
    if ('twin' in ev.target.dataset) return void (S.twin = ev.target.checked);
    const f = ev.target.closest('[data-k]'),
      e = cur();
    if (!f || !e) return;
    let v = f.value.trim();
    if ('num' in f.dataset) {
      const n = v === '' ? null : parseNum(v);
      if (v !== '' && !(n > 0)) {
        toast('Indiquez un nombre.');
        f.value = numFR(e[f.dataset.k]);
        return;
      }
      v = n;
      f.value = numFR(n);
    }
    e[f.dataset.k] = v;
    refChanged();
    if (f.dataset.k === 'kind' && v !== 'tous') S.kind = v;
    if (f.dataset.k === 'face') S.face = v;
    /* a choice changes the view or the texts; after typing, the sheet stays as it is under the cursor */
    if (f.tagName === 'SELECT') return renderEmp();
    b.querySelector('.emp-sheet h3').textContent = L(e) || NEW;
    list();
    figure();
  });
  $('#empAdd').addEventListener('click', () => {
    const e = {
      id: newKey('e'),
      fr: NEW,
      en: '',
      kind: S.kind,
      face: S.face,
      fx: 0.5,
      fy: 0.55,
      zone: S.face === 'dos' ? 'dos' : 'plat',
      broderie: 'machine',
      maxw: null,
    };
    all().push(e);
    S.id = e.id;
    refChanged();
    renderEmp();
    const i = b.querySelector('[data-k="fr"]');
    i.focus();
    i.select();
  });
}
