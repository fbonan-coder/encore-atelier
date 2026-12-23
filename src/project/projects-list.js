import { state } from '../core/state.js';
import { download, duration, money } from '../commerce/catalogue.js';
import { closeAllModals, esc, openModal } from '../commerce/documents.js';
import { $, ICO } from '../core/utils.js';
import { GTYPE_FR, Q, slotLabel } from '../domain/fiche.js';
import { DAMAGE_FR, SUPPORT_FR, ZONE_FR } from '../domain/referentiel.js';
import { DB } from '../dressing/dressing.js';
import { gdText } from '../garment/details.js';
import { loadMontage } from '../montage/montage.js';
import { PSTATUS } from './project.js';
import { isClient } from '../commerce/catalogue.js';
import { range } from '../domain/estimate.js';
import { newProjectsCount, requireAccount } from '../services/backend.js';
import { toast } from '../ui/toast.js';

/* ---------- Liste des projets ---------- */
state.pjCache = [];
/* new projects waiting for the atelier: badge on the button, line in « À faire » */
export async function countNewProjects() {
  if (isClient()) return 0;
  try {
    state.newProjects = await newProjectsCount();
  } catch (e) {}
  const b = $('#pjBadge');
  b.hidden = !state.newProjects;
  b.textContent = state.newProjects || '';
  return state.newProjects;
}
/* the client follows their projects with simple words */
const CLIENT_STATUS = {
  a_attribuer: ['Reçu', 'L’atelier l’a bien reçu et va l’étudier.'],
  attribue: ['Pris en charge', 'Un artisan a été choisi pour votre pièce.'],
  en_cours: ['En réalisation', 'L’artisan travaille sur votre pièce.'],
  controle: ['Contrôle qualité', 'Votre pièce est terminée, nous la vérifions.'],
  termine: ['Terminé', 'Votre pièce est prête.'],
  annule: ['Annulé', 'Ce projet n’est plus en cours.'],
};
function renderMine() {
  const box = $('#pjMine');
  box.innerHTML = state.pjCache.length
    ? state.pjCache
        .map(p => {
          const [s, h] = CLIENT_STATUS[p.status];
          return `<article class="pj-card" data-id="${esc(p.id)}"><img alt="" src="${esc(p.thumb)}"><div><h3>${esc(p.name)}</h3><p class="pj-ref"><span>${esc(p.ref)}</span> · <span>${new Date(p.created).toLocaleDateString(state.LANG === 'en' ? 'en-GB' : 'fr-FR')}</span> · <span>${range(p.estimate.low, p.estimate.high)}</span></p><p class="pj-st"><b>${s}</b> <span>${h}</span></p><button class="btn" type="button" data-pa="open">Revoir la création</button></div></article>`;
        })
        .join('')
    : '<div class="cfg-empty">Vous n’avez pas encore envoyé de projet. Composez votre pièce, puis touchez « Envoyer ma création ».</div>';
}
export async function openProjects(filter = '') {
  const mine = isClient();
  if (mine && !(await requireAccount('Connectez-vous pour retrouver les projets que vous avez envoyés.'))) return;
  try {
    state.pjCache = (await DB.all('projects')).map(cleanProject).sort((a, b) => b.created - a.created);
  } catch (e) {
    toast('Projets indisponibles : ' + e.message);
    state.pjCache = [];
  }
  const f = $('#pjFilter');
  f.innerHTML =
    `<option value="">Tous les statuts</option>` +
    Object.entries(PSTATUS)
      .map(([k, v]) => `<option value="${k}">${v}</option>`)
      .join('');
  $('#pjTitle').textContent = mine ? 'Mes projets' : 'Projets';
  $('#pjFilter').hidden = mine;
  $('#pjTable').hidden = mine;
  $('#pjMine').hidden = !mine;
  f.value = filter;
  if (mine) renderMine();
  else {
    renderProjects();
    countNewProjects();
  }
  openModal('#projectsModal');
}
/* a project comes from the client's browser: pictures must be pictures, numbers numbers, lists lists */
const pic = v => (typeof v === 'string' && /^(data:image\/|blob:)/.test(v) ? v : '');
const num = v => (Number.isFinite(+v) ? +v : 0);
const arr = v => (Array.isArray(v) ? v : []);
export function cleanProject(p) {
  const e = p.estimate || {},
    t = p.tech || {};
  return {
    ...p,
    id: String(p.id),
    thumb: pic(p.thumb),
    created: num(p.created),
    status: PSTATUS[p.status] ? p.status : 'a_attribuer',
    estimate: { ...e, low: num(e.low), high: num(e.high), minutes: num(e.minutes), delaiJours: num(e.delaiJours) },
    techs: arr(p.techs),
    toConfirm: arr(p.toConfirm),
    warnings: arr(p.warnings),
    damages: arr(p.damages),
    history: arr(p.history),
    photos: Object.fromEntries(Object.entries(p.photos || {}).filter(([, v]) => pic(v))),
    tech: { ...t, img: pic(t.img), cal: t.cal ? String(t.cal) : null, rows: arr(t.rows).map(r => ({ ...r, mats: arr(r.mats) })) },
  };
}
export function suggestArtisans(rec) {
  const load = a =>
    state.pjCache.filter(p => p.artisan === a.id && ['attribue', 'en_cours'].includes(p.status)).length /
    (a.capacite || 1);
  return state.REF.artisans
    .filter(a => (rec.techs || []).every(t => (a.techniques || []).includes(t)))
    .sort((a, b) => load(a) - load(b));
}
export function renderProjects() {
  const fv = $('#pjFilter').value;
  const list = state.pjCache.filter(p => !fv || p.status === fv);
  $('#pjEmpty').hidden = list.length > 0;
  $('#pjRows').innerHTML = list
    .map(p => {
      const sug = suggestArtisans(p);
      const sid = new Set(sug.map(a => a.id));
      return `<tr data-id="${esc(p.id)}"><td><img class="cfg-thumb" alt="" src="${esc(p.thumb)}"></td><td class="mono" style="font-family:var(--mono);font-size:12px">${esc(p.ref)}</td><td>${esc(p.name)}<span class="sub" style="display:block;font-size:11.5px;color:var(--muted)">${p.level === 'qualifiee' ? 'Pièce qualifiée' : 'Pièce repérée'}${p.toConfirm?.length ? ' · à confirmer' : ''}</span></td>
    <td>${esc(p.client?.name || '—')}</td><td class="num" style="white-space:nowrap">${money(p.estimate.low)} – ${money(p.estimate.high)}</td>
    <td><select data-pj="status">${Object.entries(PSTATUS)
      .map(([k, v]) => `<option value="${k}"${k === p.status ? ' selected' : ''}>${v}</option>`)
      .join('')}</select></td>
    <td><select data-pj="artisan"><option value="">—</option>${[...sug, ...state.REF.artisans.filter(a => !sid.has(a.id))].map(a => `<option value="${a.id}"${a.id === p.artisan ? ' selected' : ''}>${esc(a.nom)}${sid.has(a.id) ? ' (suggéré)' : ''}</option>`).join('')}</select></td>
    <td style="white-space:nowrap;font-size:12px">${new Date(p.created).toLocaleDateString(state.LANG === 'en' ? 'en-GB' : 'fr-FR')}</td>
    <td><div class="cfg-acts"><button class="icon-btn" data-pa="open" title="Ouvrir le montage" aria-label="Ouvrir le montage">${ICO('<path d="M14 3h7v7"/><path d="M10 14 21 3"/><path d="M21 14v7H3V3h7"/>')}</button><button class="icon-btn" data-pa="tech" title="Fiche technique" aria-label="Fiche technique">${ICO('<path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7M9 8h3"/>')}</button><button class="icon-btn" data-pa="export" title="Exporter le projet (JSON)" aria-label="Exporter">${ICO('<path d="M12 4v11"/><path d="m7 10 5 5 5-5"/><path d="M4 20h16"/>')}</button><button class="icon-btn danger" data-pa="del" title="Supprimer" aria-label="Supprimer">${ICO('<path d="M4 7h16"/><path d="M6 7l1 12a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1l1-12"/><path d="M9 7V4h6v3"/>')}</button></div></td></tr>`;
    })
    .join('');
}
export function printTech(p) {
  const a = state.REF.artisans.find(x => x.id === p.artisan);
  const f = p.fiche || {};
  const kv = (k, v) =>
    `<div style="margin-bottom:6pt"><div style="font-size:7.5pt;letter-spacing:.08em;text-transform:uppercase;color:#6f6f6a">${esc(k)}</div><div>${esc(v || '—')}</div></div>`;
  const opt = (k, v) => (v ? Q[k]?.opts[v] || (v === 'inconnu' ? 'À confirmer' : v) : '—');
  const photos = Object.entries(p.photos || {})
    .map(
      ([k, src]) =>
        `<figure style="margin:0;width:42mm"><img src="${esc(src)}" style="width:42mm;height:32mm;object-fit:cover;border-radius:3pt"><figcaption style="font-size:7.5pt;color:#6f6f6a">${esc(slotLabel(k).fr)}</figcaption></figure>`,
    )
    .join('');
  $('#printArea').innerHTML =
    `<div style="display:flex;justify-content:space-between;align-items:baseline"><div style="font-weight:600;letter-spacing:.3em;font-size:9pt">ENCORE <span style="color:#aaa;font-weight:300">/</span> <i style="font-family:'Instrument Serif',Georgia,serif;letter-spacing:0;font-weight:400;font-size:13pt">L’atelier</i></div><div style="font-family:'Geist Mono',monospace;font-size:8.5pt;color:#6f6f6a;text-align:right">${esc(p.ref)}<br>${new Date().toLocaleDateString(state.LANG === 'en' ? 'en-GB' : 'fr-FR')}</div></div>
  <h1 style="font-family:'Instrument Serif',Georgia,serif;font-weight:400;font-size:28pt;margin:8pt 0 2pt">Fiche technique</h1><div style="color:#6f6f6a;margin-bottom:10pt">${esc(p.name)} · ${esc(a?.nom || 'Artisan à attribuer')}</div>
  <div style="display:flex;gap:16pt;margin-bottom:12pt"><img src="${esc(p.tech.img)}" style="width:70mm;border-radius:4pt;background:#f4f4f1"><div style="columns:2;column-gap:14pt;flex:1">
    ${kv('Type de pièce', GTYPE_FR[f.type])}${kv('Matière', opt('matiere', f.matiere))}${kv('Épaisseur', opt('epaisseur', f.epaisseur))}${kv('Entretien', opt('entretien', f.entretien))}${kv('Doublure', opt('doublure', f.doublure))}${kv('Support (coefficient)', f.support ? SUPPORT_FR[f.support] : 'À confirmer')}${gdText(
      f.details,
    )
      .map(([k, v]) => kv(k, v))
      .join('')}
    ${kv('Étalonnage', p.tech.cal ? p.tech.cal + ' cm (col → bas)' : 'Non étalonné')}${kv('Délai', p.estimate.delaiJours + ' jours ouvrés')}${kv('Temps de référence', duration(p.estimate.minutes))}${kv('Forfait artisan', money((p.estimate.minutes / 60) * (state.REF.settings.taux || 0)))}</div></div>
  <table style="width:100%;border-collapse:collapse;font-size:9pt"><thead><tr>${['N°', 'Élément', 'Technique · zone', 'Position du centre', 'Taille', 'Angle', 'Matières', 'Temps'].map((h, i) => `<th style="text-align:${i >= 4 && i !== 6 ? 'right' : 'left'};font-size:7.5pt;letter-spacing:.06em;text-transform:uppercase;color:#6f6f6a;padding:4pt;border-bottom:1pt solid #141414">${h}</th>`).join('')}</tr></thead>
  <tbody>${p.tech.rows.map(r => `<tr>${[esc(r.n), esc(r.name) + (r.ref ? `<div style="color:#6f6f6a;font-size:8pt">${esc(r.ref)}</div>` : ''), esc(r.tech) + '<div style="color:#6f6f6a;font-size:8pt">' + esc(r.zone) + '</div>', esc(r.pos), esc(r.size), esc(r.angle), r.mats.length ? r.mats.map(esc).join('<br>') : '—', esc(r.minutes) + ' min'].map((v, i) => `<td style="padding:5pt 4pt;border-bottom:.5pt solid #dcdcd6;vertical-align:top;text-align:${i >= 4 && i !== 6 ? 'right' : 'left'}">${v}</td>`).join('')}</tr>`).join('')}</tbody></table>
  ${p.damages?.length ? `<p style="font-size:9pt;margin:10pt 0 0"><b>Accidents à traiter :</b> ${p.damages.map(d => `${esc(DAMAGE_FR[d.type] || '')} (${esc(d.size)}, ${esc(ZONE_FR[d.zone] || '')})${d.ask ? ' — solution sur mesure demandée' : ''}`).join(' · ')}</p>` : ''}
  ${p.toConfirm?.length ? `<p style="font-size:9pt;margin:6pt 0 0"><b>À confirmer à réception :</b> ${p.toConfirm.map(k => esc(Q[k]?.fr || k)).join(' · ')}</p>` : ''}
  ${p.warnings?.length ? `<p style="font-size:9pt;margin:6pt 0 0"><b>Points d’attention :</b> ${p.warnings.map(esc).join(' · ')}</p>` : ''}
  ${p.notes ? `<p style="font-size:9pt;margin:6pt 0 0"><b>Précisions :</b> ${esc(p.notes)}</p>` : ''}
  ${photos ? `<div style="display:flex;flex-wrap:wrap;gap:8pt;margin-top:12pt">${photos}</div>` : ''}
  <p style="font-size:8pt;color:#6f6f6a;margin-top:12pt">Positions : centre de chaque élément, depuis le milieu du col le long de l’axe du vêtement, vue de face. Le temps de référence sert de base à la rémunération au forfait ; notez le temps réel en fin de projet pour recalibrer les valeurs.</p>`;
  const imgs = [...$('#printArea').querySelectorAll('img')];
  Promise.all(
    imgs.map(i =>
      i.complete
        ? 1
        : new Promise(r => {
            i.onload = i.onerror = r;
          }),
    ),
  ).then(() => window.print());
}

export function init() {
  $('#pjFilter').addEventListener('change', renderProjects);
  $('#pjRows').addEventListener('change', async e => {
    const s = e.target.closest('[data-pj]');
    if (!s) return;
    const p = state.pjCache.find(x => x.id === s.closest('tr').dataset.id);
    if (!p) return;
    if (s.dataset.pj === 'status') {
      p.status = s.value;
      p.history.push({ t: Date.now(), status: s.value, note: 'Statut : ' + PSTATUS[s.value] });
    } else {
      p.artisan = s.value || null;
      const a = state.REF.artisans.find(x => x.id === p.artisan);
      p.history.push({ t: Date.now(), status: p.status, note: 'Artisan : ' + (a?.nom || 'aucun') });
      if (p.artisan && p.status === 'a_attribuer') {
        p.status = 'attribue';
        p.history.push({ t: Date.now(), status: 'attribue', note: 'Statut : ' + PSTATUS.attribue });
      }
    }
    p.updated = Date.now();
    try {
      await DB.put(p, 'projects');
    } catch (err) {
      toast('Modification non enregistrée : ' + err.message);
    }
    renderProjects();
    countNewProjects();
  });
  $('#pjMine').addEventListener('click', async e => {
    const p = e.target.closest('[data-pa]') && state.pjCache.find(x => x.id === e.target.closest('[data-id]').dataset.id);
    if (!p) return;
    closeAllModals();
    await loadMontage(new File([p.montage], p.name + '.encore.json', { type: 'application/json' }));
    state.guide?.resume();
  });
  countNewProjects();
  document.addEventListener('visibilitychange', () => !document.hidden && countNewProjects());
  $('#pjRows').addEventListener('click', async e => {
    const b = e.target.closest('[data-pa]');
    if (!b) return;
    const p = state.pjCache.find(x => x.id === b.closest('tr').dataset.id);
    if (!p) return;
    if (b.dataset.pa === 'open') {
      closeAllModals();
      await loadMontage(new File([p.montage], p.ref + '.encore.json', { type: 'application/json' }));
      return;
    }
    if (b.dataset.pa === 'tech') {
      printTech(p);
      return;
    }
    if (b.dataset.pa === 'export') {
      download(
        `${p.ref}-projet.json`,
        new Blob([JSON.stringify({ app: 'encore-projet', version: 1, ...p })], { type: 'application/json' }),
      );
      return;
    }
    if (b.dataset.pa === 'del') {
      if (!b.dataset.armed) {
        b.dataset.armed = '1';
        b.classList.add('confirm');
        b.textContent = 'Supprimer ?';
        setTimeout(() => {
          if (b.isConnected) renderProjects();
        }, 3500);
        return;
      }
      await DB.del(p.id, 'projects');
      state.pjCache = state.pjCache.filter(x => x !== p);
      renderProjects();
      toast(`Projet ${p.ref} supprimé.`);
    }
  });
}
