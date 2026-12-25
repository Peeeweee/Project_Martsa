import type { StateStorage } from 'zustand/middleware';

const DB_NAME = 'martsa-studio-state-db';
const STORE_NAME = 'kv';

function openStateDB(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !window.indexedDB) return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

/**
 * High-capacity IndexedDB storage adapter for Zustand persist.
 * - Eliminates the 5 MB localStorage QuotaExceededError when storing multiple 34-Set × 132-Player drills!
 * - Automatically migrates any existing saved drills from localStorage on first load.
 * - Gracefully falls back to localStorage if IndexedDB is unavailable.
 */
export const martsaIdbStorage: StateStorage = {
  getItem: async (name: string): Promise<string | null> => {
    const db = await openStateDB();
    if (!db) {
      try {
        return typeof window !== 'undefined' ? window.localStorage.getItem(name) : null;
      } catch {
        return null;
      }
    }

    try {
      const fromIdb = await new Promise<string | null>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(name);
        req.onsuccess = () => resolve((req.result as string | undefined) ?? null);
        req.onerror = () => resolve(null);
      });
      if (fromIdb !== null) return fromIdb;

      // One-time seamless migration from legacy localStorage
      const legacy = typeof window !== 'undefined' ? window.localStorage.getItem(name) : null;
      if (legacy !== null) {
        await new Promise<void>((resolve) => {
          const tx = db.transaction(STORE_NAME, 'readwrite');
          tx.objectStore(STORE_NAME).put(legacy, name);
          tx.oncomplete = () => resolve();
          tx.onerror = () => resolve();
        });
        return legacy;
      }
      return null;
    } catch {
      try {
        return typeof window !== 'undefined' ? window.localStorage.getItem(name) : null;
      } catch {
        return null;
      }
    } finally {
      db.close();
    }
  },

  setItem: async (name: string, value: string): Promise<void> => {
    const db = await openStateDB();
    if (!db) {
      try {
        if (typeof window !== 'undefined') window.localStorage.setItem(name, value);
      } catch {
        // ignore quota errors in fallback mode
      }
      return;
    }

    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(value, name);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  },

  removeItem: async (name: string): Promise<void> => {
    const db = await openStateDB();
    try {
      if (typeof window !== 'undefined') window.localStorage.removeItem(name);
    } catch {
      // ignore
    }
    if (!db) return;
    try {
      await new Promise<void>((resolve) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).delete(name);
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      });
    } finally {
      db.close();
    }
  },
};
