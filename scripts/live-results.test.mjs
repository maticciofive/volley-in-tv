import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyLiveResults, completedWomenResult, retainPreviousResults } from './live-results.mjs';
import { collectLiveResults } from './update-live-results.mjs';

const checkedAt = '2026-12-27T18:00:00Z';
const fixture = {
  id: 'fipav-A3-M-A-1066', date: '2026-12-27', time: '16:00', competition: 'a3m', group: 'A',
  home: 'SAV TREBASELEGHE', away: 'PERSONALTIME SDONÀ DI PIAVE VE', homeTeamId: '10751', awayTeamId: '8667',
};
const event = {
  source: 'men', date: fixture.date, competition: 'a3m', homeId: '6894', awayId: '6892',
  checkedAt, result: { homeSets: 3, awaySets: 0 },
};

test('saves only uniquely associated live results and preserves official results', () => {
  const updated = applyLiveResults([fixture], [event])[0];
  assert.deepEqual(updated.result, { homeSets: 3, awaySets: 0 });
  assert.deepEqual(updated.liveResultSource, { source: 'men', checkedAt });
  assert.equal(applyLiveResults([fixture], [event, event])[0], fixture);
  assert.equal(applyLiveResults([fixture], [{ ...event, date: '2026-12-26' }])[0], fixture);
  const alreadyFinished = { ...fixture, result: { homeSets: 2, awaySets: 3 } };
  assert.equal(applyLiveResults([alreadyFinished], [event])[0], alreadyFinished);
  assert.equal(applyLiveResults([fixture, { ...fixture, id: 'duplicate' }], [event])[0], fixture);
});

test('retains a live result only for the same fixture until a calendar result arrives', () => {
  const old = applyLiveResults([fixture], [event])[0];
  assert.deepEqual(retainPreviousResults([fixture], [old])[0], old);
  const changedTeams = { ...fixture, awayTeamId: 'other' };
  assert.equal(retainPreviousResults([changedTeams], [old])[0], changedTeams);
  const changedDate = { ...fixture, date: '2026-12-28' };
  assert.equal(retainPreviousResults([changedDate], [old])[0], changedDate);
  const official = { ...fixture, result: { homeSets: 3, awaySets: 1 } };
  assert.equal(retainPreviousResults([official], [old])[0], official);
  assert.equal(retainPreviousResults([fixture], [{ ...old, liveResultSource: undefined }])[0], fixture);
});

test('enriches matching final scores without replacing conflicting results or set points', () => {
  const points = [{ home: 25, away: 23 }, { home: 25, away: 19 }, { home: 25, away: 18 }];
  const withPoints = { ...event, result: { ...event.result, setPoints: points } };
  const official = { ...fixture, result: { homeSets: 3, awaySets: 0 } };
  const enriched = applyLiveResults([official], [withPoints])[0];
  assert.deepEqual(enriched.result.setPoints, points);
  assert.equal(enriched.liveResultSource, undefined);
  const differentScore = { ...fixture, result: { homeSets: 3, awaySets: 1 } };
  assert.equal(applyLiveResults([differentScore], [withPoints])[0], differentScore);
  const conflicting = { ...fixture, result: { ...official.result, setPoints: [{ home: 25, away: 22 }] } };
  assert.equal(applyLiveResults([conflicting], [withPoints])[0], conflicting);
  assert.deepEqual(retainPreviousResults([official], [enriched])[0].result.setPoints, points);
  assert.equal(retainPreviousResults([differentScore], [enriched])[0], differentScore);
});

test('requires a completed and internally consistent score in the women match center', () => {
  const score = { homeSets: 2, awaySets: 3, partials: ['25-20', '22-25', '15-25', '26-24', '14-16'] };
  assert.deepEqual(completedWomenResult(score), {
    homeSets: 2, awaySets: 3,
    setPoints: [{ home: 25, away: 20 }, { home: 22, away: 25 }, { home: 15, away: 25 },
      { home: 26, away: 24 }, { home: 14, away: 16 }],
  });
  assert.equal(completedWomenResult({ ...score, homeSets: 2, awaySets: 2 }), undefined);
  assert.equal(completedWomenResult({ ...score, partials: score.partials.slice(0, 4) }), undefined);
  assert.equal(completedWomenResult({ ...score, partials: ['25-20', '25-22', '25-15', '26-24', '14-16'] }), undefined);
  assert.equal(completedWomenResult({ ...score, partials: ['25-20', '22-25', '15-25', '26-24', '14-15'] }), undefined);
  assert.equal(completedWomenResult({ ...score, partials: ['25-20', '22-25', '15-25', '30-24', '14-16'] }), undefined);
});

test('collects concluded results from the three available live sources', async t => {
  const now = new Date();
  const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const season = String(Number(day.slice(0, 4)) - (Number(day.slice(5, 7)) < 8 ? 1 : 0));
  const [year, month, date] = day.split('-');
  const menRow = `<li class="livescore-riga stato-finita" id="filtro_40887">
    <img src="https://www.legavolley.it/GetLogo.aspx?Key=6894">
    <b class="livescore-set">3</b><b class="livescore-set">0</b>
    <img src="https://www.legavolley.it/GetLogo.aspx?Key=6892">
    <ol class="livescore-parziali"><li>25-23</li><li>25-19</li><li>25-18</li></ol></li>`;
  const menHtml = `<div data-lvsa-livescore></div>${[1, 2, 3].map(id =>
    `<section id="serie_${id}"><ul>${id === 3 ? menRow : ''}</ul></section>`).join('')}`;
  const womenHtml = `<div id="contenutoAutoReload"><div class="row live">${date}/${month}/${year} 00:00</div>
    <b class="nome-squadra">Casa</b><div class="punto-b count"><span>3</span><span>0</span><br>
    25-20, 25-21, 25-22</div><b class="nome-squadra">Ospite</b><div class="row riga-arbitri"></div>`;
  t.mock.method(globalThis, 'fetch', async url => {
    const address = String(url);
    if (address === 'https://www.legavolley.it/livescore/') return new Response(menHtml);
    if (address.endsWith('/fipav')) return Response.json({ day, checkedAt: now.toISOString(), data: { rejected: [], matches: [{
      status: 'finished', id: '7001', date: day, season, competition: 'bm',
      homeTeamId: '8180', awayTeamId: '11575', homeSets: 3, awaySets: 1,
      setPoints: [{ home: 25, away: 20 }, { home: 22, away: 25 }, { home: 25, away: 21 }, { home: 25, away: 23 }],
    }] } });
    if (address.startsWith('https://www.legavolleyfemminile.it/match-center/')) {
      return new Response(womenHtml, { headers: { 'last-modified': now.toUTCString() } });
    }
    throw new Error(`URL inatteso: ${address}`);
  });
  const fixtures = [
    fixture,
    { id: 'fipav-B-M-A-7001', date: day, time: '00:00', competition: 'bm', group: 'A',
      home: 'A', away: 'B', homeTeamId: '8180', awayTeamId: '11575' },
    { id: 'lvf-1', date: day, time: '00:00', competition: 'a1f', group: 'U', home: 'Casa', away: 'Ospite',
      homeTeamId: '1', awayTeamId: '2', detailUrl: 'https://www.legavolleyfemminile.it/match-center/123/' },
  ];
  const events = await collectLiveResults(fixtures, now);
  assert.equal(events.find(item => item.source === 'men').date, day);
  const updated = applyLiveResults(fixtures, events.map(item =>
    item.source === 'men' ? { ...item, date: fixture.date } : item));
  assert.deepEqual(updated.map(match => [match.liveResultSource?.source, match.result?.homeSets, match.result?.awaySets]), [
    ['men', 3, 0], ['fipav', 3, 1], ['women', 3, 0],
  ]);
  assert.deepEqual(updated.map(match => match.result.setPoints.length), [3, 4, 3]);
});

test('reports failure when no live source can be checked', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('unavailable', { status: 503 }));
  t.mock.method(console, 'warn', () => {});
  await assert.rejects(collectLiveResults([]), /Nessuna fonte risultati live disponibile/);
});
