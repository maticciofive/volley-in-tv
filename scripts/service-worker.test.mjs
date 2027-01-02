import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import vm from 'node:vm';

const scope = 'https://esempio.it/app/';
const code = await readFile(new URL('../public/sw.js', import.meta.url), 'utf8');
const page = version => `<script type="module" src="/app/assets/index-${version}.js"></script>`;

/** Il service worker vero, con rete e archivio simulati. */
function start() {
  const stores = new Map();
  const listeners = {};
  const messages = [];
  let queue = Promise.resolve();
  const site = { version: 'A', online: true, requests: [] };
  const fetch = async input => {
    const url = typeof input === 'string' ? input : input.url;
    site.requests.push(url);
    if (site.wait) await site.wait;
    if (!site.online) throw new TypeError('senza rete');
    return new Response(url === scope ? site.html ?? page(site.version) : url);
  };
  const open = async name => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name);
    const key = request => typeof request === 'string' ? request : request.url;
    return {
      match: async request => store.get(key(request))?.clone(),
      put: async (request, response) => void store.set(key(request), response),
      addAll: async urls => { for (const url of urls) store.set(url, await fetch(url)); },
      keys: async () => [...store.keys()].map(url => ({ url })),
      delete: async request => store.delete(key(request)),
    };
  };
  const caches = { open, keys: async () => [...stores.keys()], match: async (request, { cacheName }) => (await open(cacheName)).match(request) };
  const self = {
    registration: { scope }, skipWaiting() {}, addEventListener: (type, listener) => { listeners[type] = listener; },
    navigator: { locks: { request: (_name, task) => { const run = queue.then(task); queue = run.catch(() => {}); return run; } } },
    clients: { claim: async () => {}, matchAll: async () => [{ postMessage: message => messages.push(message.type) }] },
  };
  vm.runInNewContext(code, { self, caches, fetch, URL, Response, AbortController, setTimeout, clearTimeout, console: { info() {}, warn() {} } });
  const dispatch = (type, event = {}) => {
    const work = [];
    let response;
    listeners[type]({ ...event, waitUntil: promise => work.push(promise), respondWith: promise => { response = promise; } });
    return { response, done: async () => { await response; await Promise.all(work); } };
  };
  const openApp = () => dispatch('fetch', { request: { method: 'GET', mode: 'navigate', url: scope } });
  return { site, messages, dispatch, openApp, files: async () => (await (await open('volley-shell-v2')).keys()).map(item => item.url.slice(scope.length)) };
}

test('opens the saved page without waiting for the network', async () => {
  const { site, messages, dispatch, openApp } = start();
  await dispatch('install').done();
  let answer;
  site.wait = new Promise(resolve => { answer = resolve; });
  const opening = openApp();
  assert.equal(await (await opening.response).text(), page('A'));
  answer();
  await opening.done();
  assert.deepEqual(messages, []);
  site.online = false;
  const offline = openApp();
  assert.equal(await (await offline.response).text(), page('A'));
  await offline.done();
});

test('saves a new version while the previous one opens, and keeps the files still in use', async () => {
  const { site, messages, dispatch, openApp, files } = start();
  await dispatch('install').done();
  site.version = 'B';
  const opening = openApp();
  assert.equal(await (await opening.response).text(), page('A'));
  await opening.done();
  assert.deepEqual(messages, ['nuova-versione']);
  assert.deepEqual((await files()).sort(), ['', 'assets/index-A.js', 'assets/index-B.js']);
  assert.equal(await (await openApp().response).text(), page('B'));
  site.version = 'C';
  await openApp().done();
  assert.deepEqual((await files()).sort(), ['', 'assets/index-B.js', 'assets/index-C.js']);
});

test('has the new version ready before the page reloads, and says when it is not', async () => {
  const { site, dispatch, openApp } = start();
  await dispatch('install').done();
  const ask = async () => {
    const answers = [];
    await dispatch('message', { data: { type: 'aggiorna' }, ports: [{ postMessage: answer => answers.push(answer) }] }).done();
    return answers;
  };
  site.version = 'B';
  assert.deepEqual(await ask(), ['fatto']);
  assert.equal(await (await openApp().response).text(), page('B'));
  site.online = false;
  assert.deepEqual(await ask(), ['errore']);
});

test('saving the same version again keeps the files of the one still open', async () => {
  const { site, messages, dispatch, openApp, files } = start();
  await dispatch('install').done();
  site.version = 'B';
  await openApp().done();
  await dispatch('install').done();
  assert.deepEqual(messages, ['nuova-versione']);
  assert.deepEqual((await files()).sort(), ['', 'assets/index-A.js', 'assets/index-B.js']);
  // Anche un nuovo service worker avvisa la pagina aperta con la versione precedente.
  site.version = 'C';
  await dispatch('install').done();
  assert.deepEqual(messages, ['nuova-versione', 'nuova-versione']);
});

test('overlapping saves never leave a page without its files', async () => {
  const { site, dispatch, openApp, files } = start();
  await dispatch('install').done();
  site.version = 'B';
  const first = openApp();
  const second = dispatch('install');
  site.version = 'C';
  const third = openApp();
  await Promise.all([first.done(), second.done(), third.done()]);
  const saved = /index-\w+\.js/.exec(await (await openApp().response).text())[0];
  assert.equal(saved, 'index-C.js');
  assert.ok((await files()).includes(`assets/${saved}`));
});

test('ignores a page that is not the app', async () => {
  const { site, messages, dispatch, openApp } = start();
  await dispatch('install').done();
  site.html = '<link rel="icon" href="/app/icons/a.png"><html>Accedi alla rete Wi-Fi</html>';
  await openApp().done();
  assert.deepEqual(messages, []);
  assert.equal(await (await openApp().response).text(), page('A'));
});
