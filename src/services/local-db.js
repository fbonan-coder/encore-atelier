/* Local mode: everything lives in this browser's IndexedDB (database "encore-atelier").
   Stores: dressing, aiPieces, projects (per-user records), designs (the catalogue), settings (shop, referential), drafts (automatic save, see montage/draft.js). */
const STORES = ['dressing', 'aiPieces', 'projects', 'designs', 'settings', 'drafts'];
let _db = null,
  _p = null;

function open() {
  if (_db) return Promise.resolve(_db);
  if (_p) return _p;
  _p = new Promise((res, rej) => {
    let r;
    try {
      r = indexedDB.open('encore-atelier', 5);
    } catch (e) {
      rej(e);
      return;
    }
    r.onupgradeneeded = () => {
      const db = r.result;
      for (const n of STORES)
        if (!db.objectStoreNames.contains(n)) db.createObjectStore(n, { keyPath: n === 'settings' ? 'key' : 'id' });
    };
    r.onsuccess = () => {
      _db = r.result;
      res(_db);
    };
    r.onerror = () => rej(r.error);
  });
  return _p;
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction(store, mode);
    const out = fn(t.objectStore(store));
    t.oncomplete = () => res(out && out.result !== undefined ? out.result : undefined);
    t.onerror = () => rej(t.error);
  });
}

export const localDB = {
  all: store => tx(store, 'readonly', st => st.getAll()),
  get: (store, id) => tx(store, 'readonly', st => st.get(id)),
  put: (store, rec) => tx(store, 'readwrite', st => st.put(rec)),
  del: (store, id) => tx(store, 'readwrite', st => st.delete(id)),
};
