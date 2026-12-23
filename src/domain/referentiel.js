import { state } from '../core/state.js';
import { AI_GROUP } from '../ai/ai-library.js';
import { info } from '../config/config.js';
import { loadImg } from '../core/dom.js';
import { norm } from '../core/utils.js';
import { maskAt } from '../editor/mask.js';
import { toast } from '../ui/toast.js';
import { isStaff, settings } from '../services/backend.js';

/* ================= V1 · Référentiel, prix, règles ================= */
export const SUPPORTS = ['tissu', 'epais', 'maille', 'cuir'];
export const ZONES = ['plat', 'poche', 'manche', 'dos', 'col', 'couture'];
export const ZONE_FR = {
  plat: 'Surface plate',
  poche: 'Poche',
  manche: 'Manche',
  dos: 'Dos',
  col: 'Col',
  couture: 'Sur une couture',
};
export const SUPPORT_FR = { tissu: 'Tissu courant', epais: 'Tissu épais', maille: 'Maille', cuir: 'Cuir / daim' };
export const DAMAGE_FR = { trou: 'Trou', tache: 'Tache', accroc: 'Accroc', usure: 'Usure' };
export const FAMILIES = {
  fil: 'm',
  perle: 'pièce',
  sequin: 'pièce',
  tissu: 'cm²',
  patch: 'pièce',
  ruban: 'm',
  bouton: 'pièce',
  broche: 'pièce',
  clou: 'pièce',
};
export const STATUS_FR = { stock: 'En stock au hub', fournisseur: 'Chez le fournisseur', hors: 'Hors référentiel' };
export const REF0 = () => ({
  settings: {
    taux: 45,
    marge: 35,
    spread: 15,
    spreadUnknown: 30,
    chute: 30,
    delaiBase: 7,
    mixUnivers: true,
    maxElements: null,
    coefSupport: { tissu: 1, epais: 1.3, maille: 1.4, cuir: 1.6 },
    coefZone: { plat: 1, poche: 1.15, manche: 1.2, dos: 1, col: 1.3, couture: 1.4 },
    /* hand embroidery (chosen by the emplacement): longer and later than machine embroidery */
    coefMain: 1.6,
    delaiMain: 3,
    /* words and symbols that are never embroidered (one per line or separated by commas) */
    motsInterdits: '卐, 卍, nazi, hitler, SS',
    /* letter height of embroidered text (cm) */
    texteHMin: 0.8,
    texteHMax: 10,
    refVersion: 4,
  },
  /* where an element can go, by kind of garment: position in the garment's box (front view, or the back
     when the photo shows both sides), surface (pricing coefficient, allowed zones) and how text or motif
     embroidery is done there */
  emplacements: [
    { id: 'poitrine-g', fr: 'Poitrine gauche', en: 'Left chest', kind: 'haut', face: 'devant', fx: 0.68, fy: 0.3, zone: 'plat', broderie: 'machine', maxw: 12 },
    { id: 'poitrine-d', fr: 'Poitrine droite', en: 'Right chest', kind: 'haut', face: 'devant', fx: 0.32, fy: 0.3, zone: 'plat', broderie: 'machine', maxw: 12 },
    { id: 'manche-g', fr: 'Manche gauche', en: 'Left sleeve', kind: 'haut', face: 'devant', fx: 0.9, fy: 0.42, zone: 'manche', broderie: 'main', maxw: 9 },
    { id: 'manche-d', fr: 'Manche droite', en: 'Right sleeve', kind: 'haut', face: 'devant', fx: 0.1, fy: 0.42, zone: 'manche', broderie: 'main', maxw: 9 },
    { id: 'coude-g', fr: 'Coude gauche', en: 'Left elbow', kind: 'haut', face: 'devant', fx: 0.93, fy: 0.62, zone: 'manche', broderie: 'main', maxw: 12 },
    { id: 'coude-d', fr: 'Coude droit', en: 'Right elbow', kind: 'haut', face: 'devant', fx: 0.07, fy: 0.62, zone: 'manche', broderie: 'main', maxw: 12 },
    { id: 'col', fr: 'Col', en: 'Collar', kind: 'haut', face: 'devant', fx: 0.5, fy: 0.06, zone: 'col', broderie: 'main', maxw: 12 },
    { id: 'boutonniere', fr: 'Boutonnière', en: 'Buttonhole placket', kind: 'haut', face: 'devant', fx: 0.53, fy: 0.45, zone: 'couture', broderie: 'main', maxw: 3 },
    { id: 'poche-g', fr: 'Poche gauche', en: 'Left pocket', kind: 'haut', face: 'devant', fx: 0.68, fy: 0.74, zone: 'poche', broderie: 'main', maxw: 12 },
    { id: 'poche-d', fr: 'Poche droite', en: 'Right pocket', kind: 'haut', face: 'devant', fx: 0.32, fy: 0.74, zone: 'poche', broderie: 'main', maxw: 12 },
    { id: 'taille', fr: 'Taille', en: 'Waist', kind: 'haut', face: 'devant', fx: 0.5, fy: 0.9, zone: 'plat', broderie: 'machine', maxw: 30 },
    { id: 'dos', fr: 'Dos', en: 'Back', kind: 'haut', face: 'dos', fx: 0.5, fy: 0.35, zone: 'dos', broderie: 'machine', maxw: 32 },
    { id: 'b-taille', fr: 'Ceinture', en: 'Waistband', kind: 'bas', face: 'devant', fx: 0.5, fy: 0.04, zone: 'couture', broderie: 'main', maxw: 25 },
    { id: 'b-poche-g', fr: 'Poche gauche', en: 'Left pocket', kind: 'bas', face: 'devant', fx: 0.78, fy: 0.12, zone: 'poche', broderie: 'main', maxw: 12 },
    { id: 'b-poche-d', fr: 'Poche droite', en: 'Right pocket', kind: 'bas', face: 'devant', fx: 0.22, fy: 0.12, zone: 'poche', broderie: 'main', maxw: 12 },
    { id: 'b-jambe-g', fr: 'Jambe gauche', en: 'Left leg', kind: 'bas', face: 'devant', fx: 0.74, fy: 0.75, zone: 'plat', broderie: 'main', maxw: 14 },
    { id: 'b-jambe-d', fr: 'Jambe droite', en: 'Right leg', kind: 'bas', face: 'devant', fx: 0.26, fy: 0.75, zone: 'plat', broderie: 'main', maxw: 14 },
    { id: 'b-genou-g', fr: 'Genou gauche', en: 'Left knee', kind: 'bas', face: 'devant', fx: 0.74, fy: 0.52, zone: 'plat', broderie: 'main', maxw: 14 },
    { id: 'b-genou-d', fr: 'Genou droit', en: 'Right knee', kind: 'bas', face: 'devant', fx: 0.26, fy: 0.52, zone: 'plat', broderie: 'main', maxw: 14 },
    { id: 'b-dos', fr: 'Poches arrière', en: 'Back pockets', kind: 'bas', face: 'dos', fx: 0.5, fy: 0.2, zone: 'poche', broderie: 'main', maxw: 14 },
    /* version 4: skirts, dresses and bags have their own */
    { id: 'j-taille', fr: 'Ceinture', en: 'Waistband', kind: 'jupe', face: 'devant', fx: 0.5, fy: 0.045, zone: 'couture', broderie: 'main', maxw: 25 },
    { id: 'j-hanche-g', fr: 'Hanche gauche', en: 'Left hip', kind: 'jupe', face: 'devant', fx: 0.68, fy: 0.26, zone: 'plat', broderie: 'machine', maxw: 12 },
    { id: 'j-hanche-d', fr: 'Hanche droite', en: 'Right hip', kind: 'jupe', face: 'devant', fx: 0.32, fy: 0.26, zone: 'plat', broderie: 'machine', maxw: 12 },
    { id: 'j-devant', fr: 'Milieu de la jupe', en: 'Middle of the skirt', kind: 'jupe', face: 'devant', fx: 0.5, fy: 0.52, zone: 'plat', broderie: 'machine', maxw: 22 },
    { id: 'j-bas-g', fr: 'Bas gauche', en: 'Lower left', kind: 'jupe', face: 'devant', fx: 0.77, fy: 0.84, zone: 'plat', broderie: 'machine', maxw: 14 },
    { id: 'j-bas-d', fr: 'Bas droit', en: 'Lower right', kind: 'jupe', face: 'devant', fx: 0.23, fy: 0.84, zone: 'plat', broderie: 'machine', maxw: 14 },
    { id: 'j-dos', fr: 'Dos de la jupe', en: 'Back of the skirt', kind: 'jupe', face: 'dos', fx: 0.5, fy: 0.4, zone: 'dos', broderie: 'machine', maxw: 22 },
    { id: 'r-col', fr: 'Encolure', en: 'Neckline', kind: 'robe', face: 'devant', fx: 0.5, fy: 0.1, zone: 'col', broderie: 'main', maxw: 12 },
    { id: 'r-poitrine-g', fr: 'Poitrine gauche', en: 'Left chest', kind: 'robe', face: 'devant', fx: 0.6, fy: 0.2, zone: 'plat', broderie: 'machine', maxw: 10 },
    { id: 'r-poitrine-d', fr: 'Poitrine droite', en: 'Right chest', kind: 'robe', face: 'devant', fx: 0.4, fy: 0.2, zone: 'plat', broderie: 'machine', maxw: 10 },
    { id: 'r-manche-g', fr: 'Manche gauche', en: 'Left sleeve', kind: 'robe', face: 'devant', fx: 0.79, fy: 0.17, zone: 'manche', broderie: 'main', maxw: 7 },
    { id: 'r-manche-d', fr: 'Manche droite', en: 'Right sleeve', kind: 'robe', face: 'devant', fx: 0.21, fy: 0.17, zone: 'manche', broderie: 'main', maxw: 7 },
    { id: 'r-taille', fr: 'Taille', en: 'Waist', kind: 'robe', face: 'devant', fx: 0.5, fy: 0.42, zone: 'couture', broderie: 'main', maxw: 18 },
    { id: 'r-jupe-g', fr: 'Jupe gauche', en: 'Left of the skirt', kind: 'robe', face: 'devant', fx: 0.67, fy: 0.66, zone: 'plat', broderie: 'machine', maxw: 16 },
    { id: 'r-jupe-d', fr: 'Jupe droite', en: 'Right of the skirt', kind: 'robe', face: 'devant', fx: 0.33, fy: 0.66, zone: 'plat', broderie: 'machine', maxw: 16 },
    { id: 'r-bas', fr: 'Bas de la robe', en: 'Hem', kind: 'robe', face: 'devant', fx: 0.5, fy: 0.9, zone: 'plat', broderie: 'machine', maxw: 30 },
    { id: 'r-dos', fr: 'Haut du dos', en: 'Upper back', kind: 'robe', face: 'dos', fx: 0.5, fy: 0.2, zone: 'dos', broderie: 'machine', maxw: 22 },
    { id: 's-centre', fr: 'Centre', en: 'Centre', kind: 'sac', face: 'devant', fx: 0.5, fy: 0.68, zone: 'plat', broderie: 'machine', maxw: 22 },
    { id: 's-haut-g', fr: 'Haut gauche', en: 'Upper left', kind: 'sac', face: 'devant', fx: 0.2, fy: 0.47, zone: 'plat', broderie: 'machine', maxw: 9 },
    { id: 's-haut-d', fr: 'Haut droit', en: 'Upper right', kind: 'sac', face: 'devant', fx: 0.8, fy: 0.47, zone: 'plat', broderie: 'machine', maxw: 9 },
    { id: 's-bas-g', fr: 'Coin bas gauche', en: 'Lower left corner', kind: 'sac', face: 'devant', fx: 0.17, fy: 0.89, zone: 'plat', broderie: 'machine', maxw: 9 },
    { id: 's-bas-d', fr: 'Coin bas droit', en: 'Lower right corner', kind: 'sac', face: 'devant', fx: 0.83, fy: 0.89, zone: 'plat', broderie: 'machine', maxw: 9 },
    { id: 's-anse', fr: 'Anse', en: 'Handle', kind: 'sac', face: 'devant', fx: 0.31, fy: 0.25, zone: 'couture', broderie: 'main', maxw: 3 },
    { id: 's-dos', fr: 'Face arrière', en: 'Back side', kind: 'sac', face: 'dos', fx: 0.5, fy: 0.68, zone: 'dos', broderie: 'machine', maxw: 22 },
  ],
  /* fabrics put behind a visible mending (« Sans tissu » is always offered) */
  tissus: [
    { id: 'jean-brut', fr: 'Jean brut', en: 'Raw denim', hex: '#1f2f4f' },
    { id: 'jean-delave', fr: 'Jean délavé', en: 'Washed denim', hex: '#6d88b3' },
    { id: 'jean-noir', fr: 'Jean noir', en: 'Black denim', hex: '#2b2b30' },
    { id: 'indigo', fr: 'Coton indigo', en: 'Indigo cotton', hex: '#2b3a6b' },
    { id: 'lin-ecru', fr: 'Lin écru', en: 'Ecru linen', hex: '#e3dac6' },
    { id: 'kaki', fr: 'Toile kaki', en: 'Khaki canvas', hex: '#6f6a4b' },
  ],
  /* visible mending stitches: the pattern is drawn by the app (lignes, croix, vagues, boro, tissage) */
  points: [
    { id: 'sashiko-lignes', fr: 'Sashiko en lignes', en: 'Sashiko lines', motif: 'lignes', tech: 'sashiko' },
    { id: 'sashiko-croix', fr: 'Sashiko en croix', en: 'Sashiko crosses', motif: 'croix', tech: 'sashiko' },
    { id: 'sashiko-vagues', fr: 'Sashiko en vagues', en: 'Sashiko waves', motif: 'vagues', tech: 'sashiko' },
    { id: 'boro', fr: 'Boro (pièces superposées)', en: 'Boro (layered patches)', motif: 'boro', tech: 'sashiko' },
    { id: 'tissage', fr: 'Reprisage tissé', en: 'Woven darning', motif: 'tissage', tech: 'tissage' },
  ],
  /* the « champ des possibles »: photos of finished work shown to clients, by technique */
  inspirations: [],
  /* the Encore threads: colours offered to clients, by technique (DMC references; screen colours are approximations) */
  fils: [
    { id: '310', fr: 'Noir', en: 'Black', hex: '#141414', metal: false, tech: ['broderie', 'sashiko', 'perlage'] },
    { id: 'B5200', fr: 'Blanc', en: 'White', hex: '#fbfbf8', metal: false, tech: ['broderie', 'sashiko', 'perlage'] },
    { id: '414', fr: 'Gris', en: 'Grey', hex: '#8c8c8c', metal: false, tech: ['broderie', 'sashiko', 'perlage'] },
    { id: '823', fr: 'Bleu marine', en: 'Navy blue', hex: '#213063', metal: false, tech: ['broderie'] },
    { id: '321', fr: 'Rouge', en: 'Red', hex: '#c72b3b', metal: false, tech: ['broderie', 'sashiko', 'perlage'] },
    { id: '797', fr: 'Bleu', en: 'Blue', hex: '#13477d', metal: false, tech: ['broderie', 'sashiko'] },
    { id: 'E3821', fr: 'Or métallisé', en: 'Metallic gold', hex: '#cfa63f', metal: true, tech: ['perlage'] },
    { id: 'E168', fr: 'Argent métallisé', en: 'Metallic silver', hex: '#c0c3c7', metal: true, tech: ['perlage'] },
  ],
  techniques: [
    {
      id: 'patch',
      tmin: 2,
      tmax: 30,
      fr: 'Patch cousu ou thermocollé',
      en: 'Sewn or iron-on patch',
      fixedMin: 10,
      perCm: 0.6,
      perCm2: 0,
      supports: ['tissu', 'epais', 'maille', 'cuir'],
      repairs: ['trou', 'tache', 'accroc', 'usure'],
      photos: ['etiquette', 'zone'],
      requires: ['matiere', 'entretien'],
    },
    {
      id: 'broderie',
      tmin: 1,
      tmax: 30,
      fr: 'Broderie',
      en: 'Embroidery',
      fixedMin: 20,
      perCm: 0,
      perCm2: 0.9,
      supports: ['tissu', 'epais', 'maille'],
      repairs: ['tache', 'accroc'],
      photos: ['etiquette', 'zone', 'epaisseur'],
      requires: ['matiere', 'epaisseur', 'doublure'],
    },
    {
      id: 'perlage',
      tmin: 2,
      tmax: 25,
      fr: 'Perlage et sequins',
      en: 'Beading and sequins',
      fixedMin: 15,
      perCm: 0,
      perCm2: 0,
      supports: ['tissu', 'epais'],
      repairs: ['tache'],
      photos: ['etiquette', 'zone', 'envers'],
      requires: ['matiere', 'epaisseur', 'entretien', 'doublure'],
    },
    {
      id: 'applique',
      tmin: 3,
      tmax: 40,
      fr: 'Appliqué de tissu',
      en: 'Fabric appliqué',
      fixedMin: 15,
      perCm: 0.8,
      perCm2: 0,
      supports: ['tissu', 'epais', 'maille'],
      repairs: ['trou', 'tache', 'usure'],
      photos: ['etiquette', 'zone'],
      requires: ['matiere', 'entretien'],
    },
    {
      id: 'sashiko',
      tmin: 3,
      tmax: 30,
      fr: 'Sashiko (réparation visible)',
      en: 'Sashiko (visible mending)',
      fixedMin: 20,
      perCm: 0,
      perCm2: 1.1,
      supports: ['tissu', 'epais'],
      repairs: ['trou', 'usure', 'accroc'],
      photos: ['etiquette', 'zone', 'epaisseur'],
      requires: ['matiere', 'epaisseur'],
    },
    {
      id: 'tissage',
      tmin: 2,
      tmax: 20,
      fr: 'Tissage / reprisage',
      en: 'Weaving / darning',
      fixedMin: 20,
      perCm: 0,
      perCm2: 1.4,
      supports: ['tissu', 'epais', 'maille'],
      repairs: ['trou', 'usure', 'accroc'],
      photos: ['etiquette', 'zone', 'epaisseur'],
      requires: ['matiere', 'epaisseur'],
    },
    {
      id: 'broche',
      tmin: 1,
      tmax: 10,
      fr: 'Broche épinglée',
      en: 'Pinned brooch',
      fixedMin: 2,
      perCm: 0,
      perCm2: 0,
      supports: ['tissu', 'epais', 'maille', 'cuir'],
      repairs: [],
      photos: ['zone'],
      requires: [],
    },
    {
      id: 'clous',
      tmin: 1,
      tmax: 30,
      fr: 'Clous et rivets',
      en: 'Studs and rivets',
      fixedMin: 4,
      perCm: 0,
      perCm2: 0,
      supports: ['tissu', 'epais', 'cuir'],
      repairs: [],
      photos: ['zone', 'epaisseur'],
      requires: ['epaisseur'],
    },
  ],
  matieres: [
    {
      id: 'm1',
      ref: 'PR-NO-2',
      fr: 'Perle rocaille noire',
      en: 'Black seed bead',
      family: 'perle',
      size: '2 mm',
      groupe: 'rocaille-noir',
      color: '#151515',
      cost: 0.02,
      timeMin: 0.3,
      status: 'stock',
      delayDays: 0,
      qty: null,
    },
    {
      id: 'm2',
      ref: 'PR-NO-3',
      fr: 'Perle rocaille noire',
      en: 'Black seed bead',
      family: 'perle',
      size: '3 mm',
      groupe: 'rocaille-noir',
      color: '#151515',
      cost: 0.03,
      timeMin: 0.25,
      status: 'stock',
      delayDays: 0,
      qty: null,
    },
    {
      id: 'm3',
      ref: 'PR-NO-4',
      fr: 'Perle rocaille noire',
      en: 'Black seed bead',
      family: 'perle',
      size: '4 mm',
      groupe: 'rocaille-noir',
      color: '#151515',
      cost: 0.05,
      timeMin: 0.22,
      status: 'fournisseur',
      delayDays: 5,
      qty: null,
    },
    {
      id: 'm4',
      ref: 'SQ-OR-6',
      fr: 'Sequin doré',
      en: 'Gold sequin',
      family: 'sequin',
      size: '6 mm',
      groupe: 'sequin-or',
      color: '#c9a227',
      cost: 0.03,
      timeMin: 0.35,
      status: 'stock',
      delayDays: 0,
      qty: null,
    },
    {
      id: 'm5',
      ref: 'FB-CO-M',
      fr: 'Fil à broder coton',
      en: 'Cotton embroidery thread',
      family: 'fil',
      size: '',
      groupe: '',
      color: '#ffffff',
      cost: 0.15,
      timeMin: 0,
      status: 'stock',
      delayDays: 0,
      qty: null,
    },
    {
      id: 'm6',
      ref: 'FS-BL',
      fr: 'Fil sashiko blanc',
      en: 'White sashiko thread',
      family: 'fil',
      size: '',
      groupe: '',
      color: '#f4f1ea',
      cost: 0.2,
      timeMin: 0,
      status: 'stock',
      delayDays: 0,
      qty: null,
    },
    {
      id: 'm7',
      ref: 'TC-DEN-01',
      fr: 'Chute de denim brut',
      en: 'Raw denim offcut',
      family: 'tissu',
      size: '',
      groupe: '',
      color: '#2b3a55',
      cost: 0.004,
      timeMin: 0,
      status: 'stock',
      delayDays: 0,
      qty: 600,
    },
    {
      id: 'm8',
      ref: 'PR-BL-3',
      fr: 'Perle rocaille blanche nacrée',
      en: 'Pearly white seed bead',
      family: 'perle',
      size: '3 mm',
      lmm: 3.0,
      groupe: 'rocaille-blanc',
      color: '#f1ede4',
      cost: 0.03,
      timeMin: 0.25,
      status: 'stock',
      delayDays: 0,
      qty: null,
    },
    {
      id: 'm9',
      ref: 'PR-OR-3',
      fr: 'Perle rocaille dorée',
      en: 'Gold seed bead',
      family: 'perle',
      size: '3 mm',
      lmm: 3.0,
      groupe: 'rocaille-or',
      color: '#c9a227',
      cost: 0.03,
      timeMin: 0.25,
      status: 'stock',
      delayDays: 0,
      qty: null,
    },
    {
      id: 'm10',
      ref: 'PR-AR-3',
      fr: 'Perle rocaille argentée',
      en: 'Silver seed bead',
      family: 'perle',
      size: '3 mm',
      lmm: 3.0,
      groupe: 'rocaille-argent',
      color: '#bfc3c8',
      cost: 0.03,
      timeMin: 0.25,
      status: 'stock',
      delayDays: 0,
      qty: null,
    },
    {
      id: 'm11',
      ref: 'PR-RO-3',
      fr: 'Perle rocaille rouge',
      en: 'Red seed bead',
      family: 'perle',
      size: '3 mm',
      lmm: 3.0,
      groupe: 'rocaille-rouge',
      color: '#b3202f',
      cost: 0.03,
      timeMin: 0.25,
      status: 'stock',
      delayDays: 0,
      qty: null,
    },
    {
      id: 'm12',
      ref: 'PR-BU-3',
      fr: 'Perle rocaille bleu roi',
      en: 'Royal blue seed bead',
      family: 'perle',
      size: '3 mm',
      lmm: 3.0,
      groupe: 'rocaille-bleu',
      color: '#1d3f9e',
      cost: 0.03,
      timeMin: 0.25,
      status: 'stock',
      delayDays: 0,
      qty: null,
    },
    {
      id: 'm13',
      ref: 'SQ-AR-6',
      fr: 'Sequin argenté',
      en: 'Silver sequin',
      family: 'sequin',
      size: '6 mm',
      lmm: 6.0,
      groupe: 'sequin-argent',
      color: '#c8ccd2',
      cost: 0.04,
      timeMin: 0.35,
      status: 'stock',
      delayDays: 0,
      qty: null,
    },
    {
      id: 'm14',
      ref: 'SQ-NO-6',
      fr: 'Sequin noir',
      en: 'Black sequin',
      family: 'sequin',
      size: '6 mm',
      lmm: 6.0,
      groupe: 'sequin-noir',
      color: '#1a1a1a',
      cost: 0.04,
      timeMin: 0.35,
      status: 'stock',
      delayDays: 0,
      qty: null,
    },
  ],
  univers: [],
  rules: [],
  artisans: [
    { id: 'a1', nom: 'Atelier Lise', techniques: ['broderie', 'perlage', 'sashiko'], capacite: 4, ville: 'Paris' },
    {
      id: 'a2',
      nom: 'Karim, sellier',
      techniques: ['patch', 'clous', 'applique', 'broche'],
      capacite: 6,
      ville: 'Montreuil',
    },
  ],
});
state.REF = REF0();
export function mergeRef(base, s) {
  const r = { ...base, ...s };
  r.settings = { ...base.settings, ...(s.settings || {}) };
  r.settings.coefSupport = { ...base.settings.coefSupport, ...(s.settings?.coefSupport || {}) };
  r.settings.coefZone = { ...base.settings.coefZone, ...(s.settings?.coefZone || {}) };
  for (const k of ['techniques', 'matieres', 'univers', 'rules', 'artisans', 'emplacements', 'fils', 'tissus', 'points', 'inspirations']) if (!Array.isArray(r[k])) r[k] = base[k];
  /* fields added after a referential was saved: taken from the defaults of the same id */
  const fill = (k, fields) =>
    r[k].forEach(x => {
      const b = base[k].find(y => y.id === x.id);
      if (b) for (const f of fields) if (x[f] === undefined && b[f] !== undefined) x[f] = b[f];
    });
  fill('techniques', ['tmin', 'tmax']);
  fill('emplacements', ['maxw']);
  /* version 2 adds the weaving / darning technique, version 3 more bead colours */
  const v = s.settings?.refVersion || 1;
  if (v < 2)
    for (const id of ['tissage']) if (!r.techniques.some(t => t.id === id)) r.techniques.push(base.techniques.find(t => t.id === id));
  if (v < 3)
    for (const id of ['m8', 'm9', 'm10', 'm11', 'm12', 'm13', 'm14'])
      if (!r.matieres.some(m => m.id === id)) r.matieres.push(base.matieres.find(m => m.id === id));
  if (v < 4)
    for (const e of base.emplacements)
      if (['jupe', 'robe', 'sac'].includes(e.kind) && !r.emplacements.some(x => x.id === e.id)) r.emplacements.push(e);
  r.settings.refVersion = 4;
  return r;
}
state.refT = null;
export function saveRef() {
  clearTimeout(state.refT);
  state.refT = setTimeout(() => {
    if (!isStaff()) return;
    settings.set('referential', state.REF).catch(e => toast('Référentiel non enregistré : ' + e.message));
  }, 400);
}
/* a forbidden word or symbol found in a text to embroider (accents and case ignored; words match whole) */
export function forbiddenIn(text) {
  const t = norm(String(text || ''));
  if (!t) return null;
  for (const raw of String(state.REF.settings.motsInterdits || '').split(/[\n,;]+/)) {
    const w = norm(raw.trim());
    if (!w) continue;
    if (/[a-z0-9]/.test(w)) {
      const re = new RegExp('(^|[^a-z0-9])' + w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '($|[^a-z0-9])');
      if (re.test(t)) return raw.trim();
    } else if (t.includes(w)) return raw.trim();
  }
  return null;
}
export const techById = id => state.REF.techniques.find(t => t.id === id);
export const matById = id => state.REF.matieres.find(m => m.id === id);
export const uniById = id => state.REF.univers.find(u => u.id === id);
export const L = o => (o ? (state.LANG === 'en' && o.en) || o.fr || o.nom || o.id || '' : '');
export const dn = d => (d ? (state.LANG === 'en' && d.info?.nom_en) || d.name : '');
export const newKey = p => p + Math.random().toString(36).slice(2, 7);

/* ---------- design defaults (bibliothèque) ---------- */
export function designDefaults(d) {
  const i = info(d);
  if (i.technique === undefined) {
    const n = norm(d.name + ' ' + (d.group || ''));
    i.technique =
      d.cat === 'pins'
        ? /clou|stud|rivet|pyramide/.test(n)
          ? 'clous'
          : 'broche'
        : /perl|sequin/.test(n)
          ? 'perlage'
          : 'patch';
  }
  if (i.valide === undefined) i.valide = !d.ai; // added by the atelier in the admin: offered to clients unless unticked
  if (!Array.isArray(i.univers)) {
    // a new piece joins the universe named like its section, if the atelier created one (never creates it)
    const top = (d.group || '').split(' / ')[0].trim();
    const u = top && top !== AI_GROUP ? uniByName(top) : null;
    i.univers = u ? [u.id] : [];
  }
  if (!Array.isArray(i.zones)) i.zones = [];
  if (!Array.isArray(i.compo)) i.compo = [];
  if (!i.couleur && d.src) colorOf(d);
}
export const uniByName = name => state.REF.univers.find(x => norm(x.fr) === norm(name) || norm(x.en || '') === norm(name));
/* universes of a design that still exist (a deleted universe never counts) */
export const unisOf = d => (d?.info?.univers || []).filter(id => uniById(id));
export function applyDesignDefaults() {
  [...state.lib.parts, ...state.lib.pins].forEach(designDefaults);
}

/* ---------- colours ---------- */
export function colorFamily(hex) {
  const n = parseInt(hex.slice(1), 16),
    r = ((n >> 16) & 255) / 255,
    g = ((n >> 8) & 255) / 255,
    b = (n & 255) / 255;
  const mx = Math.max(r, g, b),
    mn = Math.min(r, g, b),
    l = (mx + mn) / 2,
    d = mx - mn;
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
  let h = 0;
  if (d) {
    if (mx === r) h = 60 * (((g - b) / d) % 6);
    else if (mx === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  if (h < 0) h += 360;
  if (l < 0.16) return 'noir';
  if (l > 0.88 && s < 0.25) return 'blanc';
  if (s < 0.14) return 'gris';
  if (h >= 15 && h < 50 && s < 0.45 && l > 0.6) return 'beige';
  if ((h < 40 || h >= 345) && l < 0.32) return 'marron';
  if (h < 15 || h >= 345) return 'rouge';
  if (h < 40) return 'orange';
  if (h < 68) return 'jaune';
  if (h < 170) return 'vert';
  if (h < 255) return 'bleu';
  if (h < 290) return 'violet';
  return 'rose';
}
export const COLOR_FR = {
  noir: 'Noir',
  blanc: 'Blanc',
  gris: 'Gris',
  beige: 'Beige',
  marron: 'Marron',
  rouge: 'Rouge',
  orange: 'Orange',
  jaune: 'Jaune',
  vert: 'Vert',
  bleu: 'Bleu',
  violet: 'Violet',
  rose: 'Rose',
};
export async function dominant(src, maskOf) {
  const im = await loadImg(src);
  const S = 48;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(im, 0, 0, S, S);
  const d = x.getImageData(0, 0, S, S).data;
  const bins = new Map();
  for (let i = 0; i < S * S; i++) {
    const k = i * 4;
    if (d[k + 3] < 128) continue;
    if (maskOf && maskAt(maskOf, ((i % S) + 0.5) / S, (((i / S) | 0) + 0.5) / S) < 128) continue;
    const key = (d[k] >> 5) + ',' + (d[k + 1] >> 5) + ',' + (d[k + 2] >> 5);
    const v = bins.get(key) || { n: 0, r: 0, g: 0, b: 0 };
    v.n++;
    v.r += d[k];
    v.g += d[k + 1];
    v.b += d[k + 2];
    bins.set(key, v);
  }
  let best = null;
  for (const v of bins.values()) if (!best || v.n > best.n) best = v;
  if (!best) return null;
  const h = v =>
    Math.round(v / best.n)
      .toString(16)
      .padStart(2, '0');
  const hex = '#' + h(best.r) + h(best.g) + h(best.b);
  return { hex, family: colorFamily(hex) };
}
export function colorOf(d) {
  if (d._colP) return;
  d._colP = dominant(d.src)
    .then(c => {
      if (c) {
        info(d).couleur = c.hex;
        d.info.famille = c.family;
      }
    })
    .catch(() => {});
}

export function init() {
  try {
    // older versions kept the referential in localStorage: it is used until the first save in the database
    const s = settings.get('referential') || JSON.parse(localStorage.getItem('encore.ref') || 'null');
    if (s && s.settings) state.REF = mergeRef(REF0(), s);
  } catch (e) {}
}
