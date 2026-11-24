import { state } from '../core/state.js';

/* ================= Broderie texte =================
   Text embroidery as a new kind of element: the client types a text, picks one of five fonts, the letter
   height in cm, a thread from a palette of ten DMC threads, and where it goes. The text is drawn as satin
   stitch on a canvas and placed on the garment like any other piece (move, rotate, zone, recap, project).
   Its settings live in def.info.txt, so a saved design reopens with the embroidery still editable.
   A = adapter giving access to the app, so the same code runs in both builds. */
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
  /* DMC stranded cotton references; screen colours are approximations of the real threads */
  const THREADS = [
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
  const SIZES = [1, 1.5, 2, 3, 4, 6]; // letter (capital) height in cm
  const SPOTS = [
    { id: 'coeur', fr: 'Poitrine gauche', fx: 0.68, fy: 0.3 },
    { id: 'droite', fr: 'Poitrine droite', fx: 0.32, fy: 0.3 },
    { id: 'haut', fr: 'Haut du dos', fx: 0.5, fy: 0.2 },
    { id: 'centre', fr: 'Centre', fx: 0.5, fy: 0.45 },
    { id: 'bas', fr: 'Bas', fx: 0.5, fy: 0.82 },
  ];
  const MAXLEN = 30;
  const T = { text: '', font: 'manuscrite', h: 2, thread: '310', spot: 'coeur' };
  const L = o => (A.lang() === 'en' && o.en) || o.fr;
  const font = id => FONTS.find(f => f.id === id) || FONTS[0];
  const thread = id => THREADS.find(t => t.id === id) || THREADS[2];
  const isText = p => !!(p && p.def && p.def.info && p.def.info.txt);
  const kOf = d => d._k || d.info?.txt?.k || 0;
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

  /* ---------- where it goes: presets relative to the (front) garment ---------- */
  function garmentBox(g) {
    const m = g.mask;
    let b = { x: 0.15, y: 0.08, w: 0.7, h: 0.84 };
    if (m && m.alpha) {
      let x0 = m.w,
        y0 = m.h,
        x1 = 0,
        y1 = 0;
      for (let y = 0; y < m.h; y += 2)
        for (let x = 0; x < m.w; x += 2)
          if (m.alpha[y * m.w + x] > 127) {
            if (x < x0) x0 = x;
            if (x > x1) x1 = x;
            if (y < y0) y0 = y;
            if (y > y1) y1 = y;
          }
      if (x1 > x0 && y1 > y0) b = { x: x0 / m.w, y: y0 / m.h, w: (x1 - x0) / m.w, h: (y1 - y0) / m.h };
    }
    if ((b.w * g.w) / (b.h * g.h) > 1.15) b.w /= 2; // front and back side by side: the front one
    return b;
  }
  function spotXY(id) {
    const g = A.cur(),
      s = SPOTS.find(x => x.id === id) || SPOTS[0],
      b = garmentBox(g);
    return { x: b.x + s.fx * b.w, y: b.y + s.fy * b.h };
  }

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
    const r = await render(t);
    const def = fillDef(
      { id: 'parts-txt-' + Date.now().toString(36), cat: 'parts', group: 'Broderie texte', path: '', dw: 0.2 },
      t,
      r,
    );
    const at = spotXY(t.spot);
    A.addPiece(def, at.x, at.y, { w: widthFrac(g, t.h, r.k), zone: 'plat' });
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
    if (!t.text) return;
    const run = (busy = Symbol());
    const r = await render(t);
    if (run !== busy || A.sel() !== p) return;
    fillDef(p.def, t, r);
    p.w = widthFrac(A.cur(), t.h, r.k);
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
        <span><b>Broderie texte</b><small id="embSub">Un prénom, un mot, une date, brodés au fil</small></span>
        <svg class="i chev" viewBox="0 0 24 24"><path d="m8 10 4 4 4-4"/></svg>
      </button>
      <div class="emb-body" id="embBody" hidden>
        <p class="emb-editing" id="embEditing" hidden>Broderie sélectionnée : vos réglages s’appliquent directement.</p>
        <label class="emb-l" for="txText">Texte</label>
        <input class="input" id="txText" maxlength="${MAXLEN}" placeholder="Votre texte" autocomplete="off">
        <span class="emb-l">Police</span>
        <div class="emb-fonts" role="radiogroup" aria-label="Police">${FONTS.map(f => `<button type="button" role="radio" data-font="${f.id}" title="${f.fr}" style="font-family:${f.css.replace(/"/g, '&quot;')};font-weight:${f.w}"><span class="pv">Aa</span><small>${f.short}</small></button>`).join('')}</div>
        <span class="emb-l">Hauteur des lettres <small id="embH"></small></span>
        <div class="emb-chips" role="radiogroup" aria-label="Hauteur des lettres">${SIZES.map(s => `<button type="button" role="radio" data-h="${s}">${fmtCm(s)} cm</button>`).join('')}</div>
        <span class="emb-l">Fil <small id="embThread"></small></span>
        <div class="emb-threads" role="radiogroup" aria-label="Fil">${THREADS.map(t => `<button type="button" role="radio" data-thread="${t.id}" title="DMC ${t.id} · ${t.fr}" aria-label="DMC ${t.id} ${t.fr}" style="--th:${t.hex}" class="${t.metal ? 'metal' : ''}"></button>`).join('')}</div>
        <span class="emb-l">Emplacement</span>
        <div class="emb-chips" role="radiogroup" aria-label="Emplacement">${SPOTS.map(s => `<button type="button" role="radio" data-spot="${s.id}">${s.fr}</button>`).join('')}</div>
        <p class="emb-hint">Vous pouvez ensuite déplacer et tourner la broderie directement sur le vêtement.</p>
        <button class="btn primary emb-add" type="button" id="embAdd">Ajouter la broderie</button>
      </div>`;
    const anchor = $('#q') && $('#q').closest('.sec');
    if (anchor) anchor.after(sec);
    else $('.panel.right').prepend(sec);
  }
  function paint() {
    const p = A.sel(),
      editing = isText(p);
    $('#embEditing').hidden = !editing;
    $('#embAdd').textContent = editing ? 'Ajouter une autre broderie' : 'Ajouter la broderie';
    if ($('#txText') !== document.activeElement) $('#txText').value = T.text;
    const mark = (sel, key) =>
      $('#embBody')
        .querySelectorAll(sel)
        .forEach(b => b.setAttribute('aria-checked', String(b.dataset[key] === String(T[key]))));
    mark('[data-font]', 'font');
    mark('[data-thread]', 'thread');
    mark('[data-spot]', 'spot');
    $('#embBody')
      .querySelectorAll('[data-h]')
      .forEach(b => b.setAttribute('aria-checked', String(+b.dataset.h === +T.h)));
    const th = thread(T.thread);
    $('#embThread').textContent = `DMC ${th.id} · ${L(th)}`;
    const g = A.cur();
    if (editing && g) {
      const h = heightOf(p);
      $('#embH').textContent = (cmPerPx(g).approx ? '≈ ' : '') + fmtCm(Math.round(h * 10) / 10) + ' cm';
    } else $('#embH').textContent = g && cmPerPx(g).approx ? 'taille approximative' : '';
  }
  let lastSel = null;
  function sync() {
    if (!$('#embSec')) return;
    const p = A.sel();
    if (p !== lastSel) {
      lastSel = p;
      if (isText(p)) {
        Object.assign(T, p.def.info.txt);
        open(true);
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
      if (!b || b.id === 'embAdd') return;
      if (b.dataset.font) T.font = b.dataset.font;
      else if (b.dataset.h) {
        T.h = +b.dataset.h;
        hChosen = true;
      } else if (b.dataset.thread) T.thread = b.dataset.thread;
      else if (b.dataset.spot) {
        T.spot = b.dataset.spot;
        const p = A.sel();
        if (isText(p) && A.cur()) {
          const at = spotXY(T.spot);
          p.x = at.x;
          p.y = at.y;
          p.def.info.txt.spot = T.spot;
          A.refreshPiece(p);
        }
        return paint();
      } else return;
      paint();
      updateSel();
    });
    $('#embAdd').addEventListener('click', addNew);
    /* fonts used on the canvas: warm them up so the first drawing uses the right face */
    FONTS.forEach(f => {
      try {
        document.fonts.load(`${f.w} 40px ${f.css}`, 'Aa');
      } catch (e) {}
    });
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
  };
}
state.emb = null;
state.rtabs = null;
state.guide = null;
export function guideSync() {
  if (state.guide) state.guide.sync();
}
