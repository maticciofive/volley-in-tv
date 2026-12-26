import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fetchText } from './fetch-text.mjs';

test('FIPAV requests do not pretend to originate from MyVolley', async t => {
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    assert.equal(options.headers.origin, undefined);
    assert.equal(options.headers.referer, undefined);
    return new Response('{"data":{}}', { status: 200 });
  });

  assert.equal(
    await fetchText('https://media.myvolley.net/public/json/2026/A1/F/U/calendario.json'),
    '{"data":{}}'
  );
});

test('other sources retain the existing request headers', async t => {
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    assert.equal(options.headers.origin, 'https://www.myvolley.net');
    assert.equal(options.headers.referer, 'https://www.myvolley.net/');
    return new Response('ok', { status: 200 });
  });

  assert.equal(await fetchText('https://www.legavolley.it/'), 'ok');
});

test('HTTP errors preserve their status and include safe diagnostic headers', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('Forbidden', {
    status: 403,
    statusText: 'Forbidden',
    headers: { 'cf-ray': 'test-ray', 'cf-mitigated': 'challenge' },
  }));

  await assert.rejects(
    fetchText('https://media.myvolley.net/public/json/2026/A1/F/U/calendario.json'),
    error => error.status === 403 &&
      error.message.includes('cf-ray=test-ray') &&
      error.message.includes('cf-mitigated=challenge')
  );
});

test('decodes legacy league pages with their declared character encoding', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response(Uint8Array.from([0x63, 0x69, 0x74, 0x74, 0xe0])));
  assert.equal(await fetchText('https://ww2.legavolley.it/', { encoding: 'windows-1252' }), 'città');
});
