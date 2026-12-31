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
  // Le altre pagine, come l'informativa, si aprono normalmente.
  if (request.mode === 'navigate') {
    if (!/^[^?#]*\.\w+(?:[?#]|$)/.test(path) || path.startsWith('index.html')) event.respondWith(openPage(event));
  }
  else if (/^(?:seasons\/\d{4}\/)?details\//.test(path)) event.respondWith(openDetails(request));
  else if (/^(?:assets|icons)\//.test(path)) event.respondWith(openShellFile(request));
});

self.addEventListener('push', event => {
  let message = {};
  try {
    message = event.data?.json() ?? {};
  } catch (error) {
    console.warn('Avviso non leggibile:', error);
  }
  // Il browser richiede che ogni avviso ricevuto sia mostrato.
  event.waitUntil(self.registration.showNotification(message.title || 'Volley 25', {
    body: message.body || 'Ci sono novità sulle tue gare.',
    icon: new URL('icons/set25-192.png', scope).href,
    badge: new URL('icons/set25-badge-96.png', scope).href,
    tag: message.tag,
    lang: 'it',
    data: { url: message.url || '', title: message.title || '', access: message.tag === 'accesso' },
  }));
});

// iPhone e iPad, al tocco, portano in primo piano solo l'app: il link si completa da lì (src/NoticeLink.tsx).
// Il codice di accesso si mostra sempre nell'app, per poterlo copiare.
async function openExternal(url, { title, access }) {
  const apple = /iPhone|iPad|iPod|Macintosh/.test(self.navigator.userAgent) && !/Chrome|Firefox/.test(self.navigator.userAgent);
  if (!access && !apple) return self.clients.openWindow(url);
  const save = caches.open('avviso-link')
    .then(cache => cache.put(new URL('link', scope).href, Response.json({ url, title, created: Date.now() })));
  const windows = await self.clients.matchAll({ type: 'window' });
  const open = windows.find(client => client.url.startsWith(scope));
  await save;
  if (!open) return self.clients.openWindow(scope);
  open.postMessage({ type: 'apri-link' });
  return open.focus();
}

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || '', scope);
  if (url.protocol !== 'https:' && !url.href.startsWith(scope)) return;
  if (!url.href.startsWith(scope)) {
    event.waitUntil(openExternal(url.href, event.notification.data));
    return;
  }
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window' });
    const open = windows.find(client => client.url.startsWith(scope));
    if (!open) return self.clients.openWindow(url.href);
    const matchId = url.searchParams.get('gara');
    if (matchId) open.postMessage({ type: 'apri-gara', id: matchId });
    return open.focus();
  })());
});
