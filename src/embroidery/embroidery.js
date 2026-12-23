import { state } from '../core/state.js';
import { BEADS_V, beadMM, relief } from './stitches.js';

/* ================= Broderie : texte ou motif =================
   Two kinds of embroidered elements.
   - Text: the client types a text, picks a font, the letter height in cm, a thread and an emplacement. The text
     is drawn as satin stitch on a canvas. Its settings live in def.info.txt.
   - Motif: a symbol of the catalogue (pieces whose technique is « Broderie »), at a width in cm, in one of the
     Encore threads or in its own colours. Its settings live in def.info.motif.
   Both are then placed like any other piece. Threads (Administration → Broderie) and emplacements
   (Administration → Emplacements) come from the referential; the emplacement decides machine or hand
   embroidery. Forbidden words are refused before anything is drawn.
   A = adapter giving access to the app. */
export function createEmbroidery(A) {
  const $ = A.$;
  const FONTS = [
    {
      id: 'manuscrite',
      short: 'Manuscrite',
      fr: 'Écriture manuscrite',
      en: 'Handwriting',
      css: "'Dancing Script','Segoe Script','Brush Script MT',cursive",
      w: 700,
    },
    {
      id: 'arial',
      short: 'Arial',
      fr: 'Arial',
      en: 'Arial',
      css: "Arial,'Helvetica Neue',Helvetica,sans-serif",
      w: 700,
    },
    {
      id: 'times',
      short: 'Times',
      fr: 'Times New Roman',
      en: 'Times New Roman',
      css: "'Times New Roman',Times,Georgia,serif",
      w: 700,
    },
    {
      id: 'college',
      short: 'Collège',
      fr: 'Collège',
      en: 'College',
      css: "'Graduate','Rockwell','Courier New',serif",
      w: 400,
    },
    {
      id: 'gothique',
      short: 'Gothique',
      fr: 'Gothique',
      en: 'Blackletter',
      css: "'UnifrakturMaguntia','Old English Text MT',serif",
      w: 400,
    },
    {
      id: 'calligraphique',
      short: 'Calligraphie',
      fr: 'Calligraphique',
      en: 'Calligraphy',
      css: "'Great Vibes','Edwardian Script ITC',cursive",
      w: 400,
    },
    {
      id: 'courier',
      short: 'Machine',
      fr: 'Machine à écrire',
      en: 'Typewriter',
      css: "'Courier New',Courier,monospace",
      w: 700,
    },
  ];
  /* threads of earlier versions, still used to redraw embroideries saved with them */
  const LEGACY = [
    { id: 'B5200', fr: 'Blanc', en: 'White', hex: '#fbfbf8' },
    { id: 'ECRU', fr: 'Écru', en: 'Ecru', hex: '#efe6d2' },
    { id: '310', fr: 'Noir', en: 'Black', hex: '#141414' },
    { id: '413', fr: 'Gris anthracite', en: 'Charcoal grey', hex: '#565656' },
    { id: '321', fr: 'Rouge', en: 'Red', hex: '#c72b3b' },
    { id: '351', fr: 'Corail', en: 'Coral', hex: '#e96a67' },
    { id: '444', fr: 'Jaune citron', en: 'Lemon yellow', hex: '#ffd600' },
    { id: '699', fr: 'Vert', en: 'Green', hex: '#056517' },
    { id: '823', fr: 'Bleu marine', en: 'Navy blue', hex: '#213063' },
    { id: 'E3821', fr: 'Or métallisé', en: 'Metallic gold', hex: '#cfa63f', metal: true },
  ];
  /* the Encore threads offered for embroidery */
  const THREADS = () => {
    const l = (A.REF().fils || []).filter(f => (f.tech || []).includes('broderie') && /^#[0-9a-f]{6}$/i.test(f.hex || ''));
    return l.length ? l : LEGACY.slice(2, 3);
  };
  const SIZES = [1, 1.5, 2, 3, 4, 6]; // letter (capital) height in cm
  const MSIZES = [3, 5, 8, 12, 20]; // motif width in cm
  /* emplacement ids of earlier versions */
  const OLD_SPOT = { coeur: 'poitrine-g', droite: 'poitrine-d', haut: 'col', centre: 'poitrine-g', bas: 'taille' };
  const MAXLEN = 60; // the real limit is the width of the emplacement
  const T = { text: '', font: 'manuscrite', h: 2, thread: '310', spot: 'poitrine-g' };
  const M = { of: null, thread: '310', w: 8 };
  let MODE = 'text';
  const L = o => (A.lang() === 'en' && o.en) || o.fr;
  const font = id => FONTS.find(f => f.id === id) || FONTS[0];
  const thread = id => THREADS().find(t => t.id === id) || LEGACY.find(t => t.id === id) || THREADS()[0];
  const isText = p => !!(p && p.def && p.def.info && p.def.info.txt);
  const isMotif = p => !!(p && p.def && p.def.info && p.def.info.motif);
  const kOf = d => d._k || d.info?.txt?.k || 0;
  const spotId = id => OLD_SPOT[id] || id;
  const emps = () => (A.cur() ? A.emps(A.cur()) : []);
  const curEmp = () => {
    const l = emps();
    return l.find(e => e.id === spotId(T.spot)) || l[0] || null;
  };
  const fmtCm = n => (A.lang() === 'en' ? String(n) : String(n).replace('.', ','));

  /* ---------- drawing ---------- */
  const shade = (hex, k) => {
    const n = parseInt(hex.slice(1), 16);
    const f = c => Math.max(0, Math.min(255, Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k)));
    return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
  };
  const canvas = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });
  async function render(t) {
    const f = font(t.font),
      th = thread(t.thread),
      F = 160,
      spec = `${f.w} ${F}px ${f.css}`;
    try {
      await document.fonts.load(spec, t.text);
    } catch (e) {}
    const m = canvas(1, 1).getContext('2d');
    m.font = spec;
    const mt = m.measureText(t.text),
      cap = m.measureText('H').actualBoundingBoxAscent || F * 0.7;
    const asc = Math.max(mt.actualBoundingBoxAscent || F * 0.8, cap),
      desc = Math.max(mt.actualBoundingBoxDescent || 0, F * 0.05);
    const left = mt.actualBoundingBoxLeft || 0,
      right = mt.actualBoundingBoxRight || mt.width;
    const pad = Math.round(F * 0.12),
      W = Math.max(8, Math.ceil(left + right + pad * 2)),
      H = Math.ceil(asc + desc + pad * 2);
    const ox = pad + left,
      oy = pad + asc;
    const c = canvas(W, H),
      x = c.getContext('2d');
    x.font = spec;
    x.fillStyle = th.hex;
    x.fillText(t.text, ox, oy);
    /* satin stitches: thin diagonal threads, alternately catching and losing the light */
    x.globalCompositeOperation = 'source-atop';
    x.save();
    x.translate(W / 2, H / 2);
    x.rotate(-Math.PI / 3);
    const D = Math.hypot(W, H);
    let k = 0;
    for (let i = -D; i < D; i += 2.6, k++) {
      x.fillStyle = k % 2 ? 'rgba(255,255,255,0.2)' : 'rgba(0,0,0,0.14)';
      x.fillRect(i, -D, 1.3, 2 * D);
    }
    x.restore();
    const g = x.createLinearGradient(0, oy - asc, 0, oy + desc);
    g.addColorStop(0, th.metal ? 'rgba(255,248,210,0.55)' : 'rgba(255,255,255,0.2)');
    g.addColorStop(th.metal ? 0.45 : 0.6, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.22)');
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    x.lineWidth = F * 0.035;
    x.strokeStyle = shade(th.hex, -0.4);
    x.strokeText(t.text, ox, oy);
    x.globalCompositeOperation = 'source-over';
    const o = canvas(W, H),
      y = o.getContext('2d');
    y.shadowColor = 'rgba(0,0,0,0.35)';
    y.shadowBlur = F * 0.03;
    y.shadowOffsetY = F * 0.015;
    y.drawImage(c, 0, 0);
    return { src: o.toDataURL('image/png'), ar: W / H, k: W / cap, hk: H / cap };
  }

  /* ---------- size: letter height in cm ↔ width of the piece on the photo ---------- */
  function cmPerPx(g) {
    const c = A.calInfo(g);
    return c ? { s: c.s, approx: false } : { s: 65 / Math.max(g.h, 1), approx: true }; // ~65 cm garment length
  }
  const widthFrac = (g, hcm, k) => Math.min(0.9, Math.max(0.01, (hcm * k) / cmPerPx(g).s / g.w));
  const heightOf = p => {
    const g = A.cur();
    return g && kOf(p.def) ? (p.w * g.w * cmPerPx(g).s) / kOf(p.def) : 0;
  };

  /* ---------- where it goes: the emplacement chosen in the panel ---------- */
  function spotXY() {
    const g = A.cur(),
      e = curEmp();
    return (e && A.empXY(g, e)) || { x: 0.5, y: 0.4 };
  }
  const blocked = () => (MODE === 'text' ? A.forbidden(T.text) : null);

  /* ---------- the element ---------- */
  function names(t) {
    const f = font(t.font),
      th = thread(t.thread);
    return {
      name: `Broderie « ${t.text} » · ${f.fr} · DMC ${th.id} ${th.fr.toLowerCase()} · ${String(t.h).replace('.', ',')} cm`,
      nom_en: `Embroidery “${t.text}” · ${f.en} · DMC ${th.id} ${th.en.toLowerCase()} · ${t.h} cm`,
      description: `Broderie au passé plat, police ${f.fr}, fil DMC ${th.id} (${th.fr}), majuscules de ${String(t.h).replace('.', ',')} cm.`,
    };
  }
  function fillDef(def, t, r) {
    const g = A.cur(),
      th = thread(t.thread),
      n = names(t);
    const wcm = t.h * r.k,
      hcm = t.h * r.hk;
    const fil =
      (A.REF().matieres || []).find(m => m.family === 'fil' && /broder/i.test(m.fr || '')) ||
      (A.REF().matieres || []).find(m => m.family === 'fil');
    Object.assign(def, { name: n.name, src: r.src, ar: r.ar, _k: r.k });
    def.info = Object.assign(def.info || {}, {
      nom_en: n.nom_en,
      description: n.description,
      reference: 'BRD-' + th.id,
      technique: 'broderie',
      valide: true,
      univers: [],
      zones: [],
      largeur: Math.round(wcm * 10) / 10,
      couleur: th.hex,
      famille: A.colorFamily(th.hex),
      /* thread: about 0.4 m per cm² of stitched letters (letters cover about a third of their box) */
      compo: fil ? [{ mat: fil.id, qty: Math.max(1, Math.round(wcm * hcm * 0.3 * 0.4 * 10) / 10), scale: 'prop' }] : [],
      txt: { ...t, k: r.k, hk: r.hk },
    });
    return def;
  }
  async function addNew() {
    const g = A.cur();
    if (!g) return A.toast('Choisissez d’abord un vêtement.');
    const t = { ...T, text: T.text.trim() };
    if (!t.text) {
      $('#txText').focus();
      return A.toast('Écrivez le texte à broder.');
    }
    const bad = A.forbidden(t.text);
    if (bad) return A.toast(`« ${bad} » ne peut pas être brodé. Choisissez un autre texte.`);
    const r = await render(t);
    const def = fillDef(
      { id: 'parts-txt-' + Date.now().toString(36), cat: 'parts', group: 'Broderie texte', path: '', dw: 0.2 },
      t,
      r,
    );
    const at = spotXY(),
      e = curEmp();
    A.addPiece(def, at.x, at.y, { w: widthFrac(g, t.h, r.k), zone: e?.zone || 'plat', spot: e?.id });
    if (cmPerPx(g).approx) A.toast('Vêtement non étalonné : la taille des lettres est approximative.');
  }
  let busy = null,
    hChosen = false;
  async function updateSel() {
    const p = A.sel();
    if (!isText(p)) return;
    /* a size set with the handles is kept, unless a height was just picked */
    if (!hChosen && kOf(p.def)) T.h = Math.round(heightOf(p) * 10) / 10 || T.h;
    hChosen = false;
    const t = { ...T, text: T.text.trim() };
    if (!t.text || A.forbidden(t.text)) return;
    const run = (busy = Symbol());
    const r = await render(t);
    if (run !== busy || A.sel() !== p) return;
    fillDef(p.def, t, r);
    p.w = widthFrac(A.cur(), t.h, r.k);
    A.refreshPiece(p);
  }


  /* ---------- motifs, beads, visible mending: elements sized by their width ---------- */
  const motifs = () => A.motifs();
  const shapes = () => A.shapes();
  /* shapes drawn by the client (Dessiner ma forme): kept for the session, and in the element they made */
  const FREE = new Map();
  const freeShape = (id, src) => {
    if (!FREE.has(id)) FREE.set(id, { id, name: 'Forme libre', src, info: { nom_en: 'Free shape' }, free: true });
    return FREE.get(id);
  };
  const baseOf = id => FREE.get(id) || shapes().find(d => d.id === id) || A.findDef(id);
  const beadsList = () => (A.REF().matieres || []).filter(m => ['perle', 'sequin'].includes(m.family) && m.status !== 'hors');
  const beadOf = id => (A.REF().matieres || []).find(m => m.id === id) || null;
  const pointsList = () => A.REF().points || [];
  const pointOf = id => pointsList().find(x => x.id === id) || pointsList()[0] || null;
  const fabricOf = id => (A.REF().tissus || []).find(x => x.id === id) || null;
  const threadsFor = tech => {
    const l = (A.REF().fils || []).filter(f => (f.tech || []).includes(tech) && /^#[0-9a-f]{6}$/i.test(f.hex || ''));
    return l.length ? l : THREADS();
  };
  const P = { of: null, a: null, b: null, grad: false, w: 8 };
  const R = { point: 'sashiko-lignes', thread: 'B5200', fabric: 'jean-brut', w: 8 };
  const isPerle = p => !!p?.def?.info?.perle;
  const isRep = p => !!p?.def?.info?.reparation;
  const kindOf = p => (isText(p) ? 'text' : isMotif(p) ? 'motif' : isPerle(p) ? 'perle' : isRep(p) ? 'rep' : null);
  const W_OF = { motif: M, perle: P, rep: R };
  const techOf = mode =>
    mode === 'text' || mode === 'motif' ? 'broderie' : mode === 'perle' ? 'perlage' : pointOf(R.point)?.tech || 'sashiko';
  /* size limits: letter height for a text, otherwise the technique's minimum and maximum (cm) */
  function limits(mode) {
    if (mode === 'text') {
      const st = A.REF().settings || {};
      return { min: st.texteHMin || 0, max: st.texteHMax || 99 };
    }
    const t = A.tech(techOf(mode)) || {};
    return { min: t.tmin || 0, max: t.tmax || 99 };
  }

  const loadImage = src =>
    new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = rej;
      im.src = src;
    });
  /* the motif in one thread: its shape filled with the thread, with satin stitches and a light shadow */
  async function renderMotif(base, threadId, cm = 8) {
    const im = await loadImage(base.src);
    const ar = im.naturalWidth / Math.max(1, im.naturalHeight);
    if (!threadId) return { src: base.src, ar };
    const th = thread(threadId),
      S = Math.min(1, 640 / Math.max(im.naturalWidth, im.naturalHeight)),
      W = Math.max(8, Math.round(im.naturalWidth * S)),
      H = Math.max(8, Math.round(im.naturalHeight * S));
    const c = canvas(W, H),
      x = c.getContext('2d');
    x.drawImage(im, 0, 0, W, H);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = th.hex;
    x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'source-atop';
    x.save();
    x.translate(W / 2, H / 2);
    x.rotate(-Math.PI / 3);
    const D = Math.hypot(W, H);
    let k = 0;
    for (let i = -D; i < D; i += 2.6, k++) {
      x.fillStyle = k % 2 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.12)';
      x.fillRect(i, -D, 1.3, 2 * D);
    }
    x.restore();
    const g = x.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, th.metal ? 'rgba(255,248,210,0.5)' : 'rgba(255,255,255,0.16)');
    g.addColorStop(0.55, 'rgba(255,255,255,0)');
    g.addColorStop(1, 'rgba(0,0,0,0.18)');
    x.fillStyle = g;
    x.fillRect(0, 0, W, H);
    /* rows of satin stitch: each one takes the light a little differently */
    x.save();
    x.translate(W / 2, H / 2);
    x.rotate(-Math.PI / 3);
    const B = Math.max(10, W / (cm * 1.6));
    for (let i = -D, n = 0; i < D; i += B, n++) {
      const l = x.createLinearGradient(i, 0, i + B, 0);
      l.addColorStop(0, 'rgba(0,0,0,.2)');
      l.addColorStop(0.35, `rgba(255,255,255,${n % 3 ? 0.13 : 0.2})`);
      l.addColorStop(1, 'rgba(0,0,0,.06)');
      x.fillStyle = l;
      x.fillRect(i, -D, B, 2 * D);
    }
    x.restore();
    x.globalCompositeOperation = 'source-over';
    relief(x, W, H, Math.max(2, W * 0.012));
    const o = canvas(W, H),
      y = o.getContext('2d');
    y.shadowColor = 'rgba(0,0,0,0.3)';
    y.shadowBlur = Math.max(2, W * 0.012);
    y.shadowOffsetY = Math.max(1, W * 0.006);
    y.drawImage(c, 0, 0);
    return { src: o.toDataURL('image/png'), ar };
  }
  const cmTxt = w => String(Math.round(w * 10) / 10).replace('.', ',');
  function motifNames(base, m) {
    const th = m.thread ? thread(m.thread) : null;
    return {
      name: `Motif brodé « ${base.name} »${th ? ` · DMC ${th.id} ${th.fr.toLowerCase()}` : ''} · ${cmTxt(m.w)} cm`,
      nom_en: `Embroidered motif “${base.info?.nom_en || base.name}”${th ? ` · DMC ${th.id} ${th.en.toLowerCase()}` : ''} · ${m.w} cm`,
    };
  }
  function perleNames(base, s) {
    const a = beadOf(s.a),
      b = s.grad ? beadOf(s.b) : null;
    const bd = (m, lang) => (m ? `${lang === 'en' ? m.en || m.fr : m.fr} ${m.size || ''}`.trim().toLowerCase() : '');
    return {
      name: `Broderie perlée « ${base.name} » · ${bd(a)}${b ? ' → ' + bd(b) : ''} · ${cmTxt(s.w)} cm`,
      nom_en: `Beaded embroidery “${base.info?.nom_en || base.name}” · ${bd(a, 'en')}${b ? ' → ' + bd(b, 'en') : ''} · ${s.w} cm`,
    };
  }
  function repNames(s) {
    const pt = pointOf(s.point),
      th = thread(s.thread),
      fb = fabricOf(s.fabric);
    return {
      name: `Réparation visible · ${pt?.fr || ''} · fil ${th.fr.toLowerCase()}${fb ? ' sur ' + fb.fr.toLowerCase() : ''} · ${cmTxt(s.w)} cm`,
      nom_en: `Visible mending · ${pt?.en || pt?.fr || ''} · ${th.en.toLowerCase()} thread${fb ? ' on ' + (fb.en || fb.fr).toLowerCase() : ''} · ${s.w} cm`,
    };
  }
  /* draws the element of a mode with the given settings: { src, ar, counts? } */
  async function renderMode(mode, s) {
    if (mode === 'motif') return renderMotif(baseOf(s.of), s.thread, s.w);
    if (mode === 'perle') {
      const a = beadOf(s.a) || beadsList()[0],
        b = s.grad ? beadOf(s.b) : null;
      return A.beads(baseOf(s.of).src, a, b, s.w);
    }
    const pt = pointOf(s.point);
    return A.mending(pt, thread(s.thread).hex, fabricOf(s.fabric)?.hex || null, s.w, s.w * 0.8);
  }
  function fillMode(mode, def, s, r) {
    if (mode === 'motif') {
      const base = baseOf(s.of),
        th = s.thread ? thread(s.thread) : null,
        n = motifNames(base, s);
      const bi = JSON.parse(JSON.stringify(base.info || {}));
      Object.assign(def, { name: n.name, src: r.src, ar: r.ar });
      def.info = Object.assign(def.info || {}, bi, {
        nom_en: n.nom_en,
        technique: 'broderie',
        valide: true,
        largeur: s.w,
        couleur: th ? th.hex : bi.couleur,
        famille: th ? A.colorFamily(th.hex) : bi.famille,
        reference: base.free ? 'MOT-LIBRE' + (th ? '-' + th.id : '') : (bi.reference || 'MOT') + (th ? '-' + th.id : ''),
        motif: { of: base.id, name: base.name, thread: s.thread, w: s.w, shape: base.free ? base.src : undefined },
      });
    } else if (mode === 'perle') {
      const base = baseOf(s.of),
        a = beadOf(s.a) || beadsList()[0],
        n = perleNames(base, s);
      const bi = JSON.parse(JSON.stringify(base.info || {}));
      Object.assign(def, { name: n.name, src: r.src, ar: r.ar });
      def.info = Object.assign(def.info || {}, {
        nom_en: n.nom_en,
        description: `Perles cousues une à une sur la forme « ${base.name} ».`,
        technique: 'perlage',
        valide: true,
        univers: bi.univers || [],
        zones: bi.zones || [],
        largeur: s.w,
        couleur: a?.color || '#888888',
        famille: A.colorFamily(a?.color || '#888888'),
        reference: 'PER-' + (a?.ref || ''),
        /* beads counted on the drawing, proportional to the surface if the size changes */
        compo: [...(r.counts || new Map())].map(([mat, qty]) => ({ mat, qty, scale: 'surface' })),
        perle: { v: BEADS_V, mm: beadMM(a), of: base.id, name: base.name, a: s.a, b: s.b, grad: s.grad, w: s.w, shape: base.free ? base.src : undefined },
      });
    } else {
      const pt = pointOf(s.point),
        th = thread(s.thread),
        n = repNames(s);
      Object.assign(def, { name: n.name, src: r.src, ar: r.ar });
      def.info = Object.assign(def.info || {}, {
        nom_en: n.nom_en,
        description: `Réparation visible au point « ${pt?.fr || ''} », fil ${th.fr.toLowerCase()}${fabricOf(s.fabric) ? ', tissu ' + fabricOf(s.fabric).fr.toLowerCase() + ' dessous' : ''}.`,
        technique: A.tech(pt?.tech) ? pt.tech : 'sashiko',
        valide: true,
        univers: [],
        zones: [],
        largeur: s.w,
        couleur: th.hex,
        famille: A.colorFamily(th.hex),
        reference: 'REP-' + (pt?.id || ''),
        reparation: { point: s.point, thread: s.thread, fabric: s.fabric, w: s.w },
      });
    }
    return def;
  }
  /* a visible mending asked from the repair step: it goes over the accident, a little wider than it */
  let TARGET = null;
  function target(dm) {
    const g = A.cur();
    if (!g || !dm) return;
    TARGET = { x: dm.x, y: dm.y };
    const w = Math.max(dm.rx * 2 * g.w, dm.ry * 2 * g.h) * cmPerPx(g).s * 1.5;
    const { min, max } = limits('rep');
    R.w = Math.round(Math.min(max, Math.max(min, w || R.w)) * 10) / 10;
    paint();
    A.toast('Choisissez le point, le fil et le tissu, puis « Ajouter la réparation » : elle se posera sur l’accident.');
  }
  const GROUP = { motif: 'Motifs brodés', perle: 'Broderie perlée', rep: 'Réparation visible' };
  const PREFIX = { motif: 'mot', perle: 'per', rep: 'rep' };
  async function addWidthEl(mode, drop = null) {
    const g = A.cur();
    if (!g) return A.toast('Choisissez d’abord un vêtement.');
    const s = { ...W_OF[mode] };
    if ((mode === 'motif' || mode === 'perle') && !(s.of && baseOf(s.of)))
      return A.toast(mode === 'motif' ? 'Choisissez un motif.' : 'Choisissez une forme.');
    if (mode === 'perle' && !beadOf(s.a)) return A.toast('Choisissez une perle.');
    const r = await renderMode(mode, s);
    const def = fillMode(
      mode,
      { id: `parts-${PREFIX[mode]}-` + Date.now().toString(36), cat: 'parts', group: GROUP[mode], path: '', dw: 0.15 },
      s,
      r,
    );
    const tg = drop || (mode === 'rep' ? TARGET : null);
    TARGET = null;
    const at = tg || spotXY(),
      e = tg ? null : curEmp();
    A.addPiece(def, at.x, at.y, { w: widthFrac(g, s.w, 1), zone: e?.zone || 'plat', spot: e?.id });
    if (cmPerPx(g).approx) A.toast('Vêtement non étalonné : la taille est approximative.');
  }
  let wbusy = null,
    wChosen = false;
  async function updateWidthEl() {
    const p = A.sel(),
      mode = kindOf(p);
    if (!mode || mode === 'text' || mode !== MODE) return;
    const g = A.cur(),
      s = W_OF[mode];
    if (!wChosen && g) s.w = Math.round(p.w * g.w * cmPerPx(g).s * 10) / 10 || s.w;
    wChosen = false;
    if ((mode === 'motif' || mode === 'perle') && !baseOf(s.of)) return;
    const run = (wbusy = Symbol());
    const r = await renderMode(mode, { ...s });
    if (run !== wbusy || A.sel() !== p) return;
    fillMode(mode, p.def, { ...s }, r);
    p.w = widthFrac(g, s.w, 1);
    A.refreshPiece(p);
  }
  /* width of a text in cm at the chosen letter height (measured on the drawing, cached) */
  const kCache = new Map();
  function textWidth() {
    const t = { ...T, text: T.text.trim() };
    if (!t.text) return 0;
    const key = t.text + '|' + t.font;
    if (!kCache.has(key)) {
      kCache.set(key, null);
      render(t).then(r => {
        kCache.set(key, r.k);
        paint();
      });
    }
    const k = kCache.get(key);
    return k ? t.h * k : 0;
  }
  /* « too wide for this emplacement » */
  function fitIssue() {
    if (MODE === 'rep' && TARGET) return null;
    const e = curEmp();
    if (!e?.maxw) return null;
    const w = MODE === 'text' ? textWidth() : W_OF[MODE].w;
    if (!w || w <= e.maxw * 1.02) return null;
    return `≈ ${fmtCm(Math.round(w * 10) / 10)} cm : trop large pour « ${L(e)} » (${fmtCm(e.maxw)} cm au plus). ${MODE === 'text' ? 'Réduisez la hauteur des lettres ou le texte.' : 'Réduisez la largeur.'}`;
  }
  /* a size typed by the client, kept within the limits */
  function setSize(mode, v) {
    const n = parseFloat(String(v).replace(',', '.'));
    if (!(n > 0)) return false;
    const { min, max } = limits(mode),
      c = Math.min(max, Math.max(min, n));
    if (c !== n) A.toast(`Entre ${fmtCm(min)} et ${fmtCm(max)} cm pour cette technique.`);
    if (mode === 'text') {
      T.h = Math.round(c * 10) / 10;
      hChosen = true;
    } else {
      W_OF[mode].w = Math.round(c * 10) / 10;
      wChosen = true;
    }
    return true;
  }

  /* ---------- panel ---------- */
  /* tabs: a motif is either embroidered in thread or covered with beads (MODE 'motif' or 'perle') */
  const TABS = [
    ['text', 'Texte'],
    ['motif', 'Motif'],
    ['rep', 'Réparation'],
  ];
  const MODES = [['text'], ['motif'], ['perle'], ['rep']];
  const tabOf = m => (m === 'perle' ? 'motif' : m);
  let lastFinish = 'motif';
  function build() {
    const sec = document.createElement('div');
    sec.className = 'sec emb';
    sec.id = 'embSec';
    sec.innerHTML = `
      <button class="emb-head" type="button" id="embToggle" aria-expanded="false" aria-controls="embBody">
        <svg class="i" viewBox="0 0 24 24"><path d="M4 18c3-1 4-12 7-12s1 9 4 9 3-5 5-5"/><path d="M3 21h18" stroke-dasharray="2 2"/></svg>
        <span><b>Broderie</b><small id="embSub">Texte, motif, perles ou réparation visible</small></span>
        <svg class="i chev" viewBox="0 0 24 24"><path d="m8 10 4 4 4-4"/></svg>
      </button>
      <div class="emb-body" id="embBody" hidden>
        <div class="emb-mode" role="tablist" aria-label="Type de broderie">${TABS.map(([k, l]) => `<button type="button" role="tab" data-mode="${k}">${l}</button>`).join('')}</div>
        <p class="emb-editing" id="embEditing" hidden>Élément sélectionné : vos réglages s’appliquent directement.</p>
        <div id="embText">
          <label class="emb-l" for="txText">Texte</label>
          <input class="input" id="txText" maxlength="${MAXLEN}" placeholder="Votre texte" autocomplete="off">
          <p class="emb-err" id="embErr" role="alert" hidden></p>
          <span class="emb-l">Police</span>
          <div class="emb-fonts" role="radiogroup" aria-label="Police">${FONTS.map(f => `<button type="button" role="radio" data-font="${f.id}" title="${f.fr}" style="font-family:${f.css.replace(/"/g, '&quot;')};font-weight:${f.w}"><span class="pv">Aa</span><small>${f.short}</small></button>`).join('')}</div>
          <span class="emb-l">Hauteur des lettres <small id="embH"></small></span>
          <div class="emb-chips" role="radiogroup" aria-label="Hauteur des lettres">${SIZES.map(v => `<button type="button" role="radio" data-h="${v}">${fmtCm(v)} cm</button>`).join('')}<label class="emb-free">Autre <input class="input" id="txHin" inputmode="decimal" aria-label="Autre hauteur en cm"> cm</label></div>
        </div>
        <div id="embMotif" hidden>
          <span class="emb-l">Motif</span>
          <div class="emb-motifs" id="embMotifs"></div>
          <p class="emb-hint" id="embMotifNone" hidden>Aucun motif au catalogue pour l’instant.</p>
          <button class="btn emb-draw" type="button" id="embDraw">Dessiner ma forme</button>
          <span class="emb-l">Réalisation</span>
          <div class="emb-mode emb-seg" role="radiogroup" aria-label="Réalisation"><button type="button" role="radio" data-finish="motif">Brodé au fil</button><button type="button" role="radio" data-finish="perle">Perlé</button></div>
          <div id="embPerle" hidden>
            <span class="emb-l">Couleur</span>
            <div class="emb-mode emb-seg" role="radiogroup" aria-label="Couleur"><button type="button" role="radio" data-grad="0">Unie</button><button type="button" role="radio" data-grad="1">Dégradé</button></div>
            <span class="emb-l"><span id="embBeadAL">Perle</span> <small id="embBeadA"></small></span>
            <div class="emb-beads" role="radiogroup" aria-label="Perle" id="embBeadsA"></div>
            <div id="embGradB" hidden>
              <span class="emb-l">Jusqu’à <small id="embBeadB"></small></span>
              <div class="emb-beads" role="radiogroup" aria-label="Deuxième perle" id="embBeadsB"></div>
            </div>
            <p class="emb-hint" id="embBeadNone" hidden>Aucune perle dans les matières (famille perle ou sequin).</p>
          </div>
        </div>
        <div id="embRep" hidden>
          <span class="emb-l">Point</span>
          <div class="emb-chips" role="radiogroup" aria-label="Point" id="embPoints"></div>
          <span class="emb-l">Tissu dessous <small id="embFab"></small></span>
          <div class="emb-threads" role="radiogroup" aria-label="Tissu dessous" id="embFabrics"></div>
        </div>
        <div id="embWidth" hidden>
          <span class="emb-l">Largeur <small id="embMW"></small></span>
          <div class="emb-chips" role="radiogroup" aria-label="Largeur">${MSIZES.map(v => `<button type="button" role="radio" data-mw="${v}">${fmtCm(v)} cm</button>`).join('')}<label class="emb-free">Autre <input class="input" id="embWin" inputmode="decimal" aria-label="Autre largeur en cm"> cm</label></div>
        </div>
        <div id="embThreadBox">
          <span class="emb-l">Fil <small id="embThread"></small></span>
          <div class="emb-threads" role="radiogroup" aria-label="Fil" id="embThreads"></div>
        </div>
        <span class="emb-l">Emplacement</span>
        <div class="emb-chips" role="radiogroup" aria-label="Emplacement" id="embSpots"></div>
        <p class="emb-exec" id="embExec"></p>
        <p class="emb-err" id="embFit" role="alert" hidden></p>
        <p class="emb-hint">Vous pouvez ensuite déplacer et tourner l’élément directement sur le vêtement.</p>
        <button class="btn primary emb-add" type="button" id="embAdd">Ajouter la broderie</button>
      </div>`;
    const anchor = $('#q') && $('#q').closest('.sec');
    if (anchor) anchor.after(sec);
    else $('.panel.right').prepend(sec);
  }
  /* lists built from the referential and the catalogue: redrawn only when they change */
  const sig = {};
  const put = (id, key, html) => {
    if (sig[id] !== key) {
      sig[id] = key;
      $('#' + id).innerHTML = html;
    }
  };
  const swatch = (attr, id, title, hex, extra = '') =>
    `<button type="button" role="radio" ${attr}="${A.esc(id)}" title="${A.esc(title)}" aria-label="${A.esc(title)}" style="--th:${hex}" class="${extra}"></button>`;
  const shapeGrid = (list, attr) => {
    const groups = new Map();
    for (const d of list) {
      const k = d.free ? 'Vos formes' : A.uniName((d.info?.univers || [])[0]) || d.group || 'Autres motifs';
      if (!groups.has(k)) groups.set(k, []);
      groups.get(k).push(d);
    }
    return [...groups]
      .map(
        ([k, l]) =>
          `<div class="emb-mg"><small>${A.esc(k)}</small><div class="emb-mgrid">${l
            .map(
              d =>
                `<button type="button" role="radio" draggable="true" ${attr}="${A.esc(d.id)}" title="${A.esc(A.dn(d))}"><img alt="" draggable="false" src="${A.esc(d.src)}"><span>${A.esc(A.dn(d))}</span></button>`,
            )
            .join('')}</div></div>`,
      )
      .join('');
  };
  function lists() {
    const tech = MODE === 'rep' ? 'sashiko' : 'broderie';
    const th = tech === 'sashiko' ? threadsFor('sashiko') : THREADS();
    put(
      'embThreads',
      th.map(t => t.id + t.hex).join() + MODE,
      (MODE === 'motif' ? swatch('data-thread', '', 'Couleurs d’origine', '#888', 'orig') : '') +
        th.map(t => swatch('data-thread', t.id, `DMC ${t.id} · ${t.fr}`, t.hex, t.metal ? 'metal' : '')).join(''),
    );
    const g = A.cur(),
      es = emps();
    put(
      'embSpots',
      es.map(e => e.id + L(e) + (g ? A.empAvailable(g, e) : '')).join(),
      es
        .map(e => {
          const ok = !g || A.empAvailable(g, e);
          return `<button type="button" role="radio" data-spot="${A.esc(e.id)}"${ok ? '' : ' disabled title="Ajoutez une photo montrant aussi le dos"'}>${A.esc(L(e))}</button>`;
        })
        .join(''),
    );
    const ms = [...FREE.values(), ...motifs()];
    put('embMotifs', ms.map(d => d.id + d.src.length).join(), shapeGrid(ms, 'data-motif'));
    $('#embMotifNone').hidden = ms.length > 0;
    const bl = beadsList();
    const beadBtns = attr =>
      bl
        .map(
          m =>
            `<button type="button" role="radio" ${attr}="${A.esc(m.id)}" title="${A.esc(`${L(m)} ${m.size || ''}`)}" style="--th:${A.esc(m.color || '#888')}" class="${m.family}">${m.img ? `<img alt="" src="${A.esc(m.img)}">` : '<i></i>'}<small>${A.esc(m.size || '')}</small></button>`,
        )
        .join('');
    const bk = bl.map(m => m.id + m.color + m.size + (m.img ? 1 : 0)).join();
    put('embBeadsA', bk, beadBtns('data-bead'));
    put('embBeadsB', bk, beadBtns('data-beadb'));
    $('#embBeadNone').hidden = bl.length > 0;
    const pts = pointsList();
    put(
      'embPoints',
      pts.map(x => x.id + L(x)).join(),
      pts.map(x => `<button type="button" role="radio" data-point="${A.esc(x.id)}">${A.esc(L(x))}</button>`).join(''),
    );
    const fabs = A.REF().tissus || [];
    put(
      'embFabrics',
      fabs.map(x => x.id + x.hex).join(),
      swatch('data-fabric', '', 'Sans tissu', '#fff', 'none') + fabs.map(x => swatch('data-fabric', x.id, L(x), x.hex)).join(''),
    );
  }
  function paint() {
    lists();
    const p = A.sel(),
      editing = kindOf(p) === MODE,
      wide = MODE !== 'text';
    $('#embBody')
      .querySelectorAll('[data-mode]')
      .forEach(b => b.setAttribute('aria-selected', String(b.dataset.mode === tabOf(MODE))));
    $('#embText').hidden = MODE !== 'text';
    $('#embMotif').hidden = tabOf(MODE) !== 'motif';
    $('#embPerle').hidden = MODE !== 'perle';
    $('#embRep').hidden = MODE !== 'rep';
    $('#embWidth').hidden = !wide;
    $('#embThreadBox').hidden = MODE === 'perle';
    $('#embEditing').hidden = !editing;
    const ADD = {
      text: ['Ajouter la broderie', 'Ajouter une autre broderie'],
      motif: ['Ajouter le motif', 'Ajouter un autre motif'],
      perle: ['Ajouter la broderie perlée', 'Ajouter une autre broderie perlée'],
      rep: ['Ajouter la réparation', 'Ajouter une autre réparation'],
    };
    $('#embAdd').textContent = ADD[MODE][editing ? 1 : 0];
    if ($('#txText') !== document.activeElement) $('#txText').value = T.text;
    const bad = blocked();
    $('#embErr').hidden = !bad;
    $('#embErr').textContent = bad ? `« ${bad} » ne peut pas être brodé. Choisissez un autre texte.` : '';
    const fit = fitIssue();
    $('#embFit').hidden = !fit;
    $('#embFit').textContent = fit || '';
    $('#embAdd').disabled =
      !!bad ||
      !!fit ||
      (MODE === 'motif' && !M.of) ||
      (MODE === 'perle' && !(P.of && beadOf(P.a)));
    const mark = (sel, key, v) =>
      $('#embBody')
        .querySelectorAll(sel)
        .forEach(b => b.setAttribute('aria-checked', String(b.dataset[key] === String(v ?? ''))));
    mark('[data-font]', 'font', T.font);
    mark('[data-thread]', 'thread', MODE === 'motif' ? M.thread : MODE === 'rep' ? R.thread : T.thread);
    mark('[data-spot]', 'spot', curEmp()?.id);
    mark('[data-motif]', 'motif', MODE === 'perle' ? P.of : M.of);
    mark('[data-finish]', 'finish', MODE);
    mark('[data-bead]', 'bead', P.a);
    mark('[data-beadb]', 'beadb', P.b);
    mark('[data-grad]', 'grad', P.grad ? '1' : '0');
    mark('[data-point]', 'point', R.point);
    mark('[data-fabric]', 'fabric', R.fabric);
    $('#embBody')
      .querySelectorAll('[data-h]')
      .forEach(b => b.setAttribute('aria-checked', String(+b.dataset.h === +T.h)));
    const w = wide ? W_OF[MODE].w : 0;
    $('#embBody')
      .querySelectorAll('[data-mw]')
      .forEach(b => b.setAttribute('aria-checked', String(+b.dataset.mw === +w)));
    if ($('#txHin') !== document.activeElement) $('#txHin').value = SIZES.includes(+T.h) ? '' : fmtCm(T.h);
    if ($('#embWin') !== document.activeElement) $('#embWin').value = wide && !MSIZES.includes(+w) ? fmtCm(w) : '';
    const tid = MODE === 'motif' ? M.thread : MODE === 'rep' ? R.thread : T.thread;
    const th = tid ? thread(tid) : null;
    $('#embThread').textContent = th ? `DMC ${th.id} · ${L(th)}` : 'Couleurs d’origine';
    const a = beadOf(P.a),
      b = beadOf(P.b);
    $('#embBeadAL').textContent = P.grad ? 'De' : 'Perle';
    $('#embBeadA').textContent = a ? `${L(a)} ${a.size || ''}` : '';
    $('#embBeadB').textContent = b ? `${L(b)} ${b.size || ''}` : '';
    $('#embGradB').hidden = !P.grad;
    $('#embFab').textContent = fabricOf(R.fabric) ? L(fabricOf(R.fabric)) : 'Sans tissu';
    const e = curEmp();
    $('#embExec').textContent =
      MODE === 'perle'
        ? 'Perles cousues à la main, une à une.'
        : MODE === 'rep'
          ? 'Réparation faite à la main.'
          : e
            ? e.broderie === 'main'
              ? 'Brodé à la main à cet emplacement : comptez quelques jours de plus.'
              : 'Brodé à la machine à cet emplacement.'
            : '';
    const g = A.cur();
    if (MODE === 'text') {
      if (editing && g) {
        const h = heightOf(p);
        $('#embH').textContent = (cmPerPx(g).approx ? '≈ ' : '') + fmtCm(Math.round(h * 10) / 10) + ' cm';
      } else $('#embH').textContent = g && cmPerPx(g).approx ? 'taille approximative' : '';
    } else {
      const lim = limits(MODE);
      $('#embMW').textContent =
        editing && g
          ? (cmPerPx(g).approx ? '≈ ' : '') + fmtCm(Math.round(p.w * g.w * cmPerPx(g).s * 10) / 10) + ' cm'
          : lim.max < 99
            ? `${fmtCm(lim.min)} à ${fmtCm(lim.max)} cm`
            : '';
    }
  }
  let lastSel = null;
  function sync() {
    if (!$('#embSec')) return;
    const p = A.sel(),
      kind = kindOf(p);
    if (p !== lastSel) {
      lastSel = p;
      if (kind) {
        const i = p.def.info;
        if (kind === 'text') Object.assign(T, i.txt);
        if (i.motif?.shape) freeShape(i.motif.of, i.motif.shape);
        if (i.perle?.shape) freeShape(i.perle.of, i.perle.shape);
        if (kind === 'motif') Object.assign(M, { of: i.motif.of, thread: i.motif.thread, w: i.motif.w });
        if (kind === 'perle') Object.assign(P, { of: i.perle.of, a: i.perle.a, b: i.perle.b, grad: !!i.perle.grad, w: i.perle.w });
        if (kind === 'rep') Object.assign(R, i.reparation);
        MODE = kind;
        open(true);
        if (A.cur()) {
          const e = A.spotOf(p, A.cur());
          if (e) T.spot = e.id;
        }
      }
    }
    /* resized with the handles: the record follows (name, size in cm) without redrawing */
    if (kind === 'text' && kOf(p.def) && A.cur()) {
      const h = Math.round(heightOf(p) * 10) / 10;
      if (h > 0 && Math.abs(h - p.def.info.txt.h) >= 0.1) {
        const t = { ...p.def.info.txt, h };
        Object.assign(p.def, { name: names(t).name });
        Object.assign(p.def.info, {
          nom_en: names(t).nom_en,
          description: names(t).description,
          largeur: Math.round(h * kOf(p.def) * 10) / 10,
          txt: t,
        });
      }
    } else if (kind && kind !== 'text' && A.cur()) {
      const g = A.cur(),
        w = Math.round(p.w * g.w * cmPerPx(g).s * 10) / 10;
      const key = { motif: 'motif', perle: 'perle', rep: 'reparation' }[kind],
        s = p.def.info[key];
      if (w > 0 && Math.abs(w - s.w) >= 0.1) {
        s.w = w;
        p.def.info.largeur = w;
        if (kind === 'motif' && baseOf(s.of)) Object.assign(p.def, { name: motifNames(baseOf(s.of), s).name });
        if (kind === 'perle' && baseOf(s.of)) Object.assign(p.def, { name: perleNames(baseOf(s.of), s).name });
        if (kind === 'rep') Object.assign(p.def, { name: repNames(s).name });
      }
    }
    paint();
  }
  function open(on) {
    $('#embBody').hidden = !on;
    $('#embToggle').setAttribute('aria-expanded', String(on));
    $('#embSec').classList.toggle('open', on);
    if (on) paint();
  }
  function wire() {
    $('#embToggle').addEventListener('click', () => open($('#embBody').hidden));
    $('#txText').addEventListener('input', e => {
      T.text = e.target.value.slice(0, MAXLEN);
      paint();
      clearTimeout(wire.t);
      wire.t = setTimeout(updateSel, 220);
    });
    $('#txText').addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        if (!isText(A.sel())) addNew();
      }
    });
    $('#txHin').addEventListener('change', e => {
      if (setSize('text', e.target.value)) {
        paint();
        updateSel();
      }
    });
    $('#embWin').addEventListener('change', e => {
      if (setSize(MODE, e.target.value)) {
        paint();
        updateWidthEl();
      }
    });
    $('#embBody').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.id === 'embAdd' || b.disabled) return;
      const d = b.dataset;
      if (d.mode) return setMode(d.mode === 'motif' ? lastFinish : d.mode);
      if (d.finish) {
        /* same motif, embroidered in thread or beaded */
        if (d.finish === 'perle') P.of = M.of || P.of;
        else M.of = P.of || M.of;
        setMode(d.finish);
        return updateWidthEl();
      }
      if (d.font) T.font = d.font;
      else if (d.h) {
        T.h = +d.h;
        hChosen = true;
      } else if (d.mw) {
        if (W_OF[MODE]) W_OF[MODE].w = +d.mw;
        wChosen = true;
      } else if (d.motif) {
        M.of = d.motif;
        P.of = d.motif;
      }
      else if (d.bead) P.a = d.bead;
      else if (d.beadb) P.b = d.beadb;
      else if (d.grad) {
        P.grad = d.grad === '1';
        if (P.grad && !P.b) P.b = (beadsList().find(m => m.id !== P.a) || beadsList()[0])?.id;
      } else if (d.point) R.point = d.point;
      else if (d.fabric !== undefined) R.fabric = d.fabric;
      else if (d.thread !== undefined) {
        if (MODE === 'motif') M.thread = d.thread;
        else if (MODE === 'rep') R.thread = d.thread || R.thread;
        else if (d.thread) T.thread = d.thread;
      } else if (d.spot) {
        T.spot = d.spot;
        const p = A.sel(),
          e = curEmp();
        /* the selected element moves only if it is of the kind being edited */
        if (kindOf(p) === MODE && A.cur() && e && A.moveTo(p, A.cur(), e)) {
          if (isText(p)) p.def.info.txt.spot = e.id;
          A.refreshPiece(p);
        }
        return paint();
      } else return;
      paint();
      if (MODE === 'text') updateSel();
      else updateWidthEl();
    });
    $('#embAdd').addEventListener('click', () => (MODE === 'text' ? addNew() : addWidthEl(MODE)));
    $('#embDraw').addEventListener('click', async () => {
      const src = await A.draw.open();
      if (!src) return;
      const id = 'free-' + Date.now().toString(36);
      freeShape(id, src);
      M.of = id;
      P.of = id;
      paint();
    });
    /* drag a motif or a shape onto the garment: it is added where it is dropped */
    const DT = 'application/x-encore-emb';
    $('#embBody').addEventListener('dragstart', e => {
      const b = e.target.closest('[data-motif]');
      if (!b) return;
      const mode = MODE === 'perle' ? 'perle' : 'motif';
      e.dataTransfer.setData(DT, JSON.stringify({ mode, id: b.dataset.motif }));
      e.dataTransfer.effectAllowed = 'copy';
      const im = b.querySelector('img');
      if (im) e.dataTransfer.setDragImage(im, im.width / 2, im.height / 2);
    });
    const cv = document.getElementById('canvas'),
      st = document.getElementById('stage');
    const ours = e => [...(e.dataTransfer?.types || [])].includes(DT);
    cv.addEventListener(
      'dragover',
      e => {
        if (!ours(e)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        e.dataTransfer.dropEffect = 'copy';
        st.classList.add('drop-piece');
      },
      true,
    );
    cv.addEventListener(
      'dragleave',
      e => {
        if (ours(e) && e.target === cv) st.classList.remove('drop-piece');
      },
      true,
    );
    cv.addEventListener(
      'drop',
      e => {
        if (!ours(e)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        st.classList.remove('drop-piece');
        let d;
        try {
          d = JSON.parse(e.dataTransfer.getData(DT));
        } catch (err) {
          return;
        }
        const R = st.getBoundingClientRect();
        if (st.hidden || !R.width) return;
        const x = (e.clientX - R.left) / R.width,
          y = (e.clientY - R.top) / R.height;
        if (x < 0 || y < 0 || x > 1 || y > 1) return;
        M.of = d.id;
        P.of = d.id;
        if (MODE !== d.mode) setMode(d.mode);
        else paint();
        addWidthEl(d.mode, { x, y });
      },
      true,
    );
    /* fonts used on the canvas: warm them up so the first drawing uses the right face */
    FONTS.forEach(f => {
      try {
        document.fonts.load(`${f.w} 40px ${f.css}`, 'Aa');
      } catch (e) {}
    });
  }
  function setMode(m) {
    MODE = MODES.some(([k]) => k === m) ? m : 'text';
    if (MODE === 'motif' || MODE === 'perle') lastFinish = MODE;
    if (MODE === 'motif' && !M.of) M.of = P.of || motifs()[0]?.id || null;
    if (MODE === 'perle') {
      if (!P.of) P.of = M.of || shapes()[0]?.id || null;
      if (!beadOf(P.a) && beadsList().length) P.a = beadsList()[0].id;
    }
    if (MODE === 'rep' && !pointOf(R.point)) R.point = pointsList()[0]?.id;
    if (MODE === 'rep' && !threadsFor('sashiko').some(t => t.id === R.thread)) R.thread = threadsFor('sashiko')[0]?.id;
    paint();
  }
  /* checks: Encore reviews every typed text before it is embroidered */
  function issues(g) {
    return (g?.pieces || []).filter(isText).map(p => ({
      level: 'warn',
      msg: `Texte brodé « ${p.def.info.txt.text} » : relu par Encore avant la réalisation.`,
      pieces: [p.id],
    }));
  }
  return {
    init() {
      build();
      wire();
      paint();
    },
    sync,
    issues,
    isText,
    isMotif,
    isEmb: p => !!kindOf(p),
    target,
    setMode,
    open,
    motifCount: () => motifs().length,
    /* beads drawn by an older version of the app: the same ones, with today's drawing */
    async refresh(pieces) {
      for (const p of pieces) {
        const s = p.def.info?.perle;
        if (!s || s.v === BEADS_V) continue;
        try {
          if (s.shape) freeShape(s.of, s.shape);
          if (!baseOf(s.of)) continue;
          const w = p.w;
          fillMode('perle', p.def, s, await renderMode('perle', s));
          p.w = w;
          A.refreshPiece(p);
        } catch (e) {
          console.warn('perles', e);
        }
      }
    },
  };
}
state.emb = null;
state.rtabs = null;
state.guide = null;
export function guideSync() {
  if (state.guide) state.guide.sync();
}
