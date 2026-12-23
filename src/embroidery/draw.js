/* ================= Forme libre =================
   The client draws their own shape with the finger or the mouse: lines (fine, medium, thick) or filled shapes
   (the path is closed and filled). The drawing becomes a silhouette (black on transparent) used like a motif
   of the catalogue: embroidered in thread or covered with beads. */

const SIZE = 640;
const WIDTHS = { fin: 0.018, moyen: 0.035, epais: 0.06 };

export function createDraw({ closeAllModals }) {
  let strokes = [],
    tool = 'moyen',
    resolve = null;
  const box = document.createElement('div');
  box.className = 'modal';
  box.id = 'drawModal';
  box.hidden = true;
  box.innerHTML = `
    <div class="sheet draw-sheet" role="dialog" aria-modal="true" aria-labelledby="drawTitle">
      <div class="sheet-head"><h2 id="drawTitle">Dessiner une forme</h2><button class="btn ghost" type="button" data-draw-close>Fermer</button></div>
      <div class="draw-body">
        <p class="hint">Dessinez avec le doigt ou la souris. Un trait sera brodé ou perlé tel quel ; une forme pleine est fermée et remplie.</p>
        <div class="emb-chips draw-tools" role="radiogroup" aria-label="Outil">
          <button type="button" role="radio" data-tool="fin">Trait fin</button><button type="button" role="radio" data-tool="moyen">Trait moyen</button><button type="button" role="radio" data-tool="epais">Trait épais</button><button type="button" role="radio" data-tool="plein">Forme pleine</button>
        </div>
        <canvas id="drawCanvas" width="${SIZE}" height="${SIZE}" aria-label="Zone de dessin"></canvas>
        <div class="draw-acts">
          <button type="button" class="btn" data-undo>Annuler le dernier trait</button>
          <button type="button" class="btn" data-clear>Tout effacer</button>
          <button type="button" class="btn primary" data-use>Utiliser cette forme</button>
        </div>
      </div>
    </div>`;
  document.body.appendChild(box);
  const cv = box.querySelector('#drawCanvas'),
    x = cv.getContext('2d');

  function paint(ctx = x, color = '#141414') {
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    for (const s of strokes) {
      if (!s.pts.length) continue;
      ctx.beginPath();
      s.pts.forEach(([px, py], i) => (i ? ctx.lineTo(px * SIZE, py * SIZE) : ctx.moveTo(px * SIZE, py * SIZE)));
      if (s.tool === 'plein') {
        ctx.closePath();
        ctx.fill();
        ctx.lineWidth = WIDTHS.fin * SIZE;
        ctx.stroke();
      } else {
        if (s.pts.length === 1) ctx.lineTo(s.pts[0][0] * SIZE + 0.1, s.pts[0][1] * SIZE);
        ctx.lineWidth = WIDTHS[s.tool] * SIZE;
        ctx.stroke();
      }
    }
  }
  function marks() {
    box.querySelectorAll('[data-tool]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.tool === tool)));
    box.querySelector('[data-use]').disabled = !strokes.length;
    box.querySelector('[data-undo]').disabled = !strokes.length;
  }
  const at = e => {
    const r = cv.getBoundingClientRect();
    return [Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)), Math.max(0, Math.min(1, (e.clientY - r.top) / r.height))];
  };
  let cur = null;
  cv.addEventListener('pointerdown', e => {
    e.preventDefault();
    cv.setPointerCapture(e.pointerId);
    cur = { tool, pts: [at(e)] };
    strokes.push(cur);
    paint();
  });
  cv.addEventListener('pointermove', e => {
    if (!cur) return;
    const p = at(e),
      l = cur.pts[cur.pts.length - 1];
    if (Math.hypot(p[0] - l[0], p[1] - l[1]) > 0.004) {
      cur.pts.push(p);
      paint();
    }
  });
  const end = () => {
    if (!cur) return;
    /* a filled shape needs a surface */
    if (cur.tool === 'plein' && cur.pts.length < 3) strokes.pop();
    cur = null;
    paint();
    marks();
  };
  cv.addEventListener('pointerup', end);
  cv.addEventListener('pointercancel', end);
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.tool) tool = b.dataset.tool;
    else if (b.hasAttribute('data-undo')) strokes.pop();
    else if (b.hasAttribute('data-clear')) strokes = [];
    else if (b.hasAttribute('data-draw-close')) return finish(null);
    else if (b.hasAttribute('data-use')) return finish(exportShape());
    paint();
    marks();
  });
  /* the drawing, cropped to what was drawn, black on transparent */
  function exportShape() {
    const c = document.createElement('canvas');
    c.width = c.height = SIZE;
    const y = c.getContext('2d');
    paint(y);
    const d = y.getImageData(0, 0, SIZE, SIZE).data;
    let x0 = SIZE,
      y0 = SIZE,
      x1 = -1,
      y1 = -1;
    for (let j = 0; j < SIZE; j++)
      for (let i = 0; i < SIZE; i++)
        if (d[(j * SIZE + i) * 4 + 3] > 20) {
          if (i < x0) x0 = i;
          if (i > x1) x1 = i;
          if (j < y0) y0 = j;
          if (j > y1) y1 = j;
        }
    if (x1 < 0) return null;
    const pad = 6,
      w = x1 - x0 + 1 + 2 * pad,
      h = y1 - y0 + 1 + 2 * pad;
    const o = document.createElement('canvas');
    o.width = w;
    o.height = h;
    o.getContext('2d').drawImage(c, x0 - pad, y0 - pad, w, h, 0, 0, w, h);
    return o.toDataURL('image/png');
  }
  function finish(src) {
    box.hidden = true;
    const r = resolve;
    resolve = null;
    if (r) r(src);
  }
  /* opens the drawing window; resolves with the shape (data: URL) or null */
  return {
    open() {
      closeAllModals();
      strokes = [];
      tool = 'moyen';
      paint();
      marks();
      box.hidden = false;
      return new Promise(res => (resolve = res));
    },
  };
}
