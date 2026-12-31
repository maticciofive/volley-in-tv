// Apertura senza rete: conserva la pagina, i suoi file e i dettagli delle gare già visti.
// Il calendario è già salvato dall'app nel dispositivo (src/feed-cache.ts).
const SHELL = 'volley-shell-v1';
const DETAILS = 'volley-details-v1';
const scope = self.registration.scope;
const NETWORK_TIMEOUT = 5000;

function shellFiles(html) {
  const files = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => new URL(match[1], scope))
    .filter(url => url.href.startsWith(scope) && /\.(?:js|css|png|webmanifest)$/.test(url.pathname));
  return [...new Set(files.map(url => url.href))];
}

async function saveShell(response) {
  const html = await response.clone().text();
  const files = shellFiles(html);
  if (!files.length) return;
  const cache = await caches.open(SHELL);
  const missing = [];
  for (const file of files) if (!await cache.match(file)) missing.push(file);
  await cache.addAll(missing);
  await cache.put(scope, response);
  // La versione precedente si elimina solo quando la nuova è completa.
  for (const request of await cache.keys()) {
    if (request.url !== scope && !files.includes(request.url)) await cache.delete(request);
  }
}

async function openPage(event) {
  const cached = await caches.match(scope, { cacheName: SHELL });
  const controller = new AbortController();
  const timeout = cached && setTimeout(() => controller.abort(), NETWORK_TIMEOUT);
  try {
    const response = await fetch(scope, { cache: 'no-cache', signal: controller.signal });
    if (!response.ok) return cached ?? response;
    event.waitUntil(saveShell(response.clone()).catch(error => console.warn('Copia offline non aggiornata:', error)));
    return response;
  } catch (error) {
    if (cached) return cached;
    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

async function openShellFile(request) {
  return await caches.match(request, { cacheName: SHELL, ignoreVary: true }) ?? fetch(request);
}

async function openDetails(request) {
  const cache = await caches.open(DETAILS);
  const saved = await cache.match(request, { ignoreVary: true });
  if (saved) return saved;
  try {
    const response = await fetch(request);
    if (response.ok) {
      for (const old of await cache.keys(request, { ignoreSearch: true, ignoreVary: true })) await cache.delete(old);
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    const older = await cache.match(request, { ignoreSearch: true, ignoreVary: true });
    if (older) return older;
    throw error;
  }
}

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(fetch(scope, { cache: 'no-cache' }).then(response => {
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return saveShell(response);
  }));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith('volley-') && name !== SHELL && name !== DETAILS) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET' || !request.url.startsWith(scope)) return;
  const path = request.url.slice(scope.length);
  if (request.mode === 'navigate') event.respondWith(openPage(event));
  else if (path.startsWith('details/')) event.respondWith(openDetails(request));
  else if (/^(?:assets|icons)\//.test(path)) event.respondWith(openShellFile(request));
});
