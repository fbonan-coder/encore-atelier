/* Sign-in screen (Supabase mode only). Resolves with the signed-in user.
   It is shown before the app starts, so it translates its own texts. */
import { EN } from '../i18n/en.js';
let en = false;
try {
  en = localStorage.getItem('encore.lang') === 'en';
} catch (e) {}
const t = s => (en && EN[s]) || s;
const tm = m => (en ? m.replace(/^([^:]+) : /, (x, a) => (EN[a] || a) + ': ') : m);
export function authGate(R, opts = {}) {
  return new Promise(resolve => {
    const box = document.createElement('div');
    box.id = 'authGate';
    box.innerHTML = `
      <form class="auth-card" novalidate>
        <div class="brand"><span class="word">ENCORE</span><span class="slash">/</span><span class="sub">L’atelier</span></div>
        <h2 id="authTitle">${t('Connexion')}</h2>
        <p class="auth-hint" id="authHint">${opts.reason ? t(opts.reason) : t('Connectez-vous pour retrouver votre dressing et vos projets.')}</p>
        <label class="lbl">${t('E-mail')}<input class="input" type="email" id="authEmail" autocomplete="email" required /></label>
        <label class="lbl">${t('Mot de passe')}<input class="input" type="password" id="authPw" autocomplete="current-password" minlength="6" required /></label>
        <p class="auth-err" id="authErr" role="alert"></p>
        <button class="btn primary" type="submit" id="authGo">${t('Se connecter')}</button>
        <p class="auth-switch"><span id="authQ">${t('Pas encore de compte ?')}</span> <button class="linkbtn" type="button" id="authMode">${t('Créer un compte')}</button></p>
        ${opts.closable ? `<p class="auth-switch"><button class="linkbtn" type="button" id="authLater">${t('Plus tard')}</button></p>` : ''}
      </form>`;
    document.body.appendChild(box);
    const $ = s => box.querySelector(s);
    let signup = false;
    const mode = () => {
      $('#authTitle').textContent = t(signup ? 'Créer un compte' : 'Connexion');
      $('#authGo').textContent = t(signup ? 'Créer le compte' : 'Se connecter');
      $('#authQ').textContent = t(signup ? 'Vous avez déjà un compte ?' : 'Pas encore de compte ?');
      $('#authMode').textContent = t(signup ? 'Se connecter' : 'Créer un compte');
      $('#authPw').autocomplete = signup ? 'new-password' : 'current-password';
      $('#authErr').textContent = '';
    };
    if (opts.closable)
      $('#authLater').addEventListener('click', () => {
        box.remove();
        resolve(null);
      });
    /* a guest asked to sign in: start with « Créer un compte » */
    if (opts.closable) signup = true;
    $('#authMode').addEventListener('click', () => {
      signup = !signup;
      mode();
    });
    $('form').addEventListener('submit', async e => {
      e.preventDefault();
      const email = $('#authEmail').value.trim(),
        pw = $('#authPw').value;
      if (!email || pw.length < 6) {
        $('#authErr').textContent = t('Indiquez votre e-mail et un mot de passe d’au moins 6 caractères.');
        return;
      }
      $('#authGo').disabled = true;
      $('#authErr').textContent = '';
      try {
        let user;
        if (signup) {
          const r = await R.signUp(email, pw);
          if (r.needsConfirm) {
            $('#authHint').textContent = t(
              'Compte créé. Confirmez votre adresse avec le lien reçu par e-mail, puis connectez-vous.',
            );
            signup = false;
            mode();
            return;
          }
          user = r.user;
        } else user = await R.signIn(email, pw);
        box.remove();
        resolve(user);
      } catch (err) {
        $('#authErr').textContent = tm(err.message);
      } finally {
        $('#authGo').disabled = false;
      }
    });
    mode();
    setTimeout(() => $('#authEmail').focus(), 0);
  });
}
