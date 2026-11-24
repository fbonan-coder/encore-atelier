import { state } from '../core/state.js';
import { composite } from '../ai/composite.js';
import { setStep } from '../ai/tryon.js';
import { calInfo, ensureAr, pieceGeom, posText } from './calibration.js';
import { download, num1 } from './catalogue.js';
import { $ } from '../core/utils.js';
import { select } from '../editor/pieces.js';
import { tr, trDoc } from '../i18n/i18n.js';
import { openRecap, recapDoc } from '../project/recap.js';
import { toast } from '../ui/toast.js';

/* ---------- Order data ---------- */
export function orderRef(g) {
  if (!g.ref) {
    const d = new Date();
    const p = n => String(n).padStart(2, '0');
    g.ref = `ENC-${String(d.getFullYear()).slice(2)}${p(d.getMonth() + 1)}${p(d.getDate())}-${Math.random().toString(36).slice(2, 6).toUpperCase()}`;
  }
  return g.ref;
}
export function piecesOrdered(g) {
  return [...g.pieces].sort((a, b) => a.y - b.y || a.x - b.x);
}

/* ---------- Canvas renderers ---------- */
export async function annotated(g) {
  const c = await composite();
  const ctx = c.getContext('2d');
  const W = c.width,
    H = c.height;
  const k = W / g.w;
  const ci = calInfo(g);
  if (ci) {
    const A = [ci.Ax * k, ci.Ay * k],
      B = [ci.Bx * k, ci.By * k];
    const ext = Math.max(W, H);
    ctx.save();
    ctx.strokeStyle = 'rgba(255,90,31,.9)';
    ctx.lineWidth = Math.max(2, W * 0.0025);
    ctx.setLineDash([W * 0.012, W * 0.008]);
    ctx.beginPath();
    ctx.moveTo(A[0] - ci.ux * ext * 0.02, A[1] - ci.uy * ext * 0.02);
    ctx.lineTo(B[0] + ci.ux * ext * 0.02, B[1] + ci.uy * ext * 0.02);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#ff5a1f';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = Math.max(2, W * 0.003);
    ctx.beginPath();
    ctx.arc(A[0], A[1], W * 0.011, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = `600 ${Math.round(W * 0.024)}px Geist, system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    const lbl = tr('0 · milieu du col');
    const tw = ctx.measureText(lbl).width;
    const px = A[0] + W * 0.02,
      py = A[1];
    ctx.fillStyle = '#ff5a1f';
    roundRect(ctx, px - W * 0.008, py - W * 0.02, tw + W * 0.016, W * 0.04, W * 0.008);
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillText(lbl, px, py);
    ctx.restore();
  }
  const r = Math.max(14, W * 0.026);
  piecesOrdered(g).forEach((p, i) => {
    const x = p.x * W,
      y = p.y * H;
    ctx.save();
    ctx.fillStyle = '#111';
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = Math.max(2, r * 0.16);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `600 ${Math.round(r * 1.05)}px Geist, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(i + 1), x, y + r * 0.04);
    ctx.restore();
  });
  return c;
}
export function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
export function wrap(ctx, text, maxW) {
  const words = String(text ?? '').split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const t = line ? line + ' ' + w : w;
    if (ctx.measureText(t).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = t;
  }
  if (line) lines.push(line);
  return lines.length ? lines : [''];
}
/* A4 page at 150 dpi */
export async function renderPage(doc) {
  try {
    await document.fonts.ready;
  } catch (e) {}
  doc = trDoc(doc);
  const W = 1240,
    M = 80,
    INK = '#141414',
    MUT = '#6f6f6a',
    LINE = '#dcdcd6',
    ACC = '#ff5a1f';
  const F = (w, s, fam) =>
    `${w} ${s}px ${fam === 'serif' ? "'Instrument Serif', Georgia, serif" : fam === 'mono' ? "'Geist Mono', ui-monospace, monospace" : 'Geist, system-ui, sans-serif'}`;
  const img = doc.image;
  const iw = 440,
    ih = img ? Math.min(640, (iw * img.height) / img.width) : 0;
  const iwReal = img ? (ih * img.width) / img.height : 0;
  const meas = document.createElement('canvas').getContext('2d');
  const colX = [];
  let acc = M;
  const tw = W - 2 * M;
  doc.columns.forEach(c => {
    colX.push(acc);
    acc += c.w * tw;
  });
  meas.font = F(400, 20);
  const rowsL = doc.rows.map(r =>
    r.map((cell, ci) => {
      const cw = doc.columns[ci].w * tw - 16;
      const main = wrap(meas, cell.t ?? cell, cw);
      const sub = cell.s ? wrap(((meas.font = F(400, 16)), meas), cell.s, cw) : [];
      meas.font = F(400, 20);
      return { main, sub, warn: cell.warn ? wrap(meas, cell.warn, cw) : [] };
    }),
  );
  const rowH = rowsL.map(
    r => Math.max(...r.map(c => c.main.length * 28 + c.sub.length * 22 + c.warn.length * 22)) + 22,
  );
  const headTop = M,
    bodyTop = headTop + 150,
    tableTop = bodyTop + Math.max(ih, doc.side ? doc.side.length * 30 : 0) + 50;
  let H =
    tableTop +
    44 +
    rowH.reduce((a, b) => a + b, 0) +
    (doc.totals ? doc.totals.length * 36 + 30 : 0) +
    (doc.notes ? doc.notes.length * 28 + 30 : 0) +
    140;
  H = Math.max(H, 1754);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, W, H);
  ctx.textBaseline = 'alphabetic';
  // header
  ctx.fillStyle = INK;
  ctx.font = F(600, 20);
  ctx.letterSpacing = '6px';
  ctx.fillText('ENCORE', M, headTop + 20);
  const ew = ctx.measureText('ENCORE').width;
  ctx.letterSpacing = '0px';
  ctx.fillStyle = MUT;
  ctx.font = F(300, 26);
  ctx.fillText('/', M + ew + 18, headTop + 22);
  ctx.fillStyle = INK;
  ctx.font = `italic 30px 'Instrument Serif', Georgia, serif`;
  ctx.fillText('L’atelier', M + ew + 40, headTop + 22);
  ctx.textAlign = 'right';
  ctx.font = F(500, 18, 'mono');
  ctx.fillStyle = MUT;
  ctx.fillText(doc.ref, W - M, headTop + 20);
  ctx.fillText(doc.date, W - M, headTop + 46);
  ctx.textAlign = 'left';
  ctx.fillStyle = INK;
  ctx.font = F(400, 64, 'serif');
  ctx.fillText(doc.title, M, headTop + 108);
  ctx.fillStyle = MUT;
  ctx.font = F(400, 20);
  ctx.fillText(doc.subtitle || '', M, headTop + 140);
  // image
  if (img) {
    ctx.fillStyle = '#f4f4f1';
    roundRect(ctx, M, bodyTop, iw, ih, 14);
    ctx.fill();
    ctx.save();
    roundRect(ctx, M, bodyTop, iw, ih, 14);
    ctx.clip();
    ctx.drawImage(img, M + (iw - iwReal) / 2, bodyTop, iwReal, ih);
    ctx.restore();
  }
  // side info
  if (doc.side) {
    let y = bodyTop + 8;
    const x = M + iw + 48;
    for (const [k, v] of doc.side) {
      ctx.font = F(600, 14);
      ctx.fillStyle = MUT;
      ctx.fillText(k.toUpperCase(), x, y + 14);
      ctx.font = F(400, 20);
      ctx.fillStyle = INK;
      const ls = wrap(ctx, v, W - M - x);
      ls.slice(0, 3).forEach((l, i) => ctx.fillText(l, x, y + 40 + i * 26));
      y += 40 + Math.min(3, ls.length) * 26 + 18;
    }
  }
  // table
  let y = tableTop;
  ctx.font = F(600, 14);
  ctx.fillStyle = MUT;
  doc.columns.forEach((col, i) => {
    ctx.textAlign = col.num ? 'right' : 'left';
    ctx.fillText(col.h.toUpperCase(), col.num ? colX[i] + col.w * tw - 8 : colX[i] + 8, y + 20);
  });
  ctx.textAlign = 'left';
  y += 34;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(M, y);
  ctx.lineTo(W - M, y);
  ctx.stroke();
  rowsL.forEach((r, ri) => {
    const top = y + 30;
    r.forEach((cell, ci) => {
      const col = doc.columns[ci];
      const x = col.num ? colX[ci] + col.w * tw - 8 : colX[ci] + 8;
      ctx.textAlign = col.num ? 'right' : 'left';
      let yy = top;
      ctx.font = col.badge ? F(600, 18, 'mono') : F(ri === 0 && doc.boldFirst ? 600 : 400, 20);
      ctx.fillStyle = INK;
      if (col.badge) {
        ctx.fillStyle = INK;
        roundRect(ctx, colX[ci] + 6, top - 21, 40, 28, 14);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.textAlign = 'center';
        ctx.fillText(cell.main[0], colX[ci] + 26, top);
        ctx.textAlign = 'left';
      } else
        cell.main.forEach(l => {
          ctx.fillText(l, x, yy);
          yy += 28;
        });
      ctx.font = F(400, 16);
      ctx.fillStyle = MUT;
      cell.sub.forEach(l => {
        ctx.fillText(l, x, yy - 4);
        yy += 22;
      });
      ctx.fillStyle = '#c0392b';
      cell.warn.forEach(l => {
        ctx.fillText(l, x, yy - 4);
        yy += 22;
      });
    });
    ctx.textAlign = 'left';
    y += rowH[ri];
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(M, y);
    ctx.lineTo(W - M, y);
    ctx.stroke();
  });
  // totals
  if (doc.totals) {
    y += 20;
    for (const [k, v, strong] of doc.totals) {
      y += strong ? 44 : 32;
      ctx.font = strong ? F(600, 26) : F(400, 20);
      ctx.fillStyle = strong ? INK : MUT;
      ctx.textAlign = 'right';
      ctx.fillText(v, W - M, y);
      ctx.fillText(k, W - M - 240, y);
      ctx.textAlign = 'left';
    }
  }
  if (doc.notes) {
    y += 40;
    ctx.font = F(400, 18);
    ctx.fillStyle = MUT;
    for (const n of doc.notes) {
      for (const l of wrap(ctx, n, W - 2 * M)) {
        ctx.fillText(l, M, y);
        y += 26;
      }
    }
  }
  // footer
  ctx.strokeStyle = LINE;
  ctx.beginPath();
  ctx.moveTo(M, H - 90);
  ctx.lineTo(W - M, H - 90);
  ctx.stroke();
  ctx.font = F(400, 17);
  ctx.fillStyle = MUT;
  ctx.fillText(
    [state.shop.nom || 'Encore', state.shop.adresse, state.shop.telephone, state.shop.email]
      .filter(Boolean)
      .join('  ·  '),
    M,
    H - 56,
  );
  ctx.fillStyle = ACC;
  ctx.fillRect(M, H - 92, 60, 3);
  return c;
}
export const fmtDate = d =>
  d.toLocaleDateString(state.LANG === 'en' ? 'en-GB' : 'fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
export function poseRows(g) {
  return piecesOrdered(g).map((p, i) => {
    const gm = pieceGeom(p, g);
    return {
      i: i + 1,
      p,
      gm,
      size: gm.cal ? `${num1(gm.wcm)} × ${num1(gm.hcm)} cm` : `${num1(gm.wp)} % de large`,
      pos: posText(gm),
      angle: p.r ? `${p.r > 0 ? '+' : ''}${p.r}°` : '0°',
      kind: p.def.cat === 'pins' ? 'Broche · à épingler' : 'Pièce · à coudre ou thermocoller',
    };
  });
}
export function poseDoc(g, img) {
  const R = poseRows(g);
  const ci = calInfo(g);
  const rows = R.map(r => [
    { t: String(r.i) },
    { t: r.p.def.name, s: [r.p.def.info?.reference, r.kind].filter(Boolean).join(' · ') },
    { t: r.pos },
    { t: r.size },
    { t: r.angle },
  ]);
  const notes = ci
    ? [
        `Référence : milieu du col (point 0). Axe vertical tracé du col au bas du vêtement (${num1(g.cal.cm)} cm). « Sous le col » se mesure le long de cet axe, « à gauche / à droite » perpendiculairement, vue de face. Les positions désignent le centre de chaque pièce.`,
      ]
    : [
        'Vêtement non étalonné : positions en pourcentage de la photo. Étalonnez le vêtement dans l’atelier pour obtenir des cotes en centimètres.',
      ];
  notes.push('Angle : rotation dans le sens horaire, vue de face.');
  return {
    title: 'Fiche de pose',
    subtitle: g.name + ' · ' + g.pieces.length + ' élément' + (g.pieces.length > 1 ? 's' : ''),
    ref: orderRef(g),
    date: fmtDate(new Date()),
    image: img,
    side: [
      ['Vêtement', g.name],
      ['Étalonnage', ci ? `${num1(g.cal.cm)} cm (col → bas)` : 'Non étalonné'],
      ['Éléments', String(g.pieces.length)],
    ].concat(g.client ? [['Client', g.client.name]] : []),
    columns: [
      { h: 'N°', w: 0.07, badge: true },
      { h: 'Pièce', w: 0.3 },
      { h: 'Position du centre', w: 0.37 },
      { h: 'Taille', w: 0.16, num: true },
      { h: 'Angle', w: 0.1, num: true },
    ],
    rows,
    notes,
  };
}

/* ---------- Print ---------- */
export function esc(s) {
  return String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
}
export function printDoc(doc, imgURL) {
  const th = doc.columns
    .map(
      c =>
        `<th style="text-align:${c.num ? 'right' : 'left'};font-size:8pt;letter-spacing:.06em;text-transform:uppercase;color:#6f6f6a;padding:5pt 4pt;border-bottom:1pt solid #141414">${esc(c.h)}</th>`,
    )
    .join('');
  const tr = doc.rows
    .map(
      r =>
        '<tr>' +
        r
          .map((cell, i) => {
            const c = doc.columns[i];
            return `<td style="text-align:${c.num ? 'right' : 'left'};padding:6pt 4pt;border-bottom:.5pt solid #dcdcd6;vertical-align:top">${esc(cell.t)}${cell.s ? `<div style="color:#6f6f6a;font-size:8.5pt">${esc(cell.s)}</div>` : ''}${cell.warn ? `<div style="color:#c0392b;font-size:8.5pt">${esc(cell.warn)}</div>` : ''}</td>`;
          })
          .join('') +
        '</tr>',
    )
    .join('');
  const tot = doc.totals
    ? `<table style="margin:10pt 0 0 auto;border-collapse:collapse">${doc.totals.map(([k, v, s]) => `<tr><td style="padding:3pt 16pt 3pt 0;color:${s ? '#141414' : '#6f6f6a'};${s ? 'font-weight:600;font-size:13pt;border-top:1pt solid #141414;padding-top:6pt' : ''}">${esc(k)}</td><td style="text-align:right;${s ? 'font-weight:600;font-size:13pt;border-top:1pt solid #141414;padding-top:6pt' : ''}">${esc(v)}</td></tr>`).join('')}</table>`
    : '';
  const side = (doc.side || [])
    .map(
      ([k, v]) =>
        `<div style="margin-bottom:8pt"><div style="font-size:7.5pt;letter-spacing:.08em;text-transform:uppercase;color:#6f6f6a">${esc(k)}</div><div>${esc(v)}</div></div>`,
    )
    .join('');
  $('#printArea').innerHTML =
    `<div style="display:flex;justify-content:space-between;align-items:baseline"><div style="font-weight:600;letter-spacing:.3em;font-size:9pt">ENCORE <span style="color:#aaa;font-weight:300">/</span> <i style="font-family:'Instrument Serif',Georgia,serif;letter-spacing:0;font-weight:400;font-size:13pt">L’atelier</i></div><div style="font-family:'Geist Mono',monospace;font-size:8.5pt;color:#6f6f6a;text-align:right">${esc(doc.ref)}<br>${esc(doc.date)}</div></div>
  <h1 style="font-family:'Instrument Serif',Georgia,serif;font-weight:400;font-size:30pt;margin:10pt 0 2pt">${esc(doc.title)}</h1><div style="color:#6f6f6a;margin-bottom:12pt">${esc(doc.subtitle)}</div>
  <div style="display:flex;gap:18pt;margin-bottom:14pt"><img src="${imgURL}" style="width:62mm;border-radius:4pt;background:#f4f4f1"><div>${side}</div></div>
  <table style="width:100%;border-collapse:collapse;font-size:9.5pt"><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table>${tot}
  <div style="margin-top:12pt;color:#6f6f6a;font-size:8.5pt">${(doc.notes || []).map(n => `<p style="margin:0 0 3pt">${esc(n)}</p>`).join('')}</div>
  <div style="margin-top:18pt;border-top:.5pt solid #dcdcd6;padding-top:6pt;color:#6f6f6a;font-size:8pt">${esc([state.shop.nom || 'Encore', state.shop.adresse, state.shop.telephone, state.shop.email].filter(Boolean).join(' · '))}</div>`;
  const imgs = [...$('#printArea').querySelectorAll('img')];
  Promise.all(
    imgs.map(i =>
      i.complete
        ? 1
        : new Promise(r => {
            i.onload = i.onerror = r;
          }),
    ),
  ).then(() => {
    window.print();
  });
}

/* ---------- Modals ---------- */
export function openModal(id) {
  closeAllModals();
  $(id).hidden = false;
}
export function closeAllModals() {
  document.querySelectorAll('.modal').forEach(m => (m.hidden = true));
  clearInterval(state.timer);
  setStep(state.cur ? 2 : 1);
}
state.lastRecap = null;
state.lastPose = null;
export async function recapPNG(R) {
  const doc = recapDoc(R, R.img || (await composite()));
  return await renderPage(doc);
}
export async function openPose() {
  if (!state.cur) {
    toast('Choisissez d’abord un vêtement.');
    return;
  }
  if (!state.cur.pieces.length) {
    toast('Posez au moins une pièce pour générer la fiche de pose.');
    return;
  }
  select(null);
  await Promise.all(state.cur.pieces.map(p => ensureAr(p.def)));
  const ci = calInfo(state.cur);
  $('#pWarn').hidden = !!ci;
  $('#pRef').textContent = orderRef(state.cur);
  $('#pMeta').innerHTML =
    `<span>Vêtement <b>${esc(state.cur.name)}</b></span><span>Référence <b>${ci ? 'milieu du col' : 'coin haut gauche de la photo'}</b></span>` +
    (ci ? `<span>Étalonnage <b>${num1(state.cur.cal.cm)} cm</b></span>` : '');
  const rows = poseRows(state.cur);
  $('#pRows').innerHTML = rows
    .map(
      r =>
        `<tr><td><span class="no">${r.i}</span></td><td>${esc(r.p.def.name)}<span class="sub">${esc([r.p.def.info?.reference, r.kind].filter(Boolean).join(' · '))}</span></td><td>${esc(r.pos)}</td><td class="num">${esc(r.size)}</td><td class="num">${esc(r.angle)}</td></tr>`,
    )
    .join('');
  $('#pNotes').innerHTML = poseDoc(state.cur, null)
    .notes.map(n => `<span>${esc(n)}</span>`)
    .join('');
  $('#pImg').removeAttribute('src');
  openModal('#poseModal');
  const c = await annotated(state.cur);
  state.lastPose = c;
  $('#pImg').src = c.toDataURL('image/png');
}

export function init() {
  document.querySelectorAll('.modal').forEach(m => {
    m.addEventListener('pointerdown', e => {
      if (e.target === m) closeAllModals();
    });
    m.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeAllModals));
  });
  $('#btnRecap').addEventListener('click', openRecap);
  $('#rPng').addEventListener('click', async () => {
    const c = await recapPNG(state.lastRecap);
    c.toBlob(b => download(`${state.lastRecap.ref}-recapitulatif.png`, b), 'image/png');
  });
  $('#rPrint').addEventListener('click', async () => {
    const img = state.lastRecap.img || (await composite());
    printDoc(recapDoc(state.lastRecap, img), img.toDataURL('image/png'));
  });
  $('#btnPose').addEventListener('click', openPose);
  $('#pPng').addEventListener('click', async () => {
    const img = state.lastPose || (await annotated(state.cur));
    const c = await renderPage(poseDoc(state.cur, img));
    c.toBlob(b => download(`${orderRef(state.cur)}-fiche-de-pose.png`, b), 'image/png');
  });
  $('#pPrint').addEventListener('click', async () => {
    const img = state.lastPose || (await annotated(state.cur));
    printDoc(poseDoc(state.cur, img), img.toDataURL('image/png'));
  });
}
