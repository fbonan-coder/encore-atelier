import { state } from '../core/state.js';
import { esc } from '../commerce/documents.js';
import { fiche } from '../domain/fiche.js';
import { sync } from '../editor/dock.js';
import { saveDressingMeta } from '../project/fiche-ui.js';
import { isClient } from '../commerce/catalogue.js';
import { scheduleSave } from '../config/persist.js';
import { isStaff } from '../services/backend.js';

/* ---------- Caractéristiques du vêtement (composition, doublure, fermeture…) ----------
   Stored in g.fiche.details. Dressing garments keep them in the repository; shop garments in this browser
   (key = their path), so each garment is described once. They also feed the questions of the fiche. */
export const FIBRES = {
  coton: 'Coton',
  laine: 'Laine',
  cachemire: 'Cachemire',
  lin: 'Lin',
  soie: 'Soie',
  viscose: 'Viscose',
  polyester: 'Polyester',
  polyamide: 'Polyamide',
  elasthanne: 'Élasthanne',
  acrylique: 'Acrylique',
  cuir: 'Cuir',
  daim: 'Daim',
  autre: 'Autre',
};
export const GD = [
  {
    k: 'armure',
    fr: 'Tissu',
    opts: {
      toile: 'Toile',
      serge: 'Sergé / denim',
      tweed: 'Tweed',
      drap: 'Drap de laine',
      maille: 'Maille',
      jersey: 'Jersey',
      velours: 'Velours',
      satin: 'Satin',
      peau: 'Cuir / peau',
      autre: 'Autre',
    },
  },
  {
    k: 'doublure',
    fr: 'Étendue',
    opts: { non: 'Non doublé', partielle: 'Doublure partielle', complete: 'Doublure complète' },
  },
  {
    k: 'doublureMat',
    fr: 'Matière',
    opts: {
      viscose: 'Viscose',
      cupro: 'Cupro',
      polyester: 'Polyester',
      soie: 'Soie',
      coton: 'Coton',
      acetate: 'Satin d’acétate',
      autre: 'Autre',
    },
    show: d => d.doublure && d.doublure !== 'non',
  },
  {
    k: 'fermeture',
    fr: 'Type',
    opts: {
      boutons: 'Boutons',
      pressions: 'Pressions',
      zip: 'Zip',
      crochets: 'Crochets',
      lacets: 'Lacets',
      aucune: 'Sans fermeture',
    },
  },
  {
    k: 'boutons',
    fr: 'Type de bouton',
    opts: {
      corne: 'Corne',
      metal: 'Métal',
      nacre: 'Nacre',
      bois: 'Bois',
      resine: 'Résine',
      recouvert: 'Recouvert de tissu',
      bijou: 'Bijou / fantaisie',
    },
    show: d => d.fermeture === 'boutons',
  },
  { k: 'nbBoutons', fr: 'Nombre de boutons', type: 'number', show: d => d.fermeture === 'boutons' },
  {
    k: 'zip',
    fr: 'Type de zip',
    opts: { metal: 'Métal', plastique: 'Plastique', invisible: 'Invisible' },
    show: d => d.fermeture === 'zip',
  },
  {
    k: 'col',
    fr: 'Col',
    opts: {
      tailleur: 'Tailleur',
      chemise: 'Chemise',
      officier: 'Officier / montant',
      chale: 'Châle',
      capuche: 'Capuche',
      sans: 'Sans col',
    },
  },
  {
    k: 'poches',
    fr: 'Poches',
    opts: {
      plaquees: 'Plaquées',
      rabat: 'À rabat',
      passepoilees: 'Passepoilées',
      zippees: 'Zippées',
      aucune: 'Aucune',
    },
    multi: true,
  },
  { k: 'marque', fr: 'Marque', type: 'text' },
  { k: 'taille', fr: 'Taille', type: 'text', ph: '38, M, 50…' },
  { k: 'etat', fr: 'État', opts: { neuf: 'Neuf ou comme neuf', bon: 'Bon état', use: 'Usé', abime: 'Abîmé' } },
  { k: 'notes', fr: 'Remarques', type: 'textarea', ph: 'Fragilités, retouches déjà faites, ce qu’il faut savoir…' },
];
export const GD_GROUPS = [
  ['Matière', ['armure']],
  ['Doublure', ['doublure', 'doublureMat']],
  ['Fermeture', ['fermeture', 'boutons', 'nbBoutons', 'zip']],
  ['Finitions', ['col', 'poches']],
  ['Identification', ['marque', 'taille', 'etat']],
  ['Pour l’artisan', ['notes']],
];
export const GD_KEY = 'encore.gdetails';
export const gdKey = g => g.path || g.key || g.name;
export function gdStore() {
  try {
    return JSON.parse(localStorage.getItem(GD_KEY) || '{}');
  } catch (e) {
    return {};
  }
}
export function details(g) {
  const f = fiche(g);
  if (!f.details) {
    const saved = (!g.dressing && (g.details || gdStore()[gdKey(g)])) || null;
    f.details = saved ? JSON.parse(JSON.stringify(saved)) : { compo: [] };
    if (saved) gdApply(g, true);
  }
  if (!f.details.compo) f.details.compo = [];
  if (f.details.cal && !g.cal) g.cal = { ...f.details.cal };
  return f.details;
}
state.gdT = null;
export function gdSave(g) {
  clearTimeout(state.gdT);
  state.gdT = setTimeout(() => {
    if (g.dressing) saveDressingMeta(g);
    else if (isStaff() && !isClient() && state.lib.garments.includes(g)) {
      // the characteristics of a shop garment belong to the catalogue (column designs.details)
      g.details = JSON.parse(JSON.stringify(g.fiche.details));
      scheduleSave();
    } else {
      const all = gdStore();
      all[gdKey(g)] = g.fiche.details;
      try {
        localStorage.setItem(GD_KEY, JSON.stringify(all));
      } catch (e) {}
    }
  }, 300);
}
/* the characteristics answer the fiche questions they settle (main material, lining), unless answered by hand */
export const FIBRE_TO_Q = {
  coton: 'coton',
  lin: 'lin',
  soie: 'soie',
  laine: 'laine',
  cachemire: 'laine',
  cuir: 'cuir',
  daim: 'daim',
  viscose: 'synthetique',
  polyester: 'synthetique',
  polyamide: 'synthetique',
  acrylique: 'synthetique',
  elasthanne: 'synthetique',
};
export function gdApply(g, silent) {
  const f = g.fiche,
    d = f.details;
  f._auto = f._auto || {};
  const main = [...(d.compo || [])].filter(r => r.m).sort((a, b) => (+b.p || 0) - (+a.p || 0))[0];
  let mat = main ? FIBRE_TO_Q[main.m] || '' : '';
  if (d.armure === 'maille' || d.armure === 'jersey') mat = 'maille';
  else if (d.armure === 'serge' && main?.m === 'coton') mat = 'denim';
  else if (d.armure === 'peau') mat = main?.m === 'daim' ? 'daim' : 'cuir';
  if (mat && (!f.matiere || f._auto.matiere)) {
    f.matiere = mat;
    f._auto.matiere = true;
  }
  if (d.doublure && (!f.doublure || f._auto.doublure)) {
    f.doublure = d.doublure === 'non' ? 'non' : 'oui';
    f._auto.doublure = true;
  }
}
export function gdText(d) {
  if (!d) return [];
  const out = [];
  const o = (k, v) => {
    const F = GD.find(x => x.k === k);
    return F && F.opts ? F.opts[v] || v : v;
  };
  const compo = (d.compo || [])
    .filter(r => r.m)
    .map(r => `${FIBRES[r.m] || r.m}${r.p ? ' ' + r.p + ' %' : ''}`)
    .join(', ');
  if (compo) out.push(['Composition', compo]);
  if (d.armure) out.push(['Tissu', o('armure', d.armure)]);
  if (d.doublure)
    out.push([
      'Doublure',
      o('doublure', d.doublure) +
        (d.doublure !== 'non' && d.doublureMat ? ' · ' + o('doublureMat', d.doublureMat) : ''),
    ]);
  if (d.fermeture) {
    let t = o('fermeture', d.fermeture);
    if (d.fermeture === 'boutons' && (d.boutons || d.nbBoutons))
      t +=
        ' · ' +
        [d.nbBoutons ? d.nbBoutons + ' ' : '', d.boutons ? o('boutons', d.boutons).toLowerCase() : ''].join('').trim();
    if (d.fermeture === 'zip' && d.zip) t += ' · ' + o('zip', d.zip).toLowerCase();
    out.push(['Fermeture', t]);
  }
  if (d.col) out.push(['Col', o('col', d.col)]);
  if (d.poches && d.poches.length) out.push(['Poches', d.poches.map(v => o('poches', v)).join(', ')]);
  if (d.marque) out.push(['Marque', d.marque]);
  if (d.taille) out.push(['Taille', d.taille]);
  if (d.etat) out.push(['État', o('etat', d.etat)]);
  if (d.notes) out.push(['Remarques', d.notes]);
  return out;
}
export function renderDetails(g, { open = true } = {}) {
  const d = details(g);
  const field = F => {
    if (F.show && !F.show(d)) return '';
    const id = 'gd-' + F.k;
    const sup = (d._assumed || []).includes(F.k) ? '<em class="gd-sup">supposé</em>' : '';
    if (F.multi)
      return `<div class="gd-f gd-wide"><span class="gd-l">${esc(F.fr)}${sup}</span><div class="gd-pills">${Object.entries(
        F.opts,
      )
        .map(
          ([v, l]) =>
            `<button type="button" data-gm="${F.k}" data-v="${v}" aria-pressed="${(d[F.k] || []).includes(v)}">${esc(l)}</button>`,
        )
        .join('')}</div></div>`;
    if (F.type === 'textarea')
      return `<label class="gd-f gd-wide" for="${id}"><span class="gd-l">${esc(F.fr)}${sup}</span><textarea class="input" id="${id}" data-gd="${F.k}" rows="2" placeholder="${esc(F.ph || '')}">${esc(d[F.k] || '')}</textarea></label>`;
    if (F.type)
      return `<label class="gd-f" for="${id}"><span class="gd-l">${esc(F.fr)}${sup}</span><input class="input" id="${id}" data-gd="${F.k}" type="${F.type}" ${F.type === 'number' ? 'min="0" max="40"' : ''} placeholder="${esc(F.ph || '')}" value="${esc(d[F.k] || '')}"></label>`;
    return `<label class="gd-f" for="${id}"><span class="gd-l">${esc(F.fr)}${sup}</span><select class="input" id="${id}" data-gd="${F.k}"><option value="">—</option>${Object.entries(
      F.opts,
    )
      .map(([v, l]) => `<option value="${v}"${d[F.k] === v ? ' selected' : ''}>${esc(l)}</option>`)
      .join('')}</select></label>`;
  };
  const total = (d.compo || []).reduce((a, r) => a + (+r.p || 0), 0);
  return `<details class="gd" ${open ? 'open' : ''}><summary><span>Caractéristiques du vêtement</span><small>${esc(
    gdText(d)
      .slice(0, 3)
      .map(x => x[1])
      .join(' · ') || 'Composition, doublure, fermeture…',
  )}</small></summary>
    <section class="gd-g"><h5>Matière</h5>
    <div class="gd-compo"><span class="gd-l">Composition${(d._assumed || []).includes('compo') ? '<em class="gd-sup">supposé</em>' : ''} <small class="${total && total !== 100 ? 'warn' : ''}">${total ? 'Total : ' + total + ' %' : ''}</small></span>
      ${(d.compo.length ? d.compo : [{ m: '', p: '' }])
        .map(
          (r, i) =>
            `<div class="gd-row"><select class="input" data-cm="${i}" aria-label="Matière ${i + 1}"><option value="">Matière…</option>${Object.entries(
              FIBRES,
            )
              .map(([v, l]) => `<option value="${v}"${r.m === v ? ' selected' : ''}>${esc(l)}</option>`)
              .join(
                '',
              )}</select><input class="input" type="number" min="0" max="100" step="1" data-cp="${i}" value="${esc(r.p ?? '')}" aria-label="Pourcentage ${i + 1}"><span class="pct">%</span><button type="button" class="gd-x" data-cx="${i}" aria-label="Retirer cette matière">×</button></div>`,
        )
        .join('')}
      <button type="button" class="linkbtn" data-cadd>Ajouter une matière</button>
    </div>
    ${GD_GROUPS.map(([title, keys], i) => {
      const body = keys.map(k => field(GD.find(F => F.k === k))).join('');
      return (i ? `<section class="gd-g"><h5>${esc(title)}</h5>` : '') + `<div class="gd-grid">${body}</div></section>`;
    }).join('')}
  </details>`;
}
export function wireDetails(box, g, rerender) {
  const d = details(g);
  const confirm = k => {
    if (d._assumed) d._assumed = d._assumed.filter(x => x !== k);
  };
  const changed = full => {
    gdApply(g);
    gdSave(g);
    if (full) rerender();
    else {
      const sm = box.querySelector('.gd summary small');
      if (sm)
        sm.textContent =
          gdText(d)
            .slice(0, 3)
            .map(x => x[1])
            .join(' · ') || 'Composition, doublure, fermeture…';
    }
    sync();
  };
  box.addEventListener('input', e => {
    const t = e.target;
    if (t.dataset.gd) confirm(t.dataset.gd);
    if (t.dataset.cp !== undefined) confirm('compo');
    if (t.dataset.gd && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) {
      d[t.dataset.gd] = t.type === 'number' ? (t.value ? +t.value : '') : t.value;
      changed(false);
    }
    if (t.dataset.cp !== undefined) {
      const i = +t.dataset.cp;
      if (!d.compo[i]) d.compo[i] = { m: '', p: '' };
      d.compo[i].p = t.value === '' ? '' : Math.max(0, Math.min(100, +t.value));
      const tot = d.compo.reduce((a, r) => a + (+r.p || 0), 0);
      const sm = box.querySelector('.gd-compo small');
      if (sm) {
        sm.textContent = tot ? 'Total : ' + tot + ' %' : '';
        sm.classList.toggle('warn', !!tot && tot !== 100);
      }
      changed(false);
    }
  });
  box.addEventListener('change', e => {
    const t = e.target;
    if (t.dataset.gd && t.tagName === 'SELECT') {
      confirm(t.dataset.gd);
      d[t.dataset.gd] = t.value;
      changed(true);
    }
    if (t.dataset.cm !== undefined) {
      confirm('compo');
      const i = +t.dataset.cm;
      if (!d.compo[i]) d.compo[i] = { m: '', p: '' };
      d.compo[i].m = t.value;
      if (t.value && d.compo.length === 1 && d.compo[0].p === '') d.compo[0].p = 100;
      changed(true);
    }
  });
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-gm],[data-cadd],[data-cx]');
    if (!b || !box.contains(b)) return;
    if (b.dataset.gm) {
      const k = b.dataset.gm,
        v = b.dataset.v;
      confirm(k);
      let a = d[k] || [];
      if (v === 'aucune') a = a.includes(v) ? [] : [v];
      else {
        a = a.filter(x => x !== 'aucune');
        a = a.includes(v) ? a.filter(x => x !== v) : [...a, v];
      }
      d[k] = a;
      changed(true);
    } else if (b.dataset.cadd !== undefined) {
      confirm('compo');
      if (!d.compo.length) d.compo.push({ m: '', p: '' });
      d.compo.push({ m: '', p: '' });
      changed(true);
    } else if (b.dataset.cx !== undefined) {
      confirm('compo');
      d.compo.splice(+b.dataset.cx, 1);
      changed(true);
    }
  });
  box.querySelector('.gd')?.addEventListener('toggle', e => {
    box._gdOpen = e.target.open;
  });
}
