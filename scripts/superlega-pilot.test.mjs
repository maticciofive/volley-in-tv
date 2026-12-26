import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import worker from '../workers/superlega-pilot/worker.js';

const originalFetch = globalThis.fetch;
const originalCaches = globalThis.caches;
const originalRewriter = globalThis.HTMLRewriter;

afterEach(() => {
  globalThis.fetch = originalFetch;
  globalThis.caches = originalCaches;
  globalThis.HTMLRewriter = originalRewriter;
});

test('checks the public source and reuses the cached diagnostic', async () => {
  let requests = 0;
  let stored;
  globalThis.caches = { default: {
    match: async () => stored?.clone(),
    put: async (_key, response) => { stored = response; },
  } };
  globalThis.HTMLRewriter = class {
    handlers = [];
    on(selector, handler) { this.handlers.push([selector, handler]); return this; }
    transform(response) {
      for (const [, handler] of this.handlers) handler.element();
      return response;
    }
  };
  globalThis.fetch = async () => { requests++; return new Response('public source'); };
  const request = new Request('https://example.test/status?ignored=1');
  const first = await worker.fetch(request);
  const second = await worker.fetch(request);
  assert.equal(first.status, 200);
  const firstResult = await first.json();
  assert.equal(firstResult.available, true);
  assert.equal(firstResult.details.finishedMatches, 1);
  assert.equal((await second.json()).sourceStatus, 200);
  assert.equal(requests, 1);
});

test('does not mistake an unrelated HTTP 200 page for the livescore', async () => {
  globalThis.caches = { default: { match: async () => undefined, put: async () => {} } };
  globalThis.HTMLRewriter = class {
    on() { return this; }
    transform(response) { return response; }
  };
  globalThis.fetch = async () => new Response('unrelated page');
  const result = await worker.fetch(new Request('https://example.test/status'));
  assert.equal(result.status, 502);
  assert.equal((await result.json()).available, false);
});

test('reports upstream failures and rejects unrelated requests', async () => {
  globalThis.caches = { default: { match: async () => undefined, put: async () => {} } };
  globalThis.fetch = async () => new Response('denied', { status: 403 });
  const failure = await worker.fetch(new Request('https://example.test/status'));
  assert.equal(failure.status, 502);
  assert.equal((await failure.json()).sourceStatus, 403);
  assert.equal((await worker.fetch(new Request('https://example.test/other'))).status, 404);
  assert.equal((await worker.fetch(new Request('https://example.test/status', { method: 'POST' }))).status, 405);
});
