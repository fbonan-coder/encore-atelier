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
        <div class="brand"><span class="word"><img class="logo" src="/encore.png" alt="Encore" /></span><span class="slash">/</span><span class="sub">L’atelier</span></div>
        <h2 id="authTitle">${t('Connexion')}</h2>
        <p class="auth-hint" id="authHint">${opts.reason ? t(opts.reason) : t('Connectez-vous pour retrouver votre dressing et vos projets.')}</p>
        <label class="lbl">${t('E-mail')}<input class="input" type="email" id="authEmail" autocomplete="email" required /></label>
        <label class="lbl">${t('Mot de passe')}<input class="input" type="password" id="authPw" autocomplete="current-password" minlength="6" required /></label>
        <p class="auth-err" id="authErr" role="alert"></p>
        <button class="btn primary" type="submit" id="authGo">${t('Se connecter')}</button>
        <p class="auth-switch" id="authForgotP"><button class="linkbtn" type="button" id="authForgot">${t('Mot de passe oublié ?')}</button></p>
        <p class="auth-switch" id="authSwitch"><span id="authQ">${t('Pas encore de compte ?')}</span> <button class="linkbtn" type="button" id="authMode">${t('Créer un compte')}</button></p>
        ${opts.closable ? `<p class="auth-switch"><button class="linkbtn" type="button" id="authLater">${t('Plus tard')}</button></p>` : ''}
      </form>`;
    document.body.appendChild(box);
    const $ = s => box.querySelector(s);
    let signup = false;
    const said = m => {
      $('#authErr').classList.remove('ok');
      $('#authErr').textContent = m;
    };
    const mode = () => {
      $('#authTitle').textContent = t(signup ? 'Créer un compte' : 'Connexion');
      $('#authGo').textContent = t(signup ? 'Créer le compte' : 'Se connecter');
      $('#authQ').textContent = t(signup ? 'Vous avez déjà un compte ?' : 'Pas encore de compte ?');
      $('#authMode').textContent = t(signup ? 'Se connecter' : 'Créer un compte');
      $('#authPw').autocomplete = signup ? 'new-password' : 'current-password';
      $('#authForgotP').hidden = signup;
      said('');
    };
    $('#authForgot').addEventListener('click', async () => {
      const email = $('#authEmail').value.trim();
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
        said(t('Indiquez d’abord votre adresse e-mail ci-dessus.'));
        $('#authEmail').focus();
        return;
      }
      try {
        await R.forgotPassword(email);
        said(t('Si un compte existe avec cette adresse, un e-mail vient de partir avec un lien pour choisir un nouveau mot de passe.'));
        $('#authErr').classList.add('ok');
      } catch (err) {
        said(tm(err.message));
      }
    });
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
      if (opts.recover) {
        if (pw.length < 6) return said(t('Choisissez un mot de passe d’au moins 6 caractères.'));
        try {
          await R.newPassword(pw);
          history.replaceState(null, '', location.pathname);
          box.remove();
          resolve(true);
        } catch (err) {
          said(tm(err.message));
        }
        return;
      }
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
    if (opts.recover) {
      $('#authTitle').textContent = t('Nouveau mot de passe');
      $('#authHint').textContent = t('Choisissez votre nouveau mot de passe.');
      $('#authGo').textContent = t('Enregistrer');
      $('#authPw').autocomplete = 'new-password';
      $('#authEmail').closest('label').hidden = $('#authForgotP').hidden = $('#authSwitch').hidden = true;
    }
    setTimeout(() => $(opts.recover ? '#authPw' : '#authEmail').focus(), 0);
  });
}
