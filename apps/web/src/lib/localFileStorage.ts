/**
 * IndexedDB Persistence for Local Video Files
 * Allows local movies/videos to persist across browser refreshes/reloads
 * with zero server uploads and automatic timestamp restoration.
 */

const DB_NAME = 'VibeTogetherDB';
const DB_VERSION = 1;
const STORE_NAME = 'localFiles';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      return reject(new Error('IndexedDB not supported in this environment'));
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);

    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'roomId' });
      }
    };

    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveLocalFileToStorage(roomId: string, file: File, lastPosSec: number = 0): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put({
        roomId,
        file,
        name: file.name,
        size: file.size,
        type: file.type,
        lastPositionSec: lastPosSec,
        savedAt: Date.now(),
      });
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });

    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(`vt_local_meta_${roomId}`, JSON.stringify({
        name: file.name,
        size: file.size,
        lastPositionSec: lastPosSec,
        savedAt: Date.now(),
      }));
    }
  } catch (err) {
    console.warn('Failed to cache local file in IndexedDB:', err);
  }
}

export async function getLocalFileFromStorage(roomId: string): Promise<{ file: File; lastPositionSec: number } | null> {
  try {
    const db = await openDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(roomId);

      req.onsuccess = () => {
        const item = req.result;
        if (item && item.file) {
          // If metadata stored in localStorage has newer position, prefer it
          let pos = item.lastPositionSec || 0;
          try {
            const metaStr = localStorage.getItem(`vt_local_meta_${roomId}`);
            if (metaStr) {
              const meta = JSON.parse(metaStr);
              if (typeof meta.lastPositionSec === 'number' && meta.lastPositionSec > 0) {
                pos = meta.lastPositionSec;
              }
            }
          } catch {}
          resolve({ file: item.file, lastPositionSec: pos });
        } else {
          resolve(null);
        }
      };

      req.onerror = () => resolve(null);
    });
  } catch {
    return null;
  }
}

export function updateLocalFilePosition(roomId: string, posSec: number): void {
  if (typeof localStorage === 'undefined' || !posSec || posSec <= 0) return;
  try {
    const metaStr = localStorage.getItem(`vt_local_meta_${roomId}`);
    const meta = metaStr ? JSON.parse(metaStr) : {};
    meta.lastPositionSec = posSec;
    meta.updatedAt = Date.now();
    localStorage.setItem(`vt_local_meta_${roomId}`, JSON.stringify(meta));
  } catch {}
}

export async function clearLocalFileFromStorage(roomId: string): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.delete(roomId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`vt_local_meta_${roomId}`);
    }
  } catch {}
}
