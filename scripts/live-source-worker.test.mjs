import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker from '../workers/live-source/worker.js';

test('returns extracted live scores, caches responses and reports source errors', async () => {
  const originalFetch = globalThis.fetch;
  const originalCaches = globalThis.caches;
  const stored = new Map();
  globalThis.caches = { default: {
    async match(key) { return stored.get(key.url)?.clone(); },
    async put(key, value) { stored.set(key.url, value.clone()); },
  } };
  const waits = [];
  const context = { waitUntil(promise) { waits.push(promise); } };
  let requests = 0;
  const row = `<li class="livescore-riga stato-live" id="filtro_42">
    <img src="https://www.legavolley.it/GetLogo.aspx?Key=123">
    <b class="livescore-set">1</b><b class="livescore-set">0</b>
    <img src="https://www.legavolley.it/GetLogo.aspx?Key=456"></li>`;
  const html = `<div data-lvsa-livescore></div>${[1, 2, 3].map(id =>
    `<section id="serie_${id}"><ul>${id === 1 ? row : ''}</ul></section>`).join('')}`;
  globalThis.fetch = async () => {
    requests++;
    return new Response(html, { headers: { 'Content-Type': 'text/html' } });
  };
  try {
    const url = 'https://worker.example/men';
    const response = await worker.fetch(new Request(url), {}, context);
    const body = await response.json();
    assert.equal(response.status, 200);
    assert.equal(body.data.length, 1);
    assert.equal(body.data[0].homeSets, 1);
    assert.equal(JSON.stringify(body).includes('<section'), false);
    await Promise.all(waits);
    await worker.fetch(new Request(url), {}, context);
    assert.equal(requests, 1);
    assert.equal((await worker.fetch(new Request('https://worker.example/other'), {}, context)).status, 404);
    stored.clear();
    globalThis.fetch = async () => new Response('<div data-lvsa-livescore>Oggi non ci sono gare.</div>');
    const empty = await worker.fetch(new Request(url), {}, context);
    assert.equal(empty.status, 200);
    assert.deepEqual((await empty.json()).data, []);
    globalThis.fetch = async () => new Response(`<title>Risultati ON LINE</title>
      <tr id="HeadCol"><td>Risultati</td></tr>
      <tr><td>Casa</td><td>Ospite</td><td>1-0</td><td>25-20</td>
      <td>18-16</td><td></td><td></td><td></td></tr>`);
    const women = await worker.fetch(new Request('https://worker.example/women'), {}, context);
    assert.deepEqual((await women.json()).data[0], ['Casa', 'Ospite', '1-0', '25-20', '18-16', '', '', '']);
    globalThis.fetch = async () => Response.json({ success: true, matches: [{
      id: '42', codice_girone: 'A', season: '2026', date: '27/12/2026',
      team1: { id: '1' }, team2: { id: '2' }, serie: 'B', sesso: 'M', status: 'RUNNING',
      'team1-setwin': 0, 'team2-setwin': 0, pt_a: [10], pt_b: [9],
    }] });
    const fipav = await worker.fetch(new Request('https://worker.example/fipav'), {}, context);
    assert.deepEqual((await fipav.json()).data.matches[0].currentSet, { number: 1, homePoints: 10, awayPoints: 9 });
    stored.clear();
    globalThis.fetch = async () => new Response('denied', { status: 403 });
    const failed = await worker.fetch(new Request('https://worker.example/fipav'), {}, context);
    assert.equal(failed.status, 502);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.caches = originalCaches;
  }
});

test('YouTube status checks only indexed videos and distinguishes live from upcoming or ended streams', async () => {
  const originalFetch = globalThis.fetch;
  const originalCaches = globalThis.caches;
  const waits = [];
  globalThis.caches = { default: {
    async match() { return undefined; },
    async put() {},
  } };
  const context = { waitUntil(promise) { waits.push(promise); } };
  const now = new Date();
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const ids = ['3YPM8SOGRtk', 'JKluTjQntOs', 'otherVideo1', 'spikeVideo1'];
  const spikeChannel = `UC${'b'.repeat(22)}`;
  let requests = 0;
  globalThis.fetch = async (url, options) => {
    requests++;
    if (typeof url === 'string') return Response.json({ videos: ids.map((id, index) => ({
      id, date: day, checkedAt: now.toISOString(), ...(index === 3 && { channelId: spikeChannel }),
    })) });
    assert.equal(url.searchParams.get('id'), [...ids].sort().join(','));
    assert.equal(url.searchParams.has('key'), false);
    assert.equal(options.headers['X-Goog-Api-Key'], 'test-key');
    return Response.json({ items: ids.map((id, index) => ({
      id, snippet: { channelId: index === 3 ? spikeChannel : 'UCnQA-X8zl0Mwg0Aj2XYIipw',
        liveBroadcastContent: index === 1 ? 'upcoming' : 'live' },
      liveStreamingDetails: { actualStartTime: now.toISOString(),
        ...(index === 1 && { scheduledStartTime: '2026-12-27T15:45:00Z' }),
        ...(index === 2 && { actualEndTime: now.toISOString() }) },
    })) });
  };
  try {
    const request = new Request('https://worker.example/youtube?ids=arbitrary');
    assert.equal((await worker.fetch(request, {}, context)).status, 503);
    const response = await worker.fetch(request, { YOUTUBE_API_KEY: 'test-key' }, context);
    assert.equal(response.status, 200);
    const body = await response.json();
    assert.deepEqual(body.data, [ids[0], ids[3]]);
    assert.deepEqual(body.upcoming, [{ id: ids[1], scheduledAt: '2026-12-27T15:45:00Z' }]);
    assert.equal(requests, 2);
    await Promise.all(waits);
    globalThis.fetch = async () => new Response('', { status: 503 });
    assert.equal((await worker.fetch(request, { YOUTUBE_API_KEY: 'test-key' }, context)).status, 502);
  } finally {
    globalThis.fetch = originalFetch;
    globalThis.caches = originalCaches;
  }
});
