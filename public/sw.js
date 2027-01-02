// Apertura immediata, anche senza rete: conserva la pagina, i suoi file e i dettagli delle gare già visti.
// Il calendario è già salvato dall'app nel dispositivo (src/feed-cache.ts).
// Il nome cambia se cambia il modo di salvare: il service worker precedente non deve toccare questa copia.
const SHELL = 'volley-shell-v2';
const DETAILS = 'volley-details-v1';
const scope = self.registration.scope;

function shellFiles(html) {
  const files = [...html.matchAll(/(?:src|href)="([^"]+)"/g)].map(match => new URL(match[1], scope))
    .filter(url => url.href.startsWith(scope) && /\.(?:js|css|png|webmanifest)$/.test(url.pathname));
  return [...new Set(files.map(url => url.href))];
}

/** Un salvataggio alla volta, anche tra il service worker vecchio e quello che si sta installando. */
function oneAtATime(task) {
  return self.navigator?.locks ? self.navigator.locks.request('volley-shell', task) : task();
}

/** Conserva la pagina e i suoi file. Restituisce la pagina se ne ha sostituita una diversa. */
async function saveShell(response) {
  const html = await response.clone().text();
  const files = shellFiles(html);
  // Per esempio la pagina di accesso di una rete Wi-Fi.
  if (!/<script[^>]+src="[^"]*\/assets\/[^"]+\.js"/.test(html)) throw new Error('La pagina ricevuta non è l\'app');
  const cache = await caches.open(SHELL);
  const previous = await (await cache.match(scope))?.text();
  const keep = new Set([scope, ...files, ...shellFiles(previous ?? '')]);
  const missing = [];
  for (const file of files) if (!await cache.match(file)) missing.push(file);
  await cache.addAll(missing);
  if (previous === html) return undefined;
  await cache.put(scope, response);
  // La versione appena sostituita resta: una pagina che si sta aprendo può ancora chiederne i file.
  for (const request of await cache.keys()) {
    if (!keep.has(request.url)) await cache.delete(request);
  }
  return previous && html;
}

/** Scarica la pagina e la conserva per la prossima apertura. */
function refreshShell() {
  return oneAtATime(async () => {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(scope, { cache: 'no-cache', signal: controller.signal });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return await saveShell(response);
    } finally {
      clearTimeout(timeout);
    }
  });
}

async function refreshAndNotify() {
  const html = await refreshShell();
  if (!html) return;
  // La pagina appena aperta può passare subito alla versione nuova (src/app-version.ts).
  for (const client of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) {
    client.postMessage({ type: 'nuova-versione', html });
  }
}

// La copia salvata si mostra subito, senza aspettare la rete; la versione nuova si cerca intanto.
async function openPage(event) {
  const cached = await caches.match(scope, { cacheName: SHELL });
  if (cached) {
    event.waitUntil(refreshAndNotify().catch(error => console.info('Versione nuova non controllata:', error)));
    return cached;
  }
  const response = await fetch(scope, { cache: 'no-cache' });
  const copy = response.clone();
  if (response.ok) event.waitUntil(oneAtATime(() => saveShell(copy)).catch(error => console.warn('Copia offline non aggiornata:', error)));
  return response;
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
  event.waitUntil(refreshAndNotify());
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

// Prima di ricaricarsi, la pagina chiede che la versione nuova sia già salvata.
self.addEventListener('message', event => {
  if (event.data?.type !== 'aggiorna') return;
  event.waitUntil(refreshShell().then(() => 'fatto', error => {
    console.warn('Versione nuova non salvata:', error);
    return 'errore';
  }).then(answer => event.ports[0]?.postMessage(answer)));
});

self.addEventListener('push', event => {
  // Formato nuovo di iPhone e iPad: l'avviso lo mostra il telefono, che al tocco apre da solo l'indirizzo.
  if (event.notification) return;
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
    data: { url: message.url || '', title: message.title || '' },
    navigate: message.notification?.navigate,
  }));
});

// Su iPhone e iPad meno recenti il tocco porta in primo piano solo l'app, e i messaggi alla pagina possono perdersi:
// la richiesta si salva e l'app la legge appena torna visibile (src/NoticeLink.tsx).
self.addEventListener('notificationclick', event => {
  event.notification.close();
  const { url: address = '', title = '' } = event.notification.data ?? {};
  const url = new URL(address, scope);
  const inside = url.href.startsWith(scope);
  if (url.protocol !== 'https:' && !inside) return;
  const apple = /iPhone|iPad|iPod|Macintosh/.test(self.navigator.userAgent) && !/Chrome|Firefox/.test(self.navigator.userAgent);
  if (!inside && !apple) {
    event.waitUntil(self.clients.openWindow(url.href));
    return;
  }
  event.waitUntil((async () => {
    const save = !address ? undefined : caches.open('avviso-link')
      .then(cache => cache.put(new URL('link', scope).href, Response.json({ url: url.href, title, created: Date.now() })));
    const windows = await self.clients.matchAll({ type: 'window' });
    const open = windows.find(client => client.url.startsWith(scope));
    await save;
    if (!open) return self.clients.openWindow(inside ? url.href : scope);
    open.postMessage({ type: 'apri-link' });
    return open.focus();
  })());
});
