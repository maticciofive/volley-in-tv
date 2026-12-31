interface CachedFeed {
  revision: string;
  data: unknown;
  savedAt: number;
}

const databaseName = 'volley-in-tv-feed';
const storeName = 'calendar';
export const CURRENT_FEED = 'current';

const CACHE_TIMEOUT = 4000;

/** Quando il telefono sospende l'app, l'archivio può non rispondere più: si rinuncia alla copia locale. */
export function withCacheTimeout<T>(operation: Promise<T>, milliseconds = CACHE_TIMEOUT): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Archivio del dispositivo non disponibile')), milliseconds);
    operation.then(resolve, reject).finally(() => clearTimeout(timeout));
  });
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!('indexedDB' in globalThis)) {
      reject(new Error('IndexedDB non disponibile'));
      return;
    }
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains(storeName)) {
        request.result.createObjectStore(storeName);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Cache calendario non apribile'));
  });
}

export function readCachedFeed(key = CURRENT_FEED): Promise<CachedFeed | undefined> {
  return withCacheTimeout(readFeed(key));
}

async function readFeed(key: string): Promise<CachedFeed | undefined> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readonly');
    const request = transaction.objectStore(storeName).get(key);
    request.onsuccess = () => resolve(request.result as CachedFeed | undefined);
    request.onerror = () => reject(request.error ?? new Error('Cache calendario non leggibile'));
    transaction.oncomplete = () => database.close();
  });
}

export function writeCachedFeed(revision: string, data: unknown, key = CURRENT_FEED): Promise<void> {
  return withCacheTimeout(writeFeed(revision, data, key));
}

async function writeFeed(revision: string, data: unknown, key: string): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite');
    transaction.objectStore(storeName).put({
      revision,
      data,
      savedAt: Date.now(),
    } satisfies CachedFeed, key);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => reject(transaction.error ?? new Error('Cache calendario non scrivibile'));
  });
}
