import { $ } from '../core/utils.js';
import { openConfig } from '../config/tables.js';
import { backend, isStaff, onAccount, requireAccount, signOut } from '../services/backend.js';

/* account block of the settings popover and the empty-state shortcut to the admin */
export function init() {
  document.body.classList.toggle('remote', backend.remote);
  $('#btnConfig').hidden = !isStaff();
  const line = () => {
    if (!backend.remote) return;
    $('#accountLine').textContent = backend.guest
      ? 'Vous n’êtes pas connecté : votre dressing reste dans ce navigateur.'
      : backend.email + ' · ' + (backend.role === 'staff' ? 'atelier' : 'client');
    $('#btnSignOut').textContent = backend.guest ? 'Se connecter ou créer un compte' : 'Se déconnecter';
  };
  line();
  onAccount(line);
  $('#btnSignOut').addEventListener('click', () => (backend.guest ? requireAccount() : signOut()));
  $('#btnAdmin0').addEventListener('click', openConfig);
}
