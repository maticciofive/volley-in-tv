import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../workers/refresh-timer/worker.js';

test('the timer starts the automatic refresh on the published branch', async t => {
  let request;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    request = { url, options };
    return new Response(null, { status: 204 });
  });
  await worker.scheduled({}, { GITHUB_TOKEN: 'prova' });
  assert.match(request.url, /\/actions\/workflows\/deploy\.yml\/dispatches$/);
  assert.equal(request.options.headers.Authorization, 'Bearer prova');
  assert.deepEqual(JSON.parse(request.options.body), {
    ref: 'television-broadcast-of-volleyball-479ff', inputs: { automatico: 'true' },
  });
});

test('the timer reports a missing token or a refusal and cannot be triggered by visitors', async t => {
  const calls = t.mock.method(globalThis, 'fetch', async () => new Response('Bad credentials', { status: 401 }));
  await assert.rejects(worker.scheduled({}, {}), /GITHUB_TOKEN non configurato/);
  assert.equal((await worker.fetch(new Request('https://example.com/'), { GITHUB_TOKEN: 'prova' })).status, 404);
  assert.equal(calls.mock.callCount(), 0);
  await assert.rejects(worker.scheduled({}, { GITHUB_TOKEN: 'prova' }), /HTTP 401/);
});
