const DB_NAME = 'subtexlab_bundles';
const STORE_NAME = 'ciphertexts';
const memFallback = new Map();

function openBundleDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB unavailable'));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error || new Error('IndexedDB open failed'));
  });
}

export async function putBundle(key, uint8) {
  if (!key || !uint8) return;
  const normKey = String(key).replace(/^0x/i, '').toLowerCase();
  const copy = new Uint8Array(uint8);
  memFallback.set(normKey, copy);

  try {
    const db = await openBundleDb();
    await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(copy, normKey);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    });
  } catch {
    // In-memory fallback already saved
  }
}

export async function getBundle(key) {
  if (!key) return null;
  const normKey = String(key).replace(/^0x/i, '').toLowerCase();
  if (memFallback.has(normKey)) {
    return memFallback.get(normKey);
  }
  try {
    const db = await openBundleDb();
    const res = await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(normKey);
      req.onsuccess = () => {
        db.close();
        resolve(req.result || null);
      };
      req.onerror = () => {
        db.close();
        reject(req.error);
      };
    });
    if (res instanceof Uint8Array) {
      memFallback.set(normKey, res);
      return res;
    }
    if (res instanceof ArrayBuffer) {
      const arr = new Uint8Array(res);
      memFallback.set(normKey, arr);
      return arr;
    }
    return null;
  } catch {
    return null;
  }
}
