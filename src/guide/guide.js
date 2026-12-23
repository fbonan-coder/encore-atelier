/* ================= Parcours guidé =================
   Guided path for clients: photo of the garment → "what would you like to do?" → repair and/or customise → proposal.
   Customising starts with the technique (text or motif embroidery, patch, brooch); the style (universe) is an
   optional filter after it. It only chains existing features (Mon dressing, damage mode, suggestions,
   embroidery panel, library tabs, universe filter, project wizard).
   A = adapter giving access to the app (state getters and actions), so the same code runs in both builds. */
export function createGuide(A) {
  const $ = A.$;
  const G = { on: false, step: 'photo', goal: null, uniDone: false, tech: null, ready: false, sig: '' };
  const pl = (n, one, many) => (n > 1 ? many : one).replace('{n}', n);
  const ICON = d => `<svg class="i" viewBox="0 0 24 24">${d}</svg>`;
  const LABEL = {
    photo: 'Votre pièce',
    choice: 'Votre envie',
    work: 'Réparer ou personnaliser',
    repair: 'Réparation',
    decorate: 'Personnalisation',
    finish: 'Proposition',
  };

  const seq = () => {
    const s = ['photo', 'choice'];
    if (!G.goal) s.push('work');
    if (G.goal === 'repair' || G.goal === 'both') s.push('repair');
    if (G.goal === 'decorate' || G.goal === 'both') s.push('decorate');
    s.push('finish');
    return s;
  };
  const damages = () => (A.cur() && A.cur().damages) || [];
  const damageOk = d => d.ask || A.damageCovered(d, A.cur());
  const decoCount = () => A.pieces().filter(p => !p.repairs).length;
  const universes = () => {
    const defs = [...A.lib().pins, ...A.lib().parts].filter(d => !d.hidden && d.info?.valide !== false);
    return A.REF()
      .univers.map(u => ({ u, defs: defs.filter(d => (d.info?.univers || []).includes(u.id)) }))
      .filter(x => x.defs.length);
  };

  /* ---------- markup ---------- */
  function build() {
    const canvas = $('#canvas');
    canvas.insertAdjacentHTML(
      'afterbegin',
      `<div class="guide-bar" id="guideBar" hidden>
        <ol class="gb-steps" id="gbSteps"></ol>
        <div class="gb-msg" id="gbMsg"></div>
        <div class="gb-act" id="gbAct"></div>
        <button class="btn ghost gb-free" type="button" data-guide-free title="Accéder à tous les outils de l’atelier">Mode libre</button>
      </div>
      <div class="guide-start" id="guideStart" hidden>
        <div class="gs-card">
          <span class="gs-kicker">Étape 1</span>
          <h2>Commençons par votre pièce</h2>
          <p>Photographiez-la de face, à plat ou sur un cintre, sur un fond uni et bien éclairé.</p>
          <div class="gs-tips">
            <span class="gs-tip"><svg viewBox="0 0 64 48"><rect x="6" y="4" width="52" height="40" rx="5" class="f"/><path d="M24 12l8-4 8 4 4 8-4 2v14H24V22l-4-2z" class="s"/></svg>De face</span>
            <span class="gs-tip"><svg viewBox="0 0 64 48"><rect x="6" y="4" width="52" height="40" rx="5" class="f2"/><path d="M24 12l8-4 8 4 4 8-4 2v14H24V22l-4-2z" class="s"/></svg>Fond uni</span>
            <span class="gs-tip"><svg viewBox="0 0 64 48"><rect x="6" y="4" width="52" height="40" rx="5" class="f"/><circle cx="49" cy="13" r="5" class="sun"/><path d="M49 4v2M49 20v2M40 13h2M56 13h2" class="sun-r"/><path d="M22 14l7-4 7 4 4 7-4 2v13H22V23l-4-2z" class="s"/></svg>Bonne lumière</span>
            <span class="gs-tip"><svg viewBox="0 0 64 48"><rect x="6" y="4" width="52" height="40" rx="5" class="f"/><path d="M24 12l8-4 8 4 4 8-4 2v14H24V22l-4-2z" class="s"/><path d="M10 9V6h4M54 9V6h-4M10 39v3h4M54 39v3h-4" class="frame"/></svg>Pièce entière</span>
          </div>
          <label class="btn primary gs-main">${ICON('<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>')}<span>Prendre ou importer une photo</span><input type="file" accept="image/*" id="guidePhoto" hidden></label>
          <div class="gs-sec" id="gsDress"></div>
          <div class="gs-sec" id="gsShop"></div>
          <p class="gs-note staff" id="gsStaff">Les pièces à poser viennent du catalogue de la boutique. <button class="linkbtn" type="button" id="gsOpenDir">Ajouter des pièces</button></p>
        </div>
      </div>`,
    );
    document.body.insertAdjacentHTML(
      'beforeend',
      `<div class="modal" id="guideChoice" hidden>
        <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="gcTitle" style="width:min(820px,100%)">
          <div class="sheet-head"><h2 id="gcTitle">Que souhaitez-vous faire ?</h2><button class="btn ghost" data-close type="button">Fermer</button></div>
          <div class="gc-body">
            <button class="gc-card" type="button" data-goal="repair"><span class="gc-ill" data-ill="repair"></span><span class="gc-t">${ICON('<path d="M14.5 4.5 19.5 9.5"/><path d="M4 20l6.5-6.5"/><path d="M13 6l5 5-6.5 6.5-5-5z"/>')}<b>Réparer un accident</b></span><span>Un trou, une tache, un accroc : nous le transformons en détail choisi.</span></button>
            <button class="gc-card" type="button" data-goal="decorate"><span class="gc-ill" data-ill="decorate"></span><span class="gc-t">${ICON('<path d="M12 3l2.6 5.6L20 9.3l-4 4 1 5.7-5-2.8-5 2.8 1-5.7-4-4 5.4-.7z"/>')}<b>Personnaliser</b></span><span>Patchs, broches et broderies, dans le style de votre choix.</span></button>
            <button class="gc-card" type="button" data-goal="both"><span class="gc-ill" data-ill="both"></span><span class="gc-t">${ICON('<path d="M5 12h14"/><path d="M12 5v14"/>')}<b>Les deux</b></span><span>Réparer d’abord, puis personnaliser.</span></button>
          </div>
          <p class="gc-mask" id="gcTypeP"><label>Votre vêtement est : <select class="input" id="gcType"></select></label></p>
          <p class="gc-mask">Le contour de votre pièce a été détecté automatiquement. <button class="linkbtn" type="button" id="gcMask">Vérifier le contour</button></p>
        </div>
      </div>
      <div class="modal" id="guideTech" hidden>
        <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="gtTitle" style="width:min(900px,100%)">
          <div class="sheet-head"><h2 id="gtTitle">Quelle technique ?</h2><button class="btn ghost" data-close type="button">Fermer</button></div>
          <div class="gu-body" id="gtBody"></div>
        </div>
      </div>
      <div class="modal" id="guideUni" hidden>
        <div class="sheet" role="dialog" aria-modal="true" aria-labelledby="guTitle" style="width:min(900px,100%)">
          <div class="sheet-head"><h2 id="guTitle">Choisissez un univers</h2><button class="btn ghost" data-close type="button">Fermer</button></div>
          <div class="gu-body" id="guBody"></div>
        </div>
      </div>`,
    );
    const tb = $('.toolbar');
    if (tb)
      tb.insertAdjacentHTML(
        'afterbegin',
        `<button type="button" class="tb" id="btnGuide" aria-label="Parcours guidé">${ICON('<circle cx="6" cy="18" r="2"/><circle cx="18" cy="6" r="2"/><path d="M8 18h6a4 4 0 0 0 0-8h-4a4 4 0 0 1 0-8h6"/>')}<span class="tip">Parcours guidé</span></button><span class="tb-sep" aria-hidden="true" id="btnGuideSep"></span>`,
      );
  }

  /* ---------- navigation ---------- */
  function go(step) {
    if (G.step === 'repair' && step !== 'repair' && A.dmgActive()) A.endDamage();
    G.step = step;
    if (step === 'photo') A.closeAllModals();
    if (step === 'choice') openChoice();
    if (step === 'repair') {
      A.closeAllModals();
      if (!damages().length && !A.dmgActive()) A.startDamage();
    }
    if (step === 'decorate') {
      A.closeAllModals();
      if (!G.tech) openTech();
    }
    if (step === 'finish') A.openProject('est');
    render();
  }
  const next = () => {
    const s = seq();
    go(s[Math.min(s.indexOf(G.step) + 1, s.length - 1)]);
  };
  const prev = () => {
    const s = seq();
    go(s[Math.max(s.indexOf(G.step) - 1, 0)]);
  };

  function setGuided(on) {
    G.on = on;
    A.prefSet('guided', on ? '1' : '0');
    if (on) {
      G.goal = null;
      G.uniDone = false;
      G.tech = null;
      go(A.cur() ? 'choice' : 'photo');
    } else {
      if (A.dmgActive()) A.endDamage();
      ['#guideChoice', '#guideUni', '#guideTech'].forEach(id => ($(id).hidden = true));
      render();
    }
  }

  /* ---------- illustrated choice: the client's own garment, with a repair and/or pieces from the library ---------- */
  function openChoice() {
    A.openModal('#guideChoice');
    /* the client's own garment: its type decides the places offered (sleeves or legs) */
    $('#gcTypeP').hidden = !A.askType(A.cur());
    $('#gcType').innerHTML = A.typeOptions(A.cur());
    illustrate();
    const g = A.cur();
    /* the detected outline usually arrives a moment later: redraw with it */
    if (g && !g.mask) setTimeout(() => !$('#guideChoice').hidden && g.mask && illustrate(), 1200);
  }
  /* a point inside the garment, near (fx, fy) of its bounding box */
  /* without a detected outline: a coarse one, from the difference with the border colour of a small copy of the photo */
  function roughMask(g) {
    if (g._rough) return Promise.resolve(g._rough);
    return new Promise(res => {
      const im = new Image();
      im.onload = () => {
        const w = 96,
          h = Math.max(8, Math.round((96 * g.h) / g.w));
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d', { willReadFrequently: true });
        ctx.drawImage(im, 0, 0, w, h);
        const d = ctx.getImageData(0, 0, w, h).data;
        const bi = [];
        for (let x = 0; x < w; x++) bi.push(x, (h - 1) * w + x);
        for (let y = 0; y < h; y++) bi.push(y * w, y * w + w - 1);
        const med = k => bi.map(i => d[i * 4 + k]).sort((a, b) => a - b)[bi.length >> 1];
        const r = med(0),
          gg = med(1),
          b = med(2);
        const alpha = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) {
          const k = i * 4,
            dr = d[k] - r,
            dg = d[k + 1] - gg,
            db = d[k + 2] - b;
          alpha[i] = dr * dr + dg * dg + db * db > 18 * 18 ? 255 : 0;
        }
        res((g._rough = { w, h, alpha }));
      };
      im.onerror = () => res(null);
      im.src = g.src;
    });
  }
  function spots(g, m) {
    let box = { x: 0.2, y: 0.12, w: 0.6, h: 0.8 },
      inside = () => true;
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
      if (x1 > x0 && y1 > y0) {
        box = { x: x0 / m.w, y: y0 / m.h, w: (x1 - x0) / m.w, h: (y1 - y0) / m.h };
        /* inside if the whole neighbourhood is garment */
        inside = (fx, fy) => {
          for (const [dx, dy] of [
            [0, 0],
            [-0.025, 0],
            [0.025, 0],
            [0, -0.025],
            [0, 0.025],
          ]) {
            const x = Math.round((fx + dx) * m.w),
              y = Math.round((fy + dy) * m.h);
            if (x < 0 || y < 0 || x >= m.w || y >= m.h || m.alpha[y * m.w + x] < 128) return false;
          }
          return true;
        };
      }
    }
    /* front garment only when two are side by side (front + back photos) */
    if ((box.w * g.w) / (box.h * g.h) > 1.15) box.w = box.w / 2;
    const at = (fx, fy) => {
      const cx = box.x + fx * box.w,
        cy = box.y + fy * box.h;
      for (let r = 0; r < 0.2; r += 0.02)
        for (let a = 0; a < 6.28; a += 0.8) {
          const x = cx + Math.cos(a) * r,
            y = cy + Math.sin(a) * r * (g.w / g.h);
          if (inside(x, y)) return { x, y };
        }
      return { x: cx, y: cy };
    };
    return { box, at };
  }
  async function illustrate() {
    const g = A.cur();
    if (!g) return;
    const { box, at } = spots(g, g.mask || (await roughMask(g)));
    const ok = d => !d.hidden && d.info?.valide !== false;
    const parts = A.lib().parts.filter(ok),
      pins = A.lib().pins.filter(ok);
    const pick = (list, k) => (list.length ? list[(k * 7 + (g.id || '').length) % list.length] : null);
    const patch = A.lib().parts.find(d => ok(d) && d.info?.technique === 'patch') || pick(parts, 0);
    const deco = [pick(parts, 1), pick(pins, 0), pick(parts, 3)];
    const W = box.w; // overlay sizes follow the garment, not the photo
    const piece = (d, p, w, cls = '') =>
      d
        ? `<img class="gc-p ${cls}" alt="" style="left:${p.x * 100}%;top:${p.y * 100}%;width:${w * 100}%" data-src="${d.id}">`
        : `<span class="gc-p gc-dot ${cls}" style="left:${p.x * 100}%;top:${p.y * 100}%;width:${w * 100}%"></span>`;
    const ring = (p, w) =>
      `<span class="gc-ring" style="left:${p.x * 100}%;top:${p.y * 100}%;width:${w * 100}%"></span>`;
    const A1 = at(0.62, 0.42),
      B1 = at(0.36, 0.3),
      C1 = at(0.4, 0.68),
      D1 = at(0.7, 0.72);
    const repair = ring(A1, W * 0.32) + piece(patch, A1, W * 0.25, 'fix');
    const decorate = piece(deco[0], B1, W * 0.26) + piece(deco[1], C1, W * 0.13, 'pin') + piece(deco[2], D1, W * 0.22);
    const scene = {
      repair:
        `<span class="gc-hole" style="left:${A1.x * 100}%;top:${A1.y * 100}%;width:${W * 0.11 * 100}%"></span>` +
        ring(A1, W * 0.32),
      decorate,
      both: repair + piece(deco[0], B1, W * 0.26) + piece(deco[1], C1, W * 0.13, 'pin'),
    };
    const after = { repair: repair };
    const all = [patch, ...deco].filter(Boolean);
    /* photo framed in the 4:3 card, zoomed on the (front) garment */
    const ar = g.w / g.h,
      card = 4 / 3;
    const fw = ar >= card ? 100 : (ar / card) * 100,
      fh = ar >= card ? (card / ar) * 100 : 100;
    const zoom = Math.max(1, Math.min(1.9, 0.85 / Math.max((box.w * fw) / 100, (box.h * fh) / 100)));
    /* keep the zoomed photo covering the card (no empty band on the sides) */
    const fit = (c, v) => (v >= 1 ? 0.5 : Math.min(1 - v / 2, Math.max(v / 2, c)));
    const cx = fit(box.x + box.w / 2, 100 / fw / zoom),
      cy = fit(box.y + box.h / 2, 100 / fh / zoom);
    const frame = `width:${fw}%;height:${fh}%;transform:translate(-50%,-50%) scale(${zoom.toFixed(3)}) translate(${((0.5 - cx) * 100).toFixed(2)}%,${((0.5 - cy) * 100).toFixed(2)}%)`;
    document.querySelectorAll('#guideChoice .gc-ill').forEach(el => {
      const k = el.dataset.ill;
      el.innerHTML = `<span class="gc-photo" style="${frame}"><img class="gc-g" alt=""><span class="gc-ov now">${scene[k]}</span>${after[k] ? `<span class="gc-ov later">${after[k]}</span>` : ''}</span>`;
      el.querySelector('.gc-g').src = g.src;
      el.querySelectorAll('[data-src]').forEach(im => (im.src = all.find(d => d.id === im.dataset.src)?.src || ''));
    });
  }

  /* ---------- technique picker: what the client wants to add, before any style ---------- */
  const covers = (x, tech) => x.k === tech || (x.also || []).includes(tech);
  function techniques() {
    const ok = d => !d.hidden && d.info?.valide !== false;
    const motifs = A.lib().parts.filter(d => ok(d) && ['broderie', 'perlage'].includes(d.info?.technique)),
      patches = A.lib().parts.filter(d => ok(d) && !['broderie', 'perlage'].includes(d.info?.technique)),
      pins = A.lib().pins.filter(ok);
    return [
      { k: 'text', t: 'Broderie de texte', s: 'Un prénom, un mot, une date, dans la police et le fil de votre choix.', defs: [] },
      { k: 'motif', t: 'Motif brodé ou perlé', s: 'Un symbole de notre collection ou votre propre dessin, au fil ou en perles.', defs: motifs, also: ['perle'] },
      { k: 'rep', t: 'Réparation visible', s: 'Sashiko, boro ou reprisage tissé : la réparation devient un motif.', defs: [] },
      { k: 'parts', t: 'Patch', s: 'Une pièce cousue ou thermocollée, pour décorer ou réparer.', defs: patches },
      { k: 'pins', t: 'Broche', s: 'Un bijou épinglé, que l’on peut déplacer.', defs: pins },
    ].filter(x => x.k === 'text' || x.k === 'rep' || x.defs.length);
  }
  function openTech() {
    const list = techniques();
    $('#gtBody').innerHTML = list
      .map(
        x =>
          `<button class="gu-card gt-card" type="button" data-tech="${x.k}"><span class="gu-ims">${
            x.k === 'text'
              ? '<span class="gt-aa">Aa</span>'
              : x.k === 'rep'
                ? '<span class="gt-aa gt-rep" aria-hidden="true"></span>'
              : x.defs
                  .slice(0, 3)
                  .map(() => '<span class="gu-im"><img alt=""></span>')
                  .join('')
          }</span><b>${x.t}</b><small>${x.s}</small></button>`,
      )
      .join('');
    $('#gtBody')
      .querySelectorAll('[data-tech]')
      .forEach(card => {
        const x = list.find(v => v.k === card.dataset.tech);
        card.querySelectorAll('img').forEach((im, i) => (im.src = x.defs[i].src));
        /* a photo of a finished work, when the atelier has one for this technique */
        const ins = A.insp().find(v => covers(x, v.tech));
        if (ins) card.querySelector('.gu-ims').innerHTML = `<img class="gt-photo" alt="" src="${A.esc(ins.img)}">`;
      });
    /* the « champ des possibles »: all the finished works, by technique */
    const ins = A.insp().filter(v => list.some(x => covers(x, v.tech)));
    if (ins.length)
      $('#gtBody').insertAdjacentHTML(
        'beforeend',
        `<div class="gt-insp"><h3>Le champ des possibles</h3><div class="gt-strip">${ins
          .map(
            v =>
              `<figure data-tech="${A.esc(v.tech)}" tabindex="0" role="button"><img alt="" src="${A.esc(v.img)}"><figcaption>${A.esc(v.legende || '')}<small>${A.esc(list.find(x => covers(x, v.tech))?.t || '')}</small></figcaption></figure>`,
          )
          .join('')}</div></div>`,
      );
    $('#gtBody').onclick = e => {
      const c = e.target.closest('[data-tech]');
      if (!c) return;
      chooseTech(c.dataset.tech);
    };
    A.openModal('#guideTech');
  }
  function chooseTech(k) {
    G.tech = k;
    A.closeAllModals();
    if (['text', 'motif', 'perle', 'rep'].includes(k)) A.showEmb(k);
    else A.setTab(k);
    render();
  }

  /* ---------- universe picker ---------- */
  function openUni() {
    const list = universes();
    const thumbs = defs =>
      defs
        .slice(0, 4)
        .map(() => '<span class="gu-im"><img alt=""></span>')
        .join('');
    $('#guBody').innerHTML =
      list
        .map(
          (x, k) =>
            `<button class="gu-card" type="button" data-k="${k}"><span class="gu-ims">${thumbs(x.defs)}</span><b>${A.esc(A.L(x.u))}</b><small>${pl(x.defs.length, '{n} pièce', '{n} pièces')}</small></button>`,
        )
        .join('') +
      `<button class="gu-card all" type="button" data-k="all"><span class="gu-ims"></span><b>Tous les styles</b><small>Voir toute la bibliothèque</small></button>`;
    $('#guBody')
      .querySelectorAll('.gu-card')
      .forEach(card => {
        const k = card.dataset.k;
        if (k === 'all') return;
        card.querySelectorAll('img').forEach((im, i) => (im.src = list[+k].defs[i].src));
      });
    $('#guBody').onclick = e => {
      const c = e.target.closest('.gu-card');
      if (!c) return;
      const sel = $('#uniFilter');
      if (sel) {
        sel.value = c.dataset.k === 'all' ? '' : list[+c.dataset.k].u.id;
        A.applyFilter();
      }
      G.uniDone = true;
      A.closeAllModals();
      render();
    };
    A.openModal('#guideUni');
  }

  /* ---------- start card (step 1) ---------- */
  function renderStart() {
    const grid = (title, items) =>
      items.length
        ? `<h3>${title}</h3><div class="gs-grid">${items
            .map(
              (g, i) =>
                `<button type="button" class="gs-thumb${g === A.cur() ? ' on' : ''}" data-i="${i}"><span class="im"><img alt=""></span><span class="nm">${A.esc(g.name)}</span></button>`,
            )
            .join('')}</div>`
        : '';
    const fill = (box, items) => {
      box.innerHTML = grid(
        box.id === 'gsDress' ? 'Ou choisissez dans Mon dressing' : 'Ou choisissez un vêtement de la boutique',
        items,
      );
      box.querySelectorAll('img').forEach((im, i) => (im.src = items[i].src));
      box.onclick = e => {
        const b = e.target.closest('.gs-thumb');
        if (!b) return;
        A.showGarment(items[+b.dataset.i]);
        go('choice');
      };
    };
    fill($('#gsDress'), A.dressing());
    fill(
      $('#gsShop'),
      A.lib().garments.filter(g => !g.hidden),
    );
    $('#gsStaff').hidden = A.lib().pins.length + A.lib().parts.length > 0;
  }

  /* ---------- bar ---------- */
  function render() {
    const body = document.body;
    body.classList.toggle('guided', G.on);
    for (const s of ['photo', 'choice', 'repair', 'decorate', 'finish'])
      body.classList.toggle('g-' + s, G.on && G.step === s);
    $('#guideBar').hidden = !G.on;
    $('#guideStart').hidden = !(G.on && G.step === 'photo');
    if (!G.on) return;
    if (G.step === 'photo') {
      G.sig = sig();
      renderStart();
    }
    const s = seq(),
      at = s.indexOf(G.step);
    $('#gbSteps').innerHTML = s
      .map(
        (k, i) =>
          `<li class="${i < at ? 'done' : i === at ? 'on' : ''}"><span class="n">${i + 1}</span><span class="t">${LABEL[k]}</span></li>`,
      )
      .join('');
    const btn = (id, txt, cls = '', dis = false) =>
      `<button class="btn ${cls}" type="button" data-g="${id}"${dis ? ' disabled' : ''}>${txt}</button>`;
    const back = btn('prev', 'Retour', 'ghost');
    let msg = '',
      act = '';
    if (G.step === 'photo') msg = 'Ajoutez une photo de votre pièce, ou choisissez-en une.';
    if (G.step === 'choice') {
      msg = 'Que souhaitez-vous faire ?';
      act = back + btn('choice', 'Choisir', 'primary');
    }
    if (G.step === 'repair') {
      const d = damages(),
        bad = d.filter(x => !damageOk(x));
      if (!d.length) msg = 'Entourez la zone abîmée sur la photo : cliquez, puis faites glisser.';
      else if (bad.length)
        msg = pl(
          bad.length,
          'Choisissez une réparation pour l’accident entouré.',
          'Choisissez une réparation pour chacun des {n} accidents.',
        );
      else msg = pl(d.length, '{n} accident traité.', '{n} accidents traités.');
      act =
        back +
        (bad.length ? btn('fix', 'Voir les réparations') : '') +
        (bad.length ? btn('mend', 'Réparation visible') : '') +
        (d.length && !A.dmgActive() ? btn('more', 'Ajouter un accident') : '') +
        btn('next', 'Continuer', 'primary', !d.length || bad.length > 0);
    }
    if (G.step === 'decorate') {
      const n = decoCount();
      msg = n
        ? pl(
            n,
            '{n} élément posé. Choisissez son emplacement et sa taille, puis continuez.',
            '{n} éléments posés. Choisissez leur emplacement et leur taille, puis continuez.',
          )
        : G.tech === 'text'
          ? 'Écrivez votre texte, choisissez le fil et l’emplacement, puis ajoutez la broderie.'
          : G.tech === 'motif'
            ? 'Choisissez un motif, au fil ou en perles, et son emplacement, puis ajoutez-le.'
            : G.tech === 'perle'
              ? 'Choisissez une forme, les perles et l’emplacement, puis ajoutez la broderie perlée.'
              : G.tech === 'rep'
                ? 'Choisissez le point, le fil et le tissu, puis posez la réparation sur l’accident.'
            : 'Touchez un élément de la liste pour le poser sur votre vêtement.';
      act =
        back +
        btn('tech', '<span class="lg">Changer de technique</span><span class="sm">Technique</span>') +
        (['parts', 'pins', 'motif'].includes(G.tech) && universes().length > 1 ? btn('uni', 'Filtrer par univers') : '') +
        btn('next', 'Continuer', 'primary', !n);
    }
    if (G.step === 'finish') {
      msg = 'Vérifiez la proposition, répondez aux questions, puis validez.';
      act = back + btn('restart', 'Nouvelle pièce') + btn('project', 'Ouvrir la proposition', 'primary');
    }
    $('#gbMsg').textContent = msg;
    $('#gbAct').innerHTML = act;
    measure();
  }
  /* the bar can wrap on narrow screens: the tools under it follow its height */
  const measure = () => $('#canvas').style.setProperty('--gbh', $('#guideBar').offsetHeight + 'px');
  const sig = () =>
    [A.dressing().length, A.lib().garments.length, A.lib().pins.length + A.lib().parts.length, A.cur()?.id].join('|');

  /* ---------- events ---------- */
  function wire() {
    $('#guideBar').addEventListener('click', e => {
      const b = e.target.closest('[data-g]');
      if (!b) return;
      const g = b.dataset.g;
      if (g === 'prev') prev();
      if (g === 'next') next();
      if (g === 'choice') openChoice();
      if (g === 'more') (A.startDamage(), render());
      if (g === 'fix') {
        const d = damages().find(x => !damageOk(x));
        if (d) A.openSuggest(d);
      }
      if (g === 'uni') openUni();
      if (g === 'tech') openTech();
      if (g === 'mend') {
        /* a visible mending over the first accident still to repair */
        const dm = damages().find(x => !damageOk(x));
        if (dm) A.mendOver(dm);
      }
      if (g === 'project') A.openProject('est');
      if (g === 'restart') {
        G.goal = null;
        G.uniDone = false;
        G.tech = null;
        go('photo');
      }
    });
    document.addEventListener('click', e => {
      if (e.target.closest('[data-guide-free]')) {
        setGuided(false);
        $('#settings').hidden = true;
        $('#btnSettings').setAttribute('aria-expanded', 'false');
      }
    });
    $('#btnGuide').addEventListener('click', () => setGuided(true));
    $('#guidePhoto').addEventListener('change', async e => {
      const f = e.target.files[0];
      e.target.value = '';
      if (!f) return;
      const before = A.cur();
      await A.addPhoto(f);
      if (A.cur() && A.cur() !== before) {
        if (A.analyze) await A.analyze(A.cur());
        return go('choice');
      }
      const same = A.dressing().find(g => g.key === f.name + '|' + f.size);
      if (same) {
        A.showGarment(same);
        go('choice');
      }
    });
    $('#gsOpenDir').addEventListener('click', () => A.openDirectory());
    $('#guideChoice').addEventListener('click', e => {
      const c = e.target.closest('[data-goal]');
      if (c) {
        G.goal = c.dataset.goal;
        G.uniDone = false;
        G.tech = null;
        A.closeAllModals();
        next();
      }
    });
    $('#gcType').addEventListener('change', e => A.setType(A.cur(), e.target.value));
    $('#gcMask').addEventListener('click', () => {
      A.closeAllModals();
      A.startMaskEdit();
    });
    window.addEventListener('resize', () => G.on && measure());
    /* refresh the start card when Mon dressing or the library finish loading */
    setInterval(() => {
      if (G.on && G.step === 'photo' && sig() !== G.sig) render();
    }, 800);
  }

  return {
    init() {
      build();
      wire();
      G.ready = true;
      G.on = A.prefGet('guided') !== '0';
      if (G.on) go('photo');
      else render();
    },
    sync() {
      if (G.ready && G.on && G.step !== 'photo') render();
    },
    setGuided,
    /* a creation found again (automatic save, project opened again): straight to the garment */
    resume() {
      if (!G.on || !A.cur()) return;
      G.goal = damages().length ? 'both' : 'decorate';
      G.tech = 'parts';
      G.step = 'decorate';
      render();
    },
  };
}
