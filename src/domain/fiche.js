import { piecesOrdered } from '../commerce/documents.js';
import { norm } from '../core/utils.js';
import { techById } from './referentiel.js';

/* ---------- garment fiche ---------- */
export const GTYPES = [
  'veste',
  'blouson',
  'manteau',
  'jean',
  'pantalon',
  'chemise',
  'pull',
  'robe',
  'jupe',
  'sac',
  'autre',
];
export const GTYPE_FR = {
  veste: 'Veste',
  blouson: 'Blouson',
  manteau: 'Manteau',
  jean: 'Jean',
  pantalon: 'Pantalon',
  chemise: 'Chemise',
  pull: 'Pull',
  robe: 'Robe',
  jupe: 'Jupe',
  sac: 'Sac',
  autre: 'Autre',
};
export const Q = {
  matiere: {
    fr: 'Quelle est la matière principale ?',
    why: 'Certaines techniques ne tiennent pas sur le cuir ou la maille, et la matière change le temps de pose.',
    opts: {
      coton: 'Coton',
      denim: 'Denim',
      laine: 'Laine / tweed',
      lin: 'Lin',
      soie: 'Soie',
      synthetique: 'Synthétique',
      maille: 'Maille',
      cuir: 'Cuir',
      daim: 'Daim',
    },
  },
  epaisseur: {
    fr: 'Le tissu est-il fin, moyen ou épais ?',
    why: 'L’aiguille, la méthode et le temps de pose dépendent de l’épaisseur.',
    opts: { fin: 'Fin', moyen: 'Moyen', epais: 'Épais' },
  },
  entretien: {
    fr: 'Comment la pièce se lave-t-elle ?',
    why: 'Un élément non lavable sur une pièce lavable serait un défaut, pas un choix.',
    opts: { machine: 'En machine', main: 'À la main', sec: 'Nettoyage à sec' },
  },
  doublure: {
    fr: 'La pièce est-elle doublée à cet endroit ?',
    why: 'La broderie et le perlage traversent ou non la doublure : cela change la méthode.',
    opts: { oui: 'Oui', non: 'Non' },
  },
};
export const PHOTO_SLOTS = {
  etiquette: { fr: 'Étiquette de composition', hint: 'L’étiquette cousue à l’intérieur : composition et entretien.' },
  epaisseur: { fr: 'Épaisseur du tissu', hint: 'Pincez le tissu près de la zone et photographiez la tranche.' },
  envers: { fr: 'Envers de la zone', hint: 'L’intérieur de la pièce à cet endroit, doublure écartée si possible.' },
};
export function fiche(g) {
  if (!g.fiche) {
    const n = norm(g.name);
    g.fiche = {
      type:
        (GTYPES.includes(g.info?.type) && g.info.type) || // chosen by the atelier for a garment of the shop
        GTYPES.find(t => n.includes(t)) ||
        (/jacket|perfecto|doudoune|gilet/.test(n) ? 'blouson' : /pants|trousers|chino|short|legging|jogging/.test(n) ? 'pantalon' : /\bdress\b/.test(n) ? 'robe' : /\bskirt\b/.test(n) ? 'jupe' : /\bbag\b|tote|cabas|pochette|besace/.test(n) ? 'sac' : /jeans?|denim/.test(n) ? 'jean' : ''),
      matiere: '',
      epaisseur: '',
      entretien: '',
      doublure: '',
      etat: '',
    };
  }
  if (!g.photos) g.photos = {};
  if (!g.damages) g.damages = [];
  return g.fiche;
}
export function supportOf(g) {
  const f = fiche(g);
  if (!f.matiere || f.matiere === 'inconnu') return null;
  if (f.matiere === 'cuir' || f.matiere === 'daim') return 'cuir';
  if (f.matiere === 'maille') return 'maille';
  if (f.epaisseur === 'epais' || (f.matiere === 'denim' && f.epaisseur !== 'fin')) return 'epais';
  return 'tissu';
}
export function projectTechs(g) {
  const s = new Set();
  for (const p of g.pieces) {
    const t = p.def.info?.technique;
    if (t) s.add(t);
  }
  return [...s].map(techById).filter(Boolean);
}
/* a garment of the shop is known to the atelier: the client is not asked about it, nor for photos */
export const isOwn = g => !!(g.dressing || g.own);
export function requiredFields(g) {
  if (!isOwn(g)) return [];
  const s = new Set();
  projectTechs(g).forEach(t => (t.requires || []).forEach(f => s.add(f)));
  if (!s.size && g.pieces.length) s.add('matiere');
  return [...s];
}
export function requiredPhotos(g) {
  if (!isOwn(g)) return [];
  const s = [];
  const seen = new Set();
  const techs = projectTechs(g);
  const add = k => {
    if (!seen.has(k)) {
      seen.add(k);
      s.push(k);
    }
  };
  techs.forEach(t =>
    (t.photos || []).forEach(k => {
      if (k !== 'zone') add(k);
    }),
  );
  if (techs.some(t => (t.photos || []).includes('zone'))) piecesOrdered(g).forEach((p, i) => add('zone-' + (i + 1)));
  return s;
}
export function slotLabel(k) {
  if (k.startsWith('zone-'))
    return {
      fr: `Gros plan de la zone n° ${k.slice(5)}`,
      hint: 'La zone où sera posé l’élément, de près et bien éclairée.',
    };
  return PHOTO_SLOTS[k] || { fr: k, hint: '' };
}
export function qualification(g) {
  const f = fiche(g);
  const fields = requiredFields(g);
  const photos = requiredPhotos(g);
  const unknown = fields.filter(k => f[k] === 'inconnu');
  const missing = fields.filter(k => !f[k]);
  const missingPhotos = photos.filter(k => !g.photos[k]);
  const level = !missing.length && !unknown.length && !missingPhotos.length && (f.type || !isOwn(g)) ? 'qualifiee' : 'reperee';
  return { fields, photos, missing, unknown, missingPhotos, level };
}
