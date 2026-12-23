/* ================= Techniques et Matières : une liste, une fiche =================
   Left: the list, one line per item with what matters. Right: the sheet of the chosen one, in groups and in the
   words of the atelier (minutes for 10 cm rather than minutes per cm). Every change is saved at once. */
import { state } from '../core/state.js';
import { duration, money, parseNum } from '../commerce/catalogue.js';
import { esc } from '../commerce/documents.js';
import { $, norm } from '../core/utils.js';
import { DAMAGE_FR, FAMILIES, STATUS_FR, SUPPORT_FR, newKey } from '../domain/referentiel.js';
import { toast } from '../ui/toast.js';
import { allDefs, numFR } from './config.js';
import { refChanged, smallImage } from './tables.js';

const pl = (n, one, many) => (n > 1 ? many : one).replace('{n}', n);
const r4 = v => Math.round(v * 1e4) / 1e4;
const NEW_TECH = 'Nouvelle technique',
  NEW_MAT = 'Nouvelle matière';
const isNew = x => !x.fr || x.fr === NEW_TECH || x.fr === NEW_MAT;

/* ---------- pieces of a sheet ---------- */
export const sec = (title, body, hint = '') =>
  `<section class="md-sec"><h4>${title}</h4>${hint ? `<p class="hint">${hint}</p>` : ''}${body}</section>`;
export const text = (k, label, v, ph = '') =>
  `<label class="md-f"><span>${label}</span><input class="input" data-k="${k}" value="${esc(v ?? '')}" placeholder="${esc(ph)}"></label>`;
/* a number inside a sentence */
export const num = (k, v, ph = '') =>
  `<input class="input md-num" inputmode="decimal" data-k="${k}" data-num value="${esc(numFR(v))}" placeholder="${esc(ph)}">`;
export const line = (label, before, field, after, k = '') =>
  `<label class="md-line"${k ? ` data-line="${k}"` : ''}><span class="md-lbl">${label}</span><span class="md-say">${before ? `<span>${before}</span>` : ''}${field}<span>${after}</span></span></label>`;
export const picks = (k, opts, on) =>
  `<div class="md-picks">${Object.entries(opts)
    .map(
      ([v, l]) =>
        `<button type="button" data-pick="${k}" data-v="${v}" aria-pressed="${(on || []).includes(v)}"><i aria-hidden="true"></i><span>${esc(l)}</span></button>`,
    )
    .join('')}</div>`;
export const choose = (k, label, opts, v) =>
  `<label class="md-f"><span>${label}</span><select class="input" data-k="${k}">${Object.entries(opts)
    .map(([o, l]) => `<option value="${o}"${o === v ? ' selected' : ''}>${esc(l)}</option>`)
    .join('')}</select></label>`;
export const english = v =>
  `<details class="md-more"><summary>Traduction anglaise</summary>${text('en', 'Nom en anglais', v)}</details>`;
export const foot = (used, locked) =>
  `<div class="md-foot"><span>${used.html}</span>${
    locked ? `<span class="hint">${locked}</span>` : '<button type="button" class="linkbtn danger" data-remove>Supprimer</button>'
  }</div>`;

/* ---------- the two columns ---------- */
function sheets({ box, rows, groups, row, form, set, remove, created }) {
  const S = { id: null, q: '', open: false };
  const el = () => $(box);
  const cur = () => rows().find(x => x.id === S.id) || null;
  function list() {
    const q = norm(S.q);
    const shown = rows().filter(x => !q || norm([x.fr, x.en, x.ref, x.size].join(' ')).includes(q));
    const item = x => {
      const r = row(x);
      return `<button type="button" class="md-item" data-id="${esc(x.id)}" aria-current="${x.id === S.id}">${r.pic || ''}<span class="md-txt"><b>${esc(x.fr || '—')}</b><small>${r.sub}</small></span>${isNew(x) ? '<em class="md-tag">À compléter</em>' : r.tag || ''}</button>`;
    };
    el().querySelector('.md-list').innerHTML = shown.length
      ? groups
        ? groups()
            .map(([k, l]) => [l, shown.filter(x => x[groups.key] === k)])
            .filter(([, a]) => a.length)
            .map(([l, a]) => `<h5>${esc(l)}</h5>${a.map(item).join('')}`)
            .join('')
        : shown.map(item).join('')
      : '<p class="hint md-none">Aucun résultat.</p>';
  }
  function sheet() {
    const x = cur();
    el().classList.toggle('open', S.open && !!x);
    el().querySelector('.md-sheet').innerHTML = x
      ? `<button type="button" class="linkbtn md-back" data-back>Retour à la liste</button>${form(x)}`
      : '<p class="hint md-none">Choisissez une ligne dans la liste.</p>';
  }
  function render() {
    if (!cur()) S.id = rows()[0]?.id || null;
    list();
    sheet();
  }
  function open(id) {
    S.id = id;
    S.open = true;
    list();
    sheet();
    el().querySelector('.md-sheet').scrollTop = 0;
  }
  function wire() {
    const b = el();
    b.innerHTML = '<div class="md-list"></div><div class="md-sheet"></div>';
    b.addEventListener('click', e => {
      const it = e.target.closest('[data-id]');
      if (it) return open(it.dataset.id);
      if (e.target.closest('[data-back]')) {
        S.open = false;
        return sheet();
      }
      const x = cur();
      if (!x) return;
      const p = e.target.closest('[data-pick]');
      if (p) {
        const k = p.dataset.pick,
          a = (x[k] = Array.isArray(x[k]) ? x[k] : []),
          at = a.indexOf(p.dataset.v);
        if (at >= 0) a.splice(at, 1);
        else a.push(p.dataset.v);
        p.setAttribute('aria-pressed', String(at < 0));
        refChanged();
        return list();
      }
      const d = e.target.closest('[data-remove]');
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
      const i = rows().indexOf(x);
      remove(i);
      S.id = (rows()[i] || rows()[i - 1])?.id || null;
      S.open = false;
      refChanged();
      render();
    });
    b.addEventListener('change', async e => {
      const f = e.target.closest('[data-k]'),
        x = cur();
      if (!f || !x) return;
      let v = f.value;
      if (f.type === 'file') {
        if (!f.files[0]) return;
        try {
          v = await smallImage(f.files[0]);
        } catch (err) {
          return toast(err.message);
        }
      } else if ('num' in f.dataset) {
        v = f.value.trim() === '' ? null : parseNum(f.value);
        if (f.value.trim() !== '' && (v == null || v < 0)) {
          toast('Indiquez un nombre.');
          return sheet();
        }
      } else if (typeof v === 'string') v = v.trim();
      set(x, f.dataset.k, v);
      refChanged();
      list();
      /* a choice can change the fields shown: the whole sheet again. After typing, only what depends on the value
         is replaced, so that the cursor or the button being pressed is not lost */
      if (f.tagName === 'SELECT' || f.type === 'file') {
        const live = b.querySelector('.md-sheet'),
          top = live.scrollTop;
        sheet();
        live.scrollTop = top;
        return;
      }
      const next = document.createElement('div');
      next.innerHTML = form(x);
      b.querySelectorAll('.md-sheet [data-part]').forEach(o => {
        const n = next.querySelector(`[data-part="${o.dataset.part}"]`);
        if (n) o.innerHTML = n.innerHTML;
      });
      b.querySelectorAll('.md-sheet input[data-k]:not([type="file"])').forEach(o => {
        const n = next.querySelector(`[data-k="${o.dataset.k}"]`);
        if (n) o.value = n.value;
      });
    });
  }
  return {
    wire,
    render,
    search: q => {
      S.q = q;
      list();
    },
    add: x => {
      created(x);
      refChanged();
      S.q = '';
      render();
      open(x.id);
      const i = el().querySelector('[data-k="fr"]');
      i?.focus();
      i?.select();
    },
  };
}

/* ---------- techniques ---------- */
/* the app itself relies on these ones (embroidery panel, repairs, brooches, new pieces) */
const CORE = ['patch', 'broderie', 'perlage', 'sashiko', 'tissage', 'broche', 'clous'];
/* minutes for a motif of w cm, as in the estimate (domain/estimate.js), before the fabric and the place */
const techMin = (t, w) => (t.fixedMin || 0) + (t.perCm || 0) * 4 * w * 0.9 + (t.perCm2 || 0) * w * w * 0.85;
const usedBy = n =>
  n ? pl(n, 'Utilisée par {n} pièce du catalogue', 'Utilisée par {n} pièces du catalogue') : 'Utilisée par aucune pièce du catalogue';
function supportsText(t) {
  const all = Object.keys(SUPPORT_FR),
    on = all.filter(k => (t.supports || []).includes(k)),
    off = all.filter(k => !on.includes(k));
  const names = l => l.map(k => `<span>${esc(SUPPORT_FR[k])}</span>`).join(', ');
  if (!on.length) return '<span>aucun tissu coché</span>';
  if (!off.length) return '<span>tous les tissus</span>';
  return on.length > 2 ? `<span>sauf</span> ${names(off)}` : names(on);
}
const techs = sheets({
  box: '#techBox',
  rows: () => state.REF.techniques,
  row: t => ({ sub: `<span>${duration(techMin(t, 8))}</span> <span>${t.id === 'perlage' ? 'plus les perles, pour 8 cm' : 'pour 8 cm'}</span> · ${supportsText(t)}` }),
  form: t => {
    const n = allDefs().filter(d => d.info?.technique === t.id).length;
    const sizes = [5, 8, 15].filter(w => (!t.tmax || w <= t.tmax) && (!t.tmin || w >= t.tmin));
    const taux = state.REF.settings.taux || 0;
    return (
      `<h3 data-part="h">${esc(t.fr || NEW_TECH)}</h3>` +
      sec('Nom', text('fr', 'Nom affiché au client', t.fr) + english(t.en)) +
      sec(
        'Temps de travail',
        line('Préparation', '', num('fixedMin', t.fixedMin, '0'), 'min, quelle que soit la taille') +
          line('Travail du contour', '', num('perCm10', r4((t.perCm || 0) * 10), '0'), 'min pour 10 cm de bord') +
          line('Travail de la surface', '', num('perCm210', r4((t.perCm2 || 0) * 10), '0'), 'min pour 10 cm² remplis') +
          '<div data-part="ex">' +
          (sizes.length
            ? `<div class="md-ex"><b>${t.id === 'perlage' ? 'Ce que cela donne, sans les perles' : 'Ce que cela donne'}</b>${sizes
                .map(w => {
                  const m = techMin(t, w);
                  return `<span><i>Motif de ${w} cm</i><strong>${duration(m)}</strong><small>${money((m / 60) * taux)} <span>de main-d’œuvre</span></small></span>`;
                })
                .join('')}</div>`
            : '') +
          '</div>' +
          (t.id === 'perlage'
            ? '<p class="hint">Le temps de couture de chaque perle s’ajoute : il se règle dans Catalogue → Matières.</p>'
            : ''),
        'Laissez 0 pour ce qui ne compte pas. Le cuir, la maille et les endroits difficiles sont majorés automatiquement.',
      ) +
      sec(
        'Tailles réalisables',
        `<div class="md-line"><span class="md-say"><span>De</span>${num('tmin', t.tmin, '—')}<span>à</span>${num('tmax', t.tmax, '—')}<span>cm</span></span></div>`,
        'En dehors, le client ne peut pas envoyer son projet (si la taille de son vêtement est connue).',
      ) +
      sec('Se fait sur', picks('supports', SUPPORT_FR, t.supports)) +
      sec('Peut réparer', picks('repairs', DAMAGE_FR, t.repairs), 'La technique est alors proposée quand le client signale ce type d’accident.') +
      sec(
        'À demander au client',
        '<h6>Questions</h6>' +
          picks('requires', { matiere: 'La matière', epaisseur: 'L’épaisseur du tissu', entretien: 'Le mode de lavage', doublure: 'La doublure' }, t.requires) +
          '<h6>Photos</h6>' +
          picks('photos', { etiquette: 'L’étiquette', zone: 'La zone de près', epaisseur: 'La tranche du tissu', envers: 'L’envers' }, t.photos),
        'Seulement pour ses propres vêtements, jamais pour ceux de la boutique.',
      ) +
      foot(
        { html: `<span>${usedBy(n)}</span>` },
        CORE.includes(t.id)
          ? 'Technique de base, non supprimable.'
          : n
            ? 'Changez la technique de ces pièces pour pouvoir la supprimer.'
            : '',
      )
    );
  },
  set: (t, k, v) => {
    if (k === 'perCm10') t.perCm = r4((v || 0) / 10);
    else if (k === 'perCm210') t.perCm2 = r4((v || 0) / 10);
    else if (k === 'fixedMin') t.fixedMin = v || 0;
    else t[k] = v;
    if (t.tmin && t.tmax && t.tmin > t.tmax) {
      [t.tmin, t.tmax] = [t.tmax, t.tmin];
    }
  },
  remove: i => state.REF.techniques.splice(i, 1),
  created: x => state.REF.techniques.push(x),
});

/* ---------- materials ---------- */
const FAM_FR = {
  perle: 'Perles',
  sequin: 'Sequins',
  fil: 'Fils',
  tissu: 'Tissus',
  patch: 'Patchs',
  ruban: 'Rubans',
  bouton: 'Boutons',
  broche: 'Broches',
  clou: 'Clous',
};
const famName = f => FAM_FR[f] || f;
const symbol = () => money(0).replace(/[\d\s.,\u00a0\u202f]/g, '');
const matGroups = () => {
  const known = Object.keys(FAMILIES);
  return [...known, ...new Set(state.REF.matieres.map(m => m.family).filter(f => !known.includes(f)))].map(f => [f, famName(f)]);
};
matGroups.key = 'family';
const costText = m =>
  `${numFR(m.cost ?? 0)} ${symbol()} / ${FAMILIES[m.family] || 'pièce'}`;
const mats = sheets({
  box: '#matBox',
  rows: () => state.REF.matieres,
  groups: matGroups,
  row: m => ({
    pic: m.img ? `<img class="md-pic" alt="" src="${esc(m.img)}">` : `<span class="md-pic" style="background:${esc(m.color || '#ccc')}"></span>`,
    sub: `${m.size ? `<span>${esc(m.size)}</span> · ` : ''}<span>${esc(costText(m))}</span>`,
    tag:
      m.status === 'hors'
        ? '<em class="md-tag off">Retirée</em>'
        : m.qty === 0
          ? '<em class="md-tag off">Épuisée</em>'
          : m.status === 'fournisseur'
            ? '<em class="md-tag">Sur commande</em>'
            : '',
  }),
  form: m => {
    const unit = FAMILIES[m.family] || 'pièce',
      n = allDefs().filter(d => (d.info?.compo || []).some(c => c.mat === m.id)).length,
      same = m.groupe ? state.REF.matieres.filter(x => x !== m && x.groupe === m.groupe) : [];
    return (
      `<h3 data-part="h">${esc(m.fr || NEW_MAT)}</h3>` +
      sec(
        'Description',
        `<div class="md-id"><label class="md-img" title="Choisir une image">${m.img ? `<img alt="" src="${esc(m.img)}">` : '<span>Ajouter une photo</span>'}<input type="file" accept="image/*" data-k="img" hidden></label><div>` +
          text('fr', 'Nom', m.fr) +
          '<div class="md-two">' +
          choose('family', 'Famille', Object.fromEntries(matGroups()), m.family) +
          text('ref', 'Référence', m.ref) +
          '</div><div class="md-two">' +
          text('size', 'Taille affichée', m.size, '3 mm') +
          `<label class="md-f"><span>Couleur</span><input type="color" data-k="color" value="${esc(/^#[0-9a-f]{6}$/i.test(m.color || '') ? m.color : '#000000')}"></label>` +
          '</div></div></div>' +
          english(m.en),
      ) +
      sec(
        'Prix et temps',
        line('Coût d’achat', '', num('cost', m.cost, '0'), `${symbol()} <span>par ${unit}</span>`) +
          line('Temps de pose', '', num('timeMin', m.timeMin, '0'), `min <span>par ${unit}</span>`),
      ) +
      sec(
        'Disponibilité',
        choose('status', 'Où se trouve-t-elle ?', { stock: 'En stock à l’atelier', fournisseur: 'À commander au fournisseur', hors: 'Retirée : n’est plus proposée' }, m.status) +
          (m.status === 'fournisseur' ? line('Délai de commande', '', num('delayDays', m.delayDays, '0'), 'jours, ajoutés au délai annoncé') : '') +
          line('Quantité restante', '', num('qty', m.qty, 'illimitée'), 'laissez vide si vous ne la suivez pas'),
      ) +
      sec(
        'Dimensions réelles',
        `<div class="md-line"><span class="md-say">${num('lmm', m.lmm, '—')}<span>de large,</span>${num('hmm', m.hmm, '—')}<span>de haut,</span>${num('emm', m.emm, '—')}<span>d’épaisseur, en mm</span></span></div>`,
        'La largeur sert à dessiner les perles à leur vraie taille sur le vêtement.',
      ) +
      sec(
        'Même matière en plusieurs tailles',
        text('groupe', 'Nom du groupe', m.groupe, 'perle-noire') +
          '<div data-part="same">' +
          (same.length
            ? `<p class="hint"><span>Le client choisit entre :</span> <b>${esc([m, ...same].map(x => x.size || x.fr).join(', '))}</b></p>`
            : '') +
          '</div>',
        'Donnez le même nom de groupe à chaque taille : le client pourra passer de l’une à l’autre.',
      ) +
      foot({ html: `<span>${usedBy(n)}</span>` }, n ? 'Retirez-la de leur composition pour pouvoir la supprimer.' : '')
    );
  },
  set: (m, k, v) => {
    if (['cost', 'timeMin', 'delayDays'].includes(k)) v = v ?? 0;
    m[k] = v;
  },
  remove: i => state.REF.matieres.splice(i, 1),
  created: x => state.REF.matieres.unshift(x),
});

export const renderTech = () => techs.render();
export const renderMat = () => mats.render();
export function initSheets() {
  techs.wire();
  mats.wire();
  $('#matQ').addEventListener('input', e => mats.search(e.target.value));
  $('#matAdd').addEventListener('click', () => {
    $('#matQ').value = '';
    mats.add({
      id: newKey('m'),
      ref: '',
      fr: NEW_MAT,
      en: '',
      family: 'perle',
      size: '',
      groupe: '',
      color: '#000000',
      cost: 0,
      timeMin: 0,
      status: 'stock',
      delayDays: 0,
      qty: null,
    });
  });
  $('#techAdd').addEventListener('click', () => {
    /* one blank sheet at a time: the one already waiting is opened again */
    const blank = state.REF.techniques.find(t => t.fr === NEW_TECH);
    if (blank) {
      state.REF.techniques.splice(state.REF.techniques.indexOf(blank), 1);
      return techs.add(blank);
    }
    techs.add({
      id: newKey('t'),
      fr: NEW_TECH,
      en: '',
      fixedMin: 10,
      perCm: 0,
      perCm2: 0,
      supports: ['tissu', 'epais'],
      repairs: [],
      photos: ['etiquette', 'zone'],
      requires: ['matiere'],
    });
  });
}
