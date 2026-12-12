// Camada de dados (IndexedDB). Toda a persistência passa por aqui:
// para trocar por uma nuvem no futuro, basta reimplementar estas funções.
const NAME = 'relif-projetos';
const VERSION = 1;
export const STORES = ['areas', 'projects', 'tasks', 'notes', 'inbox', 'meta'];

let dbp;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((resolve, reject) => {
    const req = indexedDB.open(NAME, VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      for (const s of STORES) {
        if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: s === 'meta' ? 'key' : 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbp;
}

function run(store, mode, fn) {
  return open().then(db => new Promise((resolve, reject) => {
    const tx = db.transaction(store, mode);
    const out = fn(tx.objectStore(store));
    tx.oncomplete = () => resolve(out && 'result' in out ? out.result : undefined);
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  }));
}

export const all = store => run(store, 'readonly', s => s.getAll());
export const put = (store, obj) => run(store, 'readwrite', s => { s.put(obj); });
export const del = (store, id) => run(store, 'readwrite', s => { s.delete(id); });
export const clear = store => run(store, 'readwrite', s => { s.clear(); });

export async function replaceAll(data) {
  const db = await open();
  await new Promise((resolve, reject) => {
    const tx = db.transaction(STORES, 'readwrite');
    for (const s of STORES) {
      const os = tx.objectStore(s);
      os.clear();
      for (const row of data[s] || []) os.put(row);
    }
    tx.oncomplete = resolve;
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}
