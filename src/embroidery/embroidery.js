import { state } from '../core/state.js';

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
  const MAXLEN = 40;
  const T = { text: '', font: 'manuscrite', h: 2, thread: '310', spot: 'poitrine-g' };
  const M = { of: null, thread: '310', w: 8 };
  let MODE = 'text';
  const L = o => (A.lang() === 'en' && o.en) || o.fr;
  const font = id => FONTS.find(f => f.id === id) || FONTS[0];
  const thread = id => THREADS().find(t => t.id === id) || LEGACY.find(t => t.id === id) || THREADS()[0];
  const isText = p => !!(p && p.def && p.def.info && p.def.info.txt);
  const isMotif = p => !!(p && p.def && p.def.info && p.def.info.motif);
  const isEmb = p => isText(p) || isMotif(p);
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


  /* ---------- motifs ---------- */
  const motifs = () => A.motifs();
  const baseOf = id => motifs().find(d => d.id === id) || A.findDef(id);
  const loadImage = src =>
    new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = rej;
      im.src = src;
    });
  /* the motif in one thread: its shape filled with the thread, with satin stitches and a light shadow */
  async function renderMotif(base, threadId) {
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
    x.globalCompositeOperation = 'source-over';
    const o = canvas(W, H),
      y = o.getContext('2d');
    y.shadowColor = 'rgba(0,0,0,0.3)';
    y.shadowBlur = Math.max(2, W * 0.012);
    y.shadowOffsetY = Math.max(1, W * 0.006);
    y.drawImage(c, 0, 0);
    return { src: o.toDataURL('image/png'), ar };
  }
  function motifNames(base, m) {
    const th = m.thread ? thread(m.thread) : null,
      cm = String(m.w).replace('.', ',');
    return {
      name: `Motif brodé « ${base.name} »${th ? ` · DMC ${th.id} ${th.fr.toLowerCase()}` : ''} · ${cm} cm`,
      nom_en: `Embroidered motif “${base.info?.nom_en || base.name}”${th ? ` · DMC ${th.id} ${th.en.toLowerCase()}` : ''} · ${m.w} cm`,
    };
  }
  function fillMotif(def, base, m, r) {
    const th = m.thread ? thread(m.thread) : null,
      n = motifNames(base, m);
    const bi = JSON.parse(JSON.stringify(base.info || {}));
    Object.assign(def, { name: n.name, src: r.src, ar: r.ar });
    def.info = Object.assign(def.info || {}, bi, {
      nom_en: n.nom_en,
      technique: 'broderie',
      valide: true,
      largeur: m.w,
      couleur: th ? th.hex : bi.couleur,
      famille: th ? A.colorFamily(th.hex) : bi.famille,
      reference: (bi.reference || 'MOT') + (th ? '-' + th.id : ''),
      motif: { of: base.id, name: base.name, thread: m.thread, w: m.w },
    });
    return def;
  }
  async function addMotif() {
    const g = A.cur();
    if (!g) return A.toast('Choisissez d’abord un vêtement.');
    const base = M.of && baseOf(M.of);
    if (!base) return A.toast('Choisissez un motif.');
    const m = { ...M };
    const r = await renderMotif(base, m.thread);
    const def = fillMotif(
      { id: 'parts-mot-' + Date.now().toString(36), cat: 'parts', group: 'Motifs brodés', path: '', dw: 0.15 },
      base,
      m,
      r,
    );
    const at = spotXY(),
      e = curEmp();
    A.addPiece(def, at.x, at.y, { w: widthFrac(g, m.w, 1), zone: e?.zone || 'plat', spot: e?.id });
    if (cmPerPx(g).approx) A.toast('Vêtement non étalonné : la taille du motif est approximative.');
  }
  let mbusy = null,
    wChosen = false;
  async function updateMotif() {
    const p = A.sel();
    if (!isMotif(p)) return;
    const g = A.cur();
    if (!wChosen && g) M.w = Math.round(p.w * g.w * cmPerPx(g).s * 10) / 10 || M.w;
    wChosen = false;
    const base = baseOf(M.of || p.def.info.motif.of);
    if (!base) return;
    const run = (mbusy = Symbol());
    const r = await renderMotif(base, M.thread);
    if (run !== mbusy || A.sel() !== p) return;
    fillMotif(p.def, base, { ...M, of: base.id }, r);
    p.w = widthFrac(g, M.w, 1);
    A.refreshPiece(p);
  }

  /* ---------- panel ---------- */
  function build() {
    const sec = document.createElement('div');
    sec.className = 'sec emb';
    sec.id = 'embSec';
    sec.innerHTML = `
      <button class="emb-head" type="button" id="embToggle" aria-expanded="false" aria-controls="embBody">
        <svg class="i" viewBox="0 0 24 24"><path d="M4 18c3-1 4-12 7-12s1 9 4 9 3-5 5-5"/><path d="M3 21h18" stroke-dasharray="2 2"/></svg>
        <span><b>Broderie</b><small id="embSub">Un texte ou un motif, brodés au fil</small></span>
        <svg class="i chev" viewBox="0 0 24 24"><path d="m8 10 4 4 4-4"/></svg>
      </button>
      <div class="emb-body" id="embBody" hidden>
        <div class="emb-mode" role="tablist" aria-label="Type de broderie">
          <button type="button" role="tab" data-mode="text">Texte</button><button type="button" role="tab" data-mode="motif">Motif</button>
        </div>
        <p class="emb-editing" id="embEditing" hidden>Broderie sélectionnée : vos réglages s’appliquent directement.</p>
        <div id="embText">
          <label class="emb-l" for="txText">Texte</label>
          <input class="input" id="txText" maxlength="${MAXLEN}" placeholder="Votre texte" autocomplete="off">
          <p class="emb-err" id="embErr" role="alert" hidden></p>
          <span class="emb-l">Police</span>
          <div class="emb-fonts" role="radiogroup" aria-label="Police">${FONTS.map(f => `<button type="button" role="radio" data-font="${f.id}" title="${f.fr}" style="font-family:${f.css.replace(/"/g, '&quot;')};font-weight:${f.w}"><span class="pv">Aa</span><small>${f.short}</small></button>`).join('')}</div>
          <span class="emb-l">Hauteur des lettres <small id="embH"></small></span>
          <div class="emb-chips" role="radiogroup" aria-label="Hauteur des lettres">${SIZES.map(s => `<button type="button" role="radio" data-h="${s}">${fmtCm(s)} cm</button>`).join('')}</div>
        </div>
        <div id="embMotif" hidden>
          <span class="emb-l">Motif</span>
          <div class="emb-motifs" id="embMotifs"></div>
          <p class="emb-hint" id="embMotifNone" hidden>Aucun motif au catalogue pour l’instant.</p>
          <span class="emb-l">Largeur <small id="embMW"></small></span>
          <div class="emb-chips" role="radiogroup" aria-label="Largeur">${MSIZES.map(s => `<button type="button" role="radio" data-mw="${s}">${fmtCm(s)} cm</button>`).join('')}</div>
        </div>
        <span class="emb-l">Fil <small id="embThread"></small></span>
        <div class="emb-threads" role="radiogroup" aria-label="Fil" id="embThreads"></div>
        <span class="emb-l">Emplacement</span>
        <div class="emb-chips" role="radiogroup" aria-label="Emplacement" id="embSpots"></div>
        <p class="emb-exec" id="embExec"></p>
        <p class="emb-hint">Vous pouvez ensuite déplacer et tourner la broderie directement sur le vêtement.</p>
        <button class="btn primary emb-add" type="button" id="embAdd">Ajouter la broderie</button>
      </div>`;
    const anchor = $('#q') && $('#q').closest('.sec');
    if (anchor) anchor.after(sec);
    else $('.panel.right').prepend(sec);
  }
  /* threads, emplacements and motifs come from the referential and the catalogue: redrawn when they change */
  let sigT = '',
    sigS = '',
    sigM = '';
  function lists() {
    const th = THREADS(),
      motif = MODE === 'motif';
    const st = th.map(t => t.id + t.hex).join() + motif;
    if (st !== sigT) {
      sigT = st;
      $('#embThreads').innerHTML =
        (motif
          ? `<button type="button" role="radio" data-thread="" class="orig" title="Couleurs d’origine" aria-label="Couleurs d’origine"></button>`
          : '') +
        th
          .map(
            t =>
              `<button type="button" role="radio" data-thread="${A.esc(t.id)}" title="DMC ${A.esc(t.id)} · ${A.esc(t.fr)}" aria-label="DMC ${A.esc(t.id)} ${A.esc(t.fr)}" style="--th:${t.hex}" class="${t.metal ? 'metal' : ''}"></button>`,
          )
          .join('');
    }
    const g = A.cur(),
      es = emps();
    const ss = es.map(e => e.id + L(e) + (g ? A.empAvailable(g, e) : '')).join();
    if (ss !== sigS) {
      sigS = ss;
      $('#embSpots').innerHTML = es
        .map(e => {
          const ok = !g || A.empAvailable(g, e);
          return `<button type="button" role="radio" data-spot="${A.esc(e.id)}"${ok ? '' : ' disabled title="Ajoutez une photo montrant aussi le dos"'}>${A.esc(L(e))}</button>`;
        })
        .join('');
    }
    const ms = motifs();
    const sm = ms.map(d => d.id + d.src).join();
    if (sm !== sigM) {
      sigM = sm;
      const groups = new Map();
      for (const d of ms) {
        const k = A.uniName((d.info?.univers || [])[0]) || 'Autres motifs';
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(d);
      }
      $('#embMotifs').innerHTML = [...groups]
        .map(
          ([k, l]) =>
            `<div class="emb-mg"><small>${A.esc(k)}</small><div class="emb-mgrid">${l
              .map(
                d =>
                  `<button type="button" role="radio" data-motif="${A.esc(d.id)}" title="${A.esc(A.dn(d))}"><img alt="" src="${A.esc(d.src)}"><span>${A.esc(A.dn(d))}</span></button>`,
              )
              .join('')}</div></div>`,
        )
        .join('');
      $('#embMotifNone').hidden = ms.length > 0;
    }
  }
  function paint() {
    lists();
    const p = A.sel(),
      motif = MODE === 'motif',
      editing = motif ? isMotif(p) : isText(p);
    $('#embBody')
      .querySelectorAll('[data-mode]')
      .forEach(b => b.setAttribute('aria-selected', String(b.dataset.mode === MODE)));
    $('#embText').hidden = motif;
    $('#embMotif').hidden = !motif;
    $('#embEditing').hidden = !editing;
    $('#embAdd').textContent = motif
      ? editing
        ? 'Ajouter un autre motif'
        : 'Ajouter le motif'
      : editing
        ? 'Ajouter une autre broderie'
        : 'Ajouter la broderie';
    if ($('#txText') !== document.activeElement) $('#txText').value = T.text;
    const bad = blocked();
    $('#embErr').hidden = !bad;
    $('#embErr').textContent = bad ? `« ${bad} » ne peut pas être brodé. Choisissez un autre texte.` : '';
    $('#embAdd').disabled = !!bad || (motif && !M.of);
    const mark = (sel, key, v) =>
      $('#embBody')
        .querySelectorAll(sel)
        .forEach(b => b.setAttribute('aria-checked', String(b.dataset[key] === String(v))));
    mark('[data-font]', 'font', T.font);
    mark('[data-thread]', 'thread', motif ? M.thread : T.thread);
    mark('[data-spot]', 'spot', curEmp()?.id);
    mark('[data-motif]', 'motif', M.of);
    $('#embBody')
      .querySelectorAll('[data-h]')
      .forEach(b => b.setAttribute('aria-checked', String(+b.dataset.h === +T.h)));
    $('#embBody')
      .querySelectorAll('[data-mw]')
      .forEach(b => b.setAttribute('aria-checked', String(+b.dataset.mw === +M.w)));
    const tid = motif ? M.thread : T.thread;
    const th = tid ? thread(tid) : null;
    $('#embThread').textContent = th ? `DMC ${th.id} · ${L(th)}` : 'Couleurs d’origine';
    const e = curEmp();
    $('#embExec').textContent = e
      ? e.broderie === 'main'
        ? 'Brodé à la main à cet emplacement : comptez quelques jours de plus.'
        : 'Brodé à la machine à cet emplacement.'
      : '';
    const g = A.cur();
    if (!motif) {
      if (editing && g) {
        const h = heightOf(p);
        $('#embH').textContent = (cmPerPx(g).approx ? '≈ ' : '') + fmtCm(Math.round(h * 10) / 10) + ' cm';
      } else $('#embH').textContent = g && cmPerPx(g).approx ? 'taille approximative' : '';
    } else {
      $('#embMW').textContent =
        editing && g ? (cmPerPx(g).approx ? '≈ ' : '') + fmtCm(Math.round(p.w * g.w * cmPerPx(g).s * 10) / 10) + ' cm' : '';
    }
  }
  let lastSel = null;
  function sync() {
    if (!$('#embSec')) return;
    const p = A.sel();
    if (p !== lastSel) {
      lastSel = p;
      if (isText(p)) {
        Object.assign(T, p.def.info.txt);
        MODE = 'text';
        open(true);
      } else if (isMotif(p)) {
        const m = p.def.info.motif;
        Object.assign(M, { of: m.of, thread: m.thread, w: m.w });
        MODE = 'motif';
        open(true);
      }
      if (isEmb(p) && A.cur()) {
        const e = A.spotOf(p, A.cur());
        if (e) T.spot = e.id;
      }
    }
    /* resized with the handles: the record follows (name, width in cm) without redrawing */
    if (isText(p) && kOf(p.def) && A.cur()) {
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
    }
    /* motif resized with the handles: width in cm and name follow */
    if (isMotif(p) && A.cur()) {
      const g = A.cur(),
        w = Math.round(p.w * g.w * cmPerPx(g).s * 10) / 10;
      const m = p.def.info.motif;
      if (w > 0 && Math.abs(w - m.w) >= 0.1) {
        m.w = w;
        p.def.info.largeur = w;
        const base = baseOf(m.of);
        if (base) Object.assign(p.def, { name: motifNames(base, m).name });
        p.def.info.nom_en = base ? motifNames(base, m).nom_en : p.def.info.nom_en;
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
    $('#embBody').addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.id === 'embAdd' || b.disabled) return;
      const motif = MODE === 'motif';
      if (b.dataset.mode) {
        setMode(b.dataset.mode);
        return;
      }
      if (b.dataset.font) T.font = b.dataset.font;
      else if (b.dataset.h) {
        T.h = +b.dataset.h;
        hChosen = true;
      } else if (b.dataset.mw) {
        M.w = +b.dataset.mw;
        wChosen = true;
      } else if (b.dataset.motif) M.of = b.dataset.motif;
      else if (b.dataset.thread !== undefined) {
        if (motif) M.thread = b.dataset.thread;
        else if (b.dataset.thread) T.thread = b.dataset.thread;
      } else if (b.dataset.spot) {
        T.spot = b.dataset.spot;
        const p = A.sel(),
          e = curEmp();
        /* the selected element moves only if it is of the kind being edited (text or motif) */
        if ((motif ? isMotif(p) : isText(p)) && A.cur() && e && A.moveTo(p, A.cur(), e)) {
          if (isText(p)) p.def.info.txt.spot = e.id;
          A.refreshPiece(p);
        }
        return paint();
      } else return;
      paint();
      if (motif) updateMotif();
      else updateSel();
    });
    $('#embAdd').addEventListener('click', () => (MODE === 'motif' ? addMotif() : addNew()));
    /* fonts used on the canvas: warm them up so the first drawing uses the right face */
    FONTS.forEach(f => {
      try {
        document.fonts.load(`${f.w} 40px ${f.css}`, 'Aa');
      } catch (e) {}
    });
  }
  function setMode(m) {
    MODE = m === 'motif' ? 'motif' : 'text';
    if (MODE === 'motif' && !M.of && motifs().length) M.of = motifs()[0].id;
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
    isEmb,
    setMode,
    open,
    motifCount: () => motifs().length,
  };
}
state.emb = null;
state.rtabs = null;
state.guide = null;
export function guideSync() {
  if (state.guide) state.guide.sync();
}
