import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker, { womenMatchRow, womenRows } from '../workers/live-source/worker.js';

function womenCard({ home = 'Il Bisonte Firenze', away = 'Savino Del Bene Scandicci',
  date = '27/12/2026', time = '15:30', sets = '0 &nbsp; 0', points = '4-6', id = '748092' } = {}) {
  return `<div class="text-white" style="">
    <div class="p-3 border-right">${date}<br />${time}</div>
    <div class="p-3 text-right">${home}</div>
    <div class="py-3 text-center font-weight-bold" style="font-size: 22px">${sets}</div>
    <div class="p-3">${away}</div>
    <div class="mb-2">${points}</div>
    <a href="https://www.legavolleyfemminile.it/match-center/${id}/">Match center</a>
  </div>`;
}

function womenPage(clock, cards) {
  return `<div id="main"><div>ORA FILE: ${clock}</div><h5>Partite in corso</h5>${cards}</div><!-- #main -->`;
}

function womenCenter({ home = 'Il Bisonte Firenze', away = 'Savino Del Bene Scandicci',
  date = '27/12/2026', homeSets = 0, awaySets = 0, points = '6-9' } = {}) {
  return `<div id="contenutoAutoReload"><div class="row live">${date} 15:30</div>
    <b class="nome-squadra">${home}</b>
    <div class="col punto-b count"><span>${homeSets}</span><span>${awaySets}</span><br>${points}</div>
    <b class="nome-squadra">${away}</b>
    <div class="row riga-arbitri"></div>`;
}

test('reads current women live scores and rejects stale or unrecognized pages', () => {
  const now = Date.parse('2026-12-27T14:35:10Z');
  const page = womenPage('15:35:09', [
    womenCard(),
    womenCard({ id: '2', time: '18:00', points: '1-0' }),
    womenCard({ id: '3', sets: '3 &nbsp; 1', points: '25-18' }),
    womenCard({ id: '4', points: '' }),
    womenCard({ id: '5', home: 'Squadra A', away: 'Squadra B', sets: '1 &nbsp; 0', points: '18-16' }),
    womenCard({ id: '6', home: 'Squadra C', away: 'Squadra D', sets: '1 &nbsp; 0', points: '25-20, 9-9' }),
  ].join(''));
  const result = womenRows(page, '2026-12-27', now);
  assert.deepEqual(result.candidates, [
    { id: '748092', home: 'Il Bisonte Firenze', away: 'Savino Del Bene Scandicci' },
    { id: '4', home: 'Il Bisonte Firenze', away: 'Savino Del Bene Scandicci' },
    { id: '5', home: 'Squadra A', away: 'Squadra B' },
    { id: '6', home: 'Squadra C', away: 'Squadra D' },
  ]);
  assert.equal(result.checkedAt, '2026-12-27T14:35:09.000Z');
  const candidate = result.candidates[0];
  assert.deepEqual(womenMatchRow(womenCenter(), candidate, '2026-12-27'),
    ['Il Bisonte Firenze', 'Savino Del Bene Scandicci', '0-0', '6-9', '', '', '', '']);
  assert.deepEqual(womenMatchRow(womenCenter({ homeSets: 1, points: '25-20, 18-16' }), candidate, '2026-12-27'),
    ['Il Bisonte Firenze', 'Savino Del Bene Scandicci', '1-0', '25-20', '18-16', '', '', '']);
  assert.deepEqual(womenMatchRow(womenCenter({ homeSets: 1, points: '25-20' }), candidate, '2026-12-27'),
    ['Il Bisonte Firenze', 'Savino Del Bene Scandicci', '1-0', '25-20', '', '', '', '']);
  assert.throws(() => womenMatchRow(womenCenter({ homeSets: 1, points: '25-20, 18-16, 1-0' }), candidate, '2026-12-27'), /non validi/);
  assert.equal(womenMatchRow(womenCenter({ points: '' }), candidate, '2026-12-27'), undefined);
  assert.equal(womenMatchRow(womenCenter({ homeSets: 3 }), candidate, '2026-12-27'), undefined);
  assert.throws(() => womenMatchRow(womenCenter({ away: 'Altra squadra' }), candidate, '2026-12-27'), /non riconosciuta/);
  assert.deepEqual(womenRows(womenPage('15:35:09', ''), '2026-12-27', now).candidates, []);
  assert.throws(() => womenRows(womenPage('15:29:00', womenCard()), '2026-12-27', now), /non aggiornato/);
  assert.throws(() => womenRows(womenPage('15:35:09', womenCard({ sets: 'sconosciuto' })), '2026-12-27', now), /non riconosciuto/);
  assert.throws(() => womenRows(womenPage('15:35:09', womenCard({ points: '25-20, non valido' })), '2026-12-27', now), /non riconosciuto/);
  assert.throws(() => womenRows('<html>errore</html>', '2026-12-27', now), /non riconosciuta/);
});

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
    <img src="https://www.legavolley.it/GetLogo.aspx?Key=456">
    <ol class="livescore-parziali"><li>25-20</li><li>18-16</li></ol></li>`;
  const html = `<div data-lvsa-livescore></div>${[1, 2, 3].map(id =>
    `<section id="serie_${id}"><ul>${id === 1 ? row : ''}</ul></section>`).join('')}`;
  globalThis.fetch = async url => {
    if (!String(url).includes('/livescore/')) return new Response('denied', { status: 403 });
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
    assert.deepEqual(body.data[0].currentSet, { number: 2, homePoints: 18, awayPoints: 16 });
    assert.deepEqual(body.data[0].setPoints, [{ home: 25, away: 20 }]);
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
    const now = new Date();
    const day = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(now);
    const clock = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).format(now);
    globalThis.fetch = async url => new Response(String(url).includes('match-center')
      ? womenCenter({ home: 'Casa', away: 'Ospite', date: day, homeSets: 1, points: '25-20, 18-16' })
      : womenPage(clock, womenCard({
        home: 'Casa', away: 'Ospite', date: day, time: '00:00', sets: '1 &nbsp; 0', points: '25-20, 18-16',
      })), { headers: { 'last-modified': now.toUTCString() } });
    const women = await worker.fetch(new Request('https://worker.example/women'), {}, context);
    assert.deepEqual((await women.json()).data[0], ['Casa', 'Ospite', '1-0', '25-20', '18-16', '', '', '']);
    stored.clear();
    globalThis.fetch = async url => String(url).includes('match-center')
      ? new Response('unavailable', { status: 503 })
      : new Response(womenPage(clock, womenCard({ date: day, time: '00:00' })), {
        headers: { 'last-modified': now.toUTCString() },
      });
    const isolatedMatchCenterFailure = await worker.fetch(new Request('https://worker.example/women'), {}, context);
    assert.equal(isolatedMatchCenterFailure.status, 200);
    assert.deepEqual((await isolatedMatchCenterFailure.json()).data, []);
    stored.clear();
    globalThis.fetch = async () => new Response(womenPage(clock, ''), {
      headers: { 'last-modified': new Date(now.getTime() - 600000).toUTCString() },
    });
    assert.equal((await worker.fetch(new Request('https://worker.example/women'), {}, context)).status, 200);
    globalThis.fetch = async () => Response.json({ success: true, matches: [{
      id: '42', codice_girone: 'A', season: '2026', date: '27/12/2026',
      team1: { id: '1' }, team2: { id: '2' }, serie: 'B', sesso: 'M', status: 'RUNNING',
      'team1-setwin': 0, 'team2-setwin': 0, pt_a: [10], pt_b: [9],
    }] });
    const fipav = await worker.fetch(new Request('https://worker.example/fipav'), {}, context);
    assert.deepEqual((await fipav.json()).data.matches[0].currentSet, { number: 1, homePoints: 10, awayPoints: 9 });
    stored.clear();
    globalThis.fetch = async () => new Response('not found', { status: 404 });
    const noFipavDay = await worker.fetch(new Request('https://worker.example/fipav'), {}, context);
    assert.equal(noFipavDay.status, 200);
    assert.deepEqual((await noFipavDay.json()).data, { matches: [], rejected: [] });
    stored.clear();
    globalThis.fetch = async () => new Response('denied', { status: 403 });
    const failed = await worker.fetch(new Request('https://worker.example/fipav'), {}, context);
    assert.equal(failed.status, 200);
    assert.deepEqual((await failed.json()).data, { matches: [], rejected: [] });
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
