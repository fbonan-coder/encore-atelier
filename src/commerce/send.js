import { state } from '../core/state.js';
import { composite } from '../ai/composite.js';
import { download, isClient, money } from './catalogue.js';
import { openModal, recapPNG } from './documents.js';
import { $ } from '../core/utils.js';
import { range } from '../domain/estimate.js';
import { montageJSON } from '../montage/montage.js';
import { openProject } from '../project/project.js';
import { buildRecap } from '../project/recap.js';
import { toast } from '../ui/toast.js';

/* ---------- Send to shop ---------- */
state.lastMail = { to: '', body: '' };
export function openSend() {
  if (!state.cur) {
    toast('Choisissez d’abord un vêtement.');
    return;
  }
  if (!state.cur.pieces.length) {
    toast('Posez au moins une pièce avant d’envoyer votre création.');
    return;
  }
  const c = state.cur.client || {};
  try {
    const saved = JSON.parse(localStorage.getItem('encore.client') || '{}');
    Object.assign(c, { ...saved, ...c });
  } catch (e) {}
  $('#cName').value = c.name || '';
  $('#cEmail').value = c.email || '';
  $('#cPhone').value = c.phone || '';
  $('#cMsg').value = c.message || '';
  $('#cShop').value = state.shop.email || '';
  $('#cShop').closest('label').hidden = !!state.shop.email && isClient();
  $('#sErr').textContent = '';
  $('#sendForm').hidden = false;
  $('#sentBox').hidden = true;
  openModal('#sendModal');
  setTimeout(() => $('#cName').focus(), 0);
}
export function copyText(t, label) {
  navigator.clipboard?.writeText(t).then(
    () => toast(label + ' copié.'),
    () => toast('Copie impossible : sélectionnez le texte manuellement.'),
  );
}

export function init() {
  $('#rSend').addEventListener('click', openSend);
  /* the client's only way to send: the project (price, questions, checks), then the atelier receives it */
  $('#btnSend').addEventListener('click', () => openProject('est'));
  $('#sendForm').addEventListener('submit', async e => {
    e.preventDefault();
    const name = $('#cName').value.trim(),
      email = $('#cEmail').value.trim(),
      phone = $('#cPhone').value.trim(),
      message = $('#cMsg').value.trim(),
      to = $('#cShop').value.trim();
    if (!name || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      $('#sErr').textContent = 'Indiquez votre nom et une adresse e-mail valide.';
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(to)) {
      $('#sErr').textContent = 'Indiquez l’adresse e-mail de la boutique.';
      return;
    }
    state.cur.client = { name, email, phone, message };
    try {
      localStorage.setItem('encore.client', JSON.stringify({ name, email, phone }));
      localStorage.setItem('encore.shopEmail', to);
    } catch (err) {}
    if (!state.shop.email) state.shop.email = to;
    const R = buildRecap(state.cur);
    R.img = await composite();
    const f1 = `${R.ref}-montage.encore.json`,
      f2 = `${R.ref}-recapitulatif.png`;
    const json = await montageJSON();
    download(f1, new Blob([json], { type: 'application/json' }));
    const page = await recapPNG(R);
    await new Promise(r =>
      page.toBlob(b => {
        download(f2, b);
        r();
      }, 'image/png'),
    );
    const body = [
      `Bonjour,`,
      ``,
      `Voici ma demande de personnalisation ${R.ref}.`,
      ``,
      `Vêtement : ${state.cur.name}`,
      ...R.lines
        .filter(l => !l.garment)
        .map(
          l => `- ${l.qty} × ${l.name}${l.ref ? ` (${l.ref})` : ''}${l.total != null ? ` : ${money(l.total)}` : ''}`,
        ),
      R.poseQty ? `Pose : ${money(R.pose)}` : null,
      `Fourchette : ${range(R.low, R.high)} (délai indicatif ${R.delai} jours ouvrés)`,
      ``,
      message ? `Message : ${message}` : null,
      message ? `` : null,
      `Pièces jointes : ${f1} et ${f2}`,
      ``,
      name,
      email,
      phone,
    ]
      .filter(x => x != null)
      .join('\n');
    state.lastMail = { to, body };
    $('#sRef').textContent = R.ref;
    $('#sF1').textContent = f1;
    $('#sF2').textContent = f2;
    $('#sTo').textContent = to;
    $('#sendForm').hidden = true;
    $('#sentBox').hidden = false;
    const mail = `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(`Demande de personnalisation ${R.ref} · ${state.cur.name}`)}&body=${encodeURIComponent(body)}`;
    setTimeout(() => {
      const a = document.createElement('a');
      a.href = mail;
      a.click();
    }, 400);
  });
  $('#sCopyTo').addEventListener('click', () => copyText(state.lastMail.to, 'Adresse'));
  $('#sCopyMsg').addEventListener('click', () => copyText(state.lastMail.body, 'Message'));
}
