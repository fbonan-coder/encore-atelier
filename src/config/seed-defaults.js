import { state } from '../core/state.js';
import { $, norm, readURL } from '../core/utils.js';
import { isStaff, settings } from '../services/backend.js';
import { toast } from '../ui/toast.js';
import { markDirty } from './config.js';
import { cfgRender } from './library-config.js';
import { refreshLibraryUI } from './tables.js';

/* ================= Formes perlées par défaut =================
   Eleven silhouettes shipped with the app (public/seed/perlage), added to the catalogue as pieces whose
   technique is « Perlage », section « Formes perlées »: they are the shapes offered in Broderie → Perlé.
   They are added once, the first time the atelier opens the app (those already in the catalogue under the same
   name are skipped); the button in
   Administration → Broderie adds back the ones that are missing. Once added they are ordinary catalogue
   pieces: renamed, hidden, priced or deleted like any other. */

export const BEAD_SHAPES = [
  { f: 'coeur', fr: 'Cœur', en: 'Heart' },
  { f: 'etoile', fr: 'Étoile', en: 'Star' },
  { f: 'eclair', fr: 'Éclair', en: 'Lightning bolt' },
  { f: 'lune', fr: 'Lune', en: 'Moon' },
  { f: 'soleil', fr: 'Soleil', en: 'Sun' },
  { f: 'fleur', fr: 'Fleur', en: 'Flower' },
  { f: 'feuille', fr: 'Feuille', en: 'Leaf' },
  { f: 'papillon', fr: 'Papillon', en: 'Butterfly' },
  { f: 'goutte', fr: 'Goutte', en: 'Drop' },
  { f: 'oeil', fr: 'Œil', en: 'Eye' },
  { f: 'losange', fr: 'Losange', en: 'Diamond' },
];
export const SHAPES_GROUP = 'Formes perlées';

export async function addDefaultBeadShapes({ quiet = false } = {}) {
  const have = new Set(
    state.lib.parts.filter(d => d.info?.technique === 'perlage').map(d => norm(d.name)),
  );
  let n = 0;
  for (const s of BEAD_SHAPES) {
    if (have.has(norm(s.fr))) continue;
    try {
      const blob = await (await fetch(`${import.meta.env.BASE_URL}seed/perlage/${s.f}.png`)).blob();
      state.lib.parts.push({
        id: 'parts-' + ++state.uid,
        name: s.fr,
        src: await readURL(blob),
        dw: 0.15,
        cat: 'parts',
        group: SHAPES_GROUP,
        path: '',
        info: { nom: s.fr, nom_en: s.en, technique: 'perlage', valide: true, zones: [], univers: [] },
        _new: true,
      });
      n++;
    } catch (e) {
      console.warn('forme perlée', s.f, e);
    }
  }
  if (n) {
    markDirty();
    refreshLibraryUI();
    if (!$('#configModal').hidden) cfgRender();
  }
  if (!quiet)
    toast(
      n
        ? `${n} forme${n > 1 ? 's' : ''} perlée${n > 1 ? 's' : ''} ajoutée${n > 1 ? 's' : ''} au catalogue (section « ${SHAPES_GROUP} »).`
        : 'Toutes les formes perlées par défaut sont déjà au catalogue.',
    );
  return n;
}

/* first opening by the atelier: add the default shapes that are not in the catalogue yet, once
   (a shape deleted afterwards does not come back) */
export async function seedOnce() {
  if (!isStaff()) return;
  const done = settings.get('seeds') || {};
  if (done.formes) return;
  const n = await addDefaultBeadShapes({ quiet: true });
  if (n) toast(`${n} formes perlées par défaut ajoutées au catalogue (Broderie → Motif et Perlé).`);
  try {
    await settings.set('seeds', { ...done, formes: true });
  } catch (e) {}
}

export function init() {
  $('#seedPerlage')?.addEventListener('click', () => addDefaultBeadShapes());
}
