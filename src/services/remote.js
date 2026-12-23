/* Supabase implementation of the data API (see backend.js for the contract).
   Tables and buckets are created by supabase/migrations/001_init.sql. */
import { createClient } from '@supabase/supabase-js';
import { SUPABASE_ANON_KEY, SUPABASE_URL } from './env.js';
import { blobToDataURL, dataURLtoBlob, extOf, sha256 } from './blobs.js';

/* read before the client consumes the address */
export const recovering = /[#&?]type=recovery/.test(location.hash + location.search);
export const sb = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: { persistSession: true, autoRefreshToken: true },
});

export const session = { user: null, role: 'client', email: '' };
const fail = (error, what) => {
  if (error) throw new Error(`${what} : ${error.message || error}`);
};

/* ---------- auth ---------- */
export async function currentUser() {
  const { data } = await sb.auth.getSession();
  return data.session?.user || null;
}
export async function loadProfile(user) {
  session.user = user;
  session.email = user.email || '';
  const { data } = await sb.from('profiles').select('role').eq('id', user.id).maybeSingle();
  session.role = data?.role === 'staff' ? 'staff' : 'client';
  return session;
}
export async function signIn(email, password) {
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  fail(error, 'Connexion refusée');
  return data.user;
}
export async function signUp(email, password) {
  const { data, error } = await sb.auth.signUp({ email, password });
  fail(error, 'Création du compte impossible');
  return { user: data.session ? data.user : null, needsConfirm: !data.session };
}
/* « Mot de passe oublié »: an e-mail with a link that opens the app again, signed in, to choose a new password.
   The address of the site must be in Supabase → Authentication → URL Configuration. */
export async function forgotPassword(email) {
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  fail(error, 'Envoi impossible');
}
export async function newPassword(password) {
  const { error } = await sb.auth.updateUser({ password });
  fail(error, 'Mot de passe non enregistré');
}
export async function signOut() {
  await sb.auth.signOut();
}

/* ---------- binary files (content-addressed: <folder>/<sha256>.<ext>) ---------- */
const uploaded = new Set();
async function upload(bucket, folder, blob) {
  const path = `${folder}/${await sha256(blob)}.${extOf(blob.type)}`;
  const k = bucket + ':' + path;
  if (uploaded.has(k)) return path;
  const { error } = await sb.storage.from(bucket).upload(path, blob, {
    contentType: blob.type || 'application/octet-stream',
    upsert: false,
    cacheControl: '31536000',
  });
  /* the name is the hash of the content: a file already there is the same file */
  if (error && !/exist|duplicate/i.test(error.message || '')) fail(error, 'Envoi du fichier impossible');
  uploaded.add(k);
  return path;
}
const downloads = new Map();
function download(bucket, path) {
  const k = bucket + ':' + path;
  if (!downloads.has(k))
    downloads.set(
      k,
      (async () => {
        const { data, error } = await sb.storage.from(bucket).download(path);
        fail(error, 'Lecture du fichier impossible');
        uploaded.add(k);
        return data;
      })(),
    );
  return downloads.get(k);
}

/* Blobs and large data: URLs inside a record go to the private bucket; the JSON keeps a reference. */
const BIG = 20000;
async function pack(v, folder) {
  if (v instanceof Blob) return { $file: await upload('private', folder, v), type: v.type };
  if (typeof v === 'string' && v.length > BIG && v.startsWith('data:'))
    return { $file: await upload('private', folder, dataURLtoBlob(v)), $data: true };
  if (Array.isArray(v)) {
    const out = [];
    for (const x of v) out.push(await pack(x, folder));
    return out;
  }
  if (v && typeof v === 'object' && (v.constructor === Object || !v.constructor)) {
    const o = {};
    for (const k of Object.keys(v))
      if (v[k] !== undefined && typeof v[k] !== 'function') o[k] = await pack(v[k], folder);
    return o;
  }
  return v;
}
async function unpack(v) {
  if (Array.isArray(v)) return Promise.all(v.map(unpack));
  if (v && typeof v === 'object') {
    if (typeof v.$file === 'string') {
      const b = await download('private', v.$file);
      if (v.$data) return blobToDataURL(b);
      return v.type && b.type !== v.type ? new Blob([b], { type: v.type }) : b;
    }
    const o = {};
    await Promise.all(Object.keys(v).map(async k => (o[k] = await unpack(v[k]))));
    return o;
  }
  return v;
}
function filesIn(v, out = []) {
  if (Array.isArray(v)) v.forEach(x => filesIn(x, out));
  else if (v && typeof v === 'object') {
    if (typeof v.$file === 'string') out.push(v.$file);
    else Object.values(v).forEach(x => filesIn(x, out));
  }
  return out;
}

/* ---------- per-user records: dressing, aiPieces, projects ---------- */
const owners = new Map(); // store:id → owner (staff may update a client's project)
export const records = {
  async all(store) {
    let q = sb.from('records').select('id, owner, data').eq('store', store);
    // staff read every project (the atelier's queue); everything else stays personal
    if (!(store === 'projects' && session.role === 'staff')) q = q.eq('owner', session.user.id);
    const { data, error } = await q.order('created_at');
    fail(error, 'Lecture impossible');
    const out = [];
    for (const r of data) {
      owners.set(store + ':' + r.id, r.owner);
      try {
        out.push({ ...(await unpack(r.data)), id: r.id });
      } catch (e) {
        console.warn('record', store, r.id, e);
      }
    }
    return out;
  },
  async countNew() {
    const { data, error } = await sb
      .from('records')
      .select('id')
      .eq('store', 'projects')
      .eq('data->>status', 'a_attribuer');
    fail(error, 'Lecture impossible');
    return data.length;
  },
  async put(rec, store) {
    const owner = owners.get(store + ':' + rec.id) || session.user.id;
    const data = await pack(rec, owner + '/' + store);
    const row = { store, id: String(rec.id), data, updated_at: new Date().toISOString() };
    const { error } = await sb.from('records').upsert(row, { onConflict: 'store,id' });
    fail(error, 'Enregistrement impossible');
    owners.set(store + ':' + rec.id, owner);
  },
  async del(id, store) {
    const { data } = await sb.from('records').select('data').eq('store', store).eq('id', String(id)).maybeSingle();
    const { error } = await sb.from('records').delete().eq('store', store).eq('id', String(id));
    fail(error, 'Suppression impossible');
    owners.delete(store + ':' + id);
    const files = data ? filesIn(data.data) : [];
    // files are content-addressed and may be shared by another record of the same user: only remove unused ones
    if (files.length) {
      const { data: rest } = await sb.from('records').select('data').eq('store', store);
      const used = new Set(filesIn((rest || []).map(r => r.data)));
      const gone = files.filter(f => !used.has(f));
      if (gone.length) await sb.storage.from('private').remove(gone);
    }
  },
};

/* Clients and guests read the catalogue and the settings through functions that leave out the costs, the margin
   and the artisans (migration 20261223150000_securite.sql). On a base without it: the tables, as before. */
const noFunction = e => e && (e.code === 'PGRST202' || e.code === '42883' || /could not find the function|not mocked/i.test(e.message || ''));
async function publicRead(fn, table) {
  if (session.role !== 'staff') {
    const { data, error } = await sb.rpc(fn);
    if (!noFunction(error)) return { data, error };
  }
  return table();
}

/* ---------- catalogue (table designs, images in the public bucket "catalog") ---------- */
/* one more try after a network failure */
async function fetchImage(url, again = true) {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return await res.blob();
  } catch (e) {
    if (!again) throw e;
    await new Promise(r => setTimeout(r, 600));
    return fetchImage(url, false);
  }
}
const publicURL = path => sb.storage.from('catalog').getPublicUrl(path).data.publicUrl;
export const catalog = {
  /* readable without an account? (raises if not: security migration not applied) */
  async probe() {
    const { error } = await sb.rpc('public_settings');
    fail(error, 'Catalogue réservé aux comptes');
  },
  async list() {
    const { data, error } = await publicRead('public_catalog', () =>
      sb.from('designs').select('*').order('created_at'),
    );
    fail(error, 'Lecture du catalogue impossible');
    // images are fetched as blobs so that the canvas is never tainted
    return Promise.all(
      data.map(async r => {
        let image = null;
        try {
          if (r.image_path) image = await fetchImage(publicURL(r.image_path));
        } catch (e) {
          console.warn('image', r.name, e);
        }
        return { ...r, image };
      }),
    );
  },
  async save(row, image) {
    const rec = { ...row };
    delete rec.image;
    if (image) rec.image_path = await upload('catalog', rec.kind, image);
    rec.updated_at = new Date().toISOString();
    const q = rec.id ? sb.from('designs').update(rec).eq('id', rec.id) : sb.from('designs').insert(rec);
    const { data, error } = await q.select().single();
    fail(error, 'Enregistrement du catalogue impossible');
    return data;
  },
  async remove(id) {
    const { error } = await sb.from('designs').delete().eq('id', id);
    fail(error, 'Suppression impossible');
  },
};

/* ---------- settings (shop, referential) ---------- */
export const settings = {
  async all() {
    const { data, error } = await publicRead('public_settings', () => sb.from('settings').select('key, value'));
    fail(error, 'Lecture des réglages impossible');
    if (!Array.isArray(data)) return data || {};
    return Object.fromEntries(data.map(r => [r.key, r.value]));
  },
  async set(key, value) {
    const { error } = await sb.from('settings').upsert({ key, value, updated_at: new Date().toISOString() });
    fail(error, 'Enregistrement des réglages impossible');
  },
};

/* ---------- OpenAI through the Edge Function "openai" (the key stays on the server) ---------- */
export async function openaiFetch(path, opts = {}) {
  const { data } = await sb.auth.getSession();
  const headers = {
    apikey: SUPABASE_ANON_KEY,
    Authorization: 'Bearer ' + (data.session?.access_token || SUPABASE_ANON_KEY),
  };
  const ct = opts.headers?.['Content-Type'] || opts.headers?.['content-type'];
  if (ct) headers['Content-Type'] = ct; // FormData sets its own multipart boundary
  return fetch(`${SUPABASE_URL}/functions/v1/openai/${path}`, {
    method: opts.method || 'POST',
    headers,
    body: opts.body,
  });
}
