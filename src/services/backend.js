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
export const backend = { remote: REMOTE, role: 'staff', email: '', ready: false };
export const isStaff = () => backend.role === 'staff';

const cache = {};

export async function startBackend(gate) {
  if (REMOTE) {
    R = await import('./remote.js');
    let user = await R.currentUser();
    if (!user) user = await gate(R); // shows the sign-in screen, resolves once signed in
    const s = await R.loadProfile(user);
    backend.role = s.role;
    backend.email = s.email;
    Object.assign(cache, await R.settings.all());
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

export const records = {
  all: (store = 'dressing') => (R ? R.records.all(store) : localDB.all(store)),
  put: (rec, store = 'dressing') => (R ? R.records.put(rec, store) : localDB.put(store, rec)),
  del: (id, store = 'dressing') => (R ? R.records.del(id, store) : localDB.del(store, id)),
};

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

export function openaiFetch(path, opts) {
  if (R) return R.openaiFetch(path, opts);
  return fetch('https://api.openai.com/v1/' + path, opts);
}
