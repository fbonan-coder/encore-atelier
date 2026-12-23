/* Data API used by the whole app. Two implementations behind the same contract:
   - Supabase (REMOTE): Postgres tables + Storage + Edge Function for OpenAI, with sign-in;
   - local: IndexedDB in this browser, no sign-in, OpenAI key typed in the settings.

   records.all(store) / put(rec, store) / del(id, store)   stores: 'dressing' | 'aiPieces' | 'projects'
       rec is a plain object with an id; Blobs and large data: URLs inside it are stored as files.
   catalog.list() → [{ id, kind, name, section, hidden, info, details, w, h, image: Blob }]
   catalog.save(row, imageBlob?) → saved row (with id) · catalog.remove(id)
   settings.get(key) (synchronous, preloaded at start) · settings.set(key, value)
   openaiFetch(path, opts) → Response, same as fetch('https://api.openai.com/v1/' + path, opts) */
import { REMOTE } from './env.js';
import { localDB } from './local-db.js';

let R = null; // remote module, loaded only when Supabase is configured
/* guest: Supabase mode without an account. The catalogue and the settings are read from the server; the
   dressing and the projects stay in this browser until the visitor signs in (then they move to the account).
   An account is asked for only when needed: sending a project to the atelier, or the AI. */
export const backend = { remote: REMOTE, role: 'staff', email: '', ready: false, guest: false };
export const isStaff = () => backend.role === 'staff';
let gateFn = null;
const accountHooks = [];
export const onAccount = fn => accountHooks.push(fn);

const cache = {};

export async function startBackend(gate) {
  if (REMOTE) {
    R = await import('./remote.js');
    gateFn = gate;
    let user = await R.currentUser();
    /* back from the « forgotten password » e-mail */
    if (user && R.recovering) await gate(R, { recover: true });
    if (!user) {
      /* no account: try as a guest (needs the security migration, which gives everyone a catalogue without the costs) */
      try {
        await R.catalog.probe();
        Object.assign(cache, await R.settings.all());
        backend.guest = true;
        backend.role = 'client';
      } catch (e) {
        user = await gate(R); // older base: the sign-in screen first, as before
      }
    }
    if (user) {
      const s = await R.loadProfile(user);
      backend.role = s.role;
      backend.email = s.email;
      Object.assign(cache, await R.settings.all());
    }
  } else {
    try {
      for (const r of await localDB.all('settings')) cache[r.key] = r.value;
    } catch (e) {}
  }
  backend.ready = true;
  return backend;
}
export async function signOut() {
  if (R) await R.signOut();
  location.reload();
}

const online = () => R && !backend.guest;
export const records = {
  all: (store = 'dressing') => (online() ? R.records.all(store) : localDB.all(store)),
  put: (rec, store = 'dressing') => (online() ? R.records.put(rec, store) : localDB.put(store, rec)),
  del: (id, store = 'dressing') => (online() ? R.records.del(id, store) : localDB.del(store, id)),
};

/* asks a guest to sign in or create an account (reason: why it is needed now). Resolves true once signed
   in; what the guest kept in this browser (dressing, projects, AI pieces) then moves to the account. */
let asking = null,
  declined = 0;
export function requireAccount(reason, { soft = false } = {}) {
  if (!R || !backend.guest) return Promise.resolve(true);
  /* several requests at once (photo clean-up and analysis): one window */
  if (asking) return asking;
  /* automatic requests (AI after a photo) do not ask again right after « Plus tard » */
  if (soft && Date.now() - declined < 5 * 60 * 1000) return Promise.resolve(false);
  asking = signInNow(reason).finally(() => (asking = null));
  return asking;
}
async function signInNow(reason) {
  const user = await gateFn(R, { reason, closable: true });
  if (!user) {
    declined = Date.now();
    return false;
  }
  const s = await R.loadProfile(user);
  backend.guest = false;
  backend.role = s.role;
  backend.email = s.email;
  for (const store of ['dressing', 'projects', 'aiPieces'])
    try {
      for (const rec of await localDB.all(store)) {
        await R.records.put(rec, store);
        await localDB.del(store, rec.id);
      }
    } catch (e) {
      console.warn('transfert vers le compte', store, e);
    }
  /* the atelier's account: everything (admin, catalogue edits) is loaded again */
  if (s.role === 'staff') location.reload();
  accountHooks.forEach(fn => fn());
  return true;
}

export const newProjectsCount = async () =>
  online()
    ? R.records.countNew()
    : R
      ? 0
      : (await localDB.all('projects')).filter(p => p.status === 'a_attribuer').length;

export const catalog = {
  async list() {
    if (R) return R.catalog.list();
    return (await localDB.all('designs')).sort((a, b) => (a.created_at || 0) - (b.created_at || 0));
  },
  async save(row, image) {
    if (R) return R.catalog.save(row, image);
    const old = row.id ? await localDB.get('designs', row.id) : null;
    const rec = {
      ...(old || {}),
      ...row,
      id: row.id || crypto.randomUUID(),
      created_at: old?.created_at || Date.now(),
    };
    if (image) rec.image = image;
    await localDB.put('designs', rec);
    const out = { ...rec };
    delete out.image;
    return out;
  },
  remove: id => (R ? R.catalog.remove(id) : localDB.del('designs', id)),
};

export const settings = {
  get: key => (cache[key] === undefined ? null : JSON.parse(JSON.stringify(cache[key]))),
  async set(key, value) {
    cache[key] = JSON.parse(JSON.stringify(value));
    if (R) await R.settings.set(key, cache[key]);
    else await localDB.put('settings', { key, value: cache[key] });
  },
};

export async function openaiFetch(path, opts) {
  if (
    R &&
    backend.guest &&
    !(await requireAccount('Créez un compte gratuit ou connectez-vous pour utiliser l’intelligence artificielle.', {
      soft: true,
    }))
  )
    return new Response(JSON.stringify({ error: { message: 'Connexion nécessaire.' } }), { status: 401 });
  if (R) return R.openaiFetch(path, opts);
  return fetch('https://api.openai.com/v1/' + path, opts);
}
