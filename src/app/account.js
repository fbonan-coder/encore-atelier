import { $ } from '../core/utils.js';
import { openConfig } from '../config/tables.js';
import { backend, isStaff, signOut } from '../services/backend.js';

/* account block of the settings popover and the empty-state shortcut to the admin */
export function init() {
  document.body.classList.toggle('remote', backend.remote);
  $('#btnConfig').classList.toggle('admin-access', isStaff());
  if (backend.remote)
    $('#accountLine').textContent = backend.email + ' · ' + (backend.role === 'staff' ? 'atelier' : 'client');
  $('#btnSignOut').addEventListener('click', signOut);
  $('#btnAdmin0').addEventListener('click', openConfig);
}
