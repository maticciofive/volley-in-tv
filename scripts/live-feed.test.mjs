import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';
import { parseMenLiveScore } from './lega-volley-source.mjs';
import { parseFipavLiveScore } from './fipav-live-source.mjs';

test('associates live scores only to unique fixtures with matching identity and date', async () => {
  const server = await createServer({ configFile: false, server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const { readMenEvents, readFipavEvents, readWomenRows, associateLiveScores } = await server.ssrLoadModule('/src/live-feed.ts');
    const time = '2026-12-27T18:00:00Z';
    const day = '2026-12-27';
    const row = `<li class="livescore-riga stato-live" id="filtro_40353">
      <img src="https://www.legavolley.it/GetLogo.aspx?Key=6858"><b class="livescore-set">1</b>
      <b class="livescore-set">0</b><img src="https://www.legavolley.it/GetLogo.aspx?Key=6868">
      <ol class="livescore-parziali"><li>25-20</li><li>18-16</li></ol></li>`;
    const html = `<div data-lvsa-livescore></div>${[1, 2, 3].map(id =>
      `<section id="serie_${id}"><ul>${id === 1 ? row : ''}</ul></section>`).join('')}`;
    const men = readMenEvents(parseMenLiveScore(html), day, time);
    const fipav = readFipavEvents(parseFipavLiveScore({ matches: [{
      id: '7001', codice_girone: 'A', season: '2026', date: '27/12/2026',
      team1: { id: '8180' }, team2: { id: '11575' }, serie: 'B', sesso: 'M', status: 'RUNNING',
      'team1-setwin': 1, 'team2-setwin': 0, pt_a: [25, 18], pt_b: [23, 16],
    }] }), time);
    const women = readWomenRows([['Casa', 'Ospite', '1-0', '25-20', '18-16', '', '', '']], day, time);
    assert.equal(readWomenRows([['Casa', 'Ospite', '0-0', '', '', '', '', '']], day, time).length, 0);
    const fixtures = [
      { id: 'fipav-A1-M-U-69', date: day, competition: 'superlega', home: 'Milano', away: 'Monza', homeTeamId: '8138', awayTeamId: '7647' },
      { id: 'fipav-B-M-A-7001', date: day, competition: 'bm', home: 'A', away: 'B', homeTeamId: '8180', awayTeamId: '11575' },
      { id: 'lvf-a1f-1', date: day, competition: 'a1f', home: 'Casa', away: 'Ospite' },
    ];
    const result = associateLiveScores(fixtures, [...men, ...fipav, ...women]);
    assert.equal(result.size, 3);
    assert.deepEqual(result.get('fipav-A1-M-U-69').currentSet, { number: 2, homePoints: 18, awayPoints: 16 });
    assert.deepEqual(result.get('fipav-B-M-A-7001').currentSet, { number: 2, homePoints: 18, awayPoints: 16 });
    assert.deepEqual(result.get('lvf-a1f-1').currentSet, { number: 2, homePoints: 18, awayPoints: 16 });
    assert.deepEqual(result.get('fipav-A1-M-U-69').setPoints, [{ home: 25, away: 20 }]);
    assert.deepEqual(result.get('fipav-B-M-A-7001').setPoints, [{ home: 25, away: 23 }]);
    assert.deepEqual(result.get('lvf-a1f-1').setPoints, [{ home: 25, away: 20 }]);
    const florence = [{ id: 'lvf-a1f-3111', date: day, competition: 'a1f', home: 'Il Bisonte Firenze', away: 'Savino Del Bene Scandicci' }];
    const florenceEvents = readWomenRows([['Il Bisonte Firenze', 'Savino Del Bene Scandicci', '0-0', '4-6', '', '', '', '']], day, time);
    assert.deepEqual(associateLiveScores(florence, florenceEvents).get('lvf-a1f-3111').currentSet, { number: 1, homePoints: 4, awayPoints: 6 });
    const secondSet = readWomenRows([['Il Bisonte Firenze', 'Savino Del Bene Scandicci', '1-0', '', '12-12', '', '', '']], day, time);
    assert.deepEqual(associateLiveScores(florence, secondSet).get('lvf-a1f-3111').currentSet, { number: 2, homePoints: 12, awayPoints: 12 });
    const trebaseleghe = [{
      id: 'fipav-A3-M-A-1066', date: day, competition: 'a3m', home: 'SAV TREBASELEGHE',
      away: 'PERSONALTIME SDONÀ DI PIAVE VE', homeTeamId: '10751', awayTeamId: '8667',
    }];
    const a3Events = readMenEvents([{
      status: 'live', competition: 'a3m', homeTeamId: '6894', awayTeamId: '6892',
      homeSets: 0, awaySets: 0, currentSet: { number: 1, homePoints: 7, awayPoints: 10 },
    }], day, time);
    assert.deepEqual(associateLiveScores(trebaseleghe, a3Events).get('fipav-A3-M-A-1066').currentSet,
      { number: 1, homePoints: 7, awayPoints: 10 });
    assert.throws(() => readMenEvents([{
      status: 'live', competition: 'a3m', homeTeamId: '6894', awayTeamId: '6892',
      homeSets: 0, awaySets: 0, currentSet: { number: 6, homePoints: 7, awayPoints: 10 },
    }], day, time), /non valido/);
    assert.equal(associateLiveScores(fixtures, [...men, ...men]).size, 0);
    assert.equal(associateLiveScores([{ ...fixtures[0], date: '2026-12-28' }], men).size, 0);
    assert.equal(associateLiveScores([{ ...fixtures[1], awayTeamId: 'other' }], fipav).size, 0);
    assert.equal(associateLiveScores([{ ...fixtures[2], tournament: 'Coppa' }], women).size, 0);
    assert.throws(() => readFipavEvents({ matches: null }, time), /non valida/);
    assert.throws(() => readMenEvents('<html></html>', day, time), /non valida/);
  } finally {
    await server.close();
  }
});
