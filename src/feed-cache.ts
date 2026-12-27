interface CachedFeed {
  revision: string;
  data: unknown;
  savedAt: number;
}

const databaseName = 'volley-in-tv-feed';
const storeName = 'calendar';
const feedKey = 'current';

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

export async function readCachedFeed(): Promise<CachedFeed | undefined> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readonly');
    const request = transaction.objectStore(storeName).get(feedKey);
    request.onsuccess = () => resolve(request.result as CachedFeed | undefined);
    request.onerror = () => reject(request.error ?? new Error('Cache calendario non leggibile'));
    transaction.oncomplete = () => database.close();
  });
}

export async function writeCachedFeed(revision: string, data: unknown): Promise<void> {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, 'readwrite');
    transaction.objectStore(storeName).put({
      revision,
      data,
      savedAt: Date.now(),
    } satisfies CachedFeed, feedKey);
    transaction.oncomplete = () => {
      database.close();
      resolve();
    };
    transaction.onerror = () => reject(transaction.error ?? new Error('Cache calendario non scrivibile'));
  });
}
