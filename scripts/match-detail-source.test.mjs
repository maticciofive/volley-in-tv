import assert from 'node:assert/strict';
import { test } from 'node:test';
import { detailSource, parseMenBoxScore } from './match-detail-source.mjs';
import { completeSetPoints, matchesWithoutSetPoints } from './update-set-points.mjs';
import { youtubeCheckDue } from './refresh-policy.mjs';

const now = new Date('2026-12-30T21:30:00Z');
const match = { id: 'legavolley-cup-1015-41284', date: '2026-12-30', time: '20:00', competition: 'superlega',
  home: 'Sir Susa Scai Perugia', away: 'Vero Volley Monza', result: { homeSets: 3, awaySets: 0 },
  detailUrl: 'https://ww2.legavolley.it/Tabellino.asp?IdGara=41284' };
// Struttura del tabellino ufficiale, ridotta alle parti lette.
const team = (name, sets) => `<tr><td align="right" class="DettaglioA" title="x"><span>
  ${name}&nbsp;</span></td> <td id="HighCol" width="4%"><span> ${sets} </span></td></tr>`;
const row = (set, points) => `<tr><td Id='DarkCol'>${set}</td><td Id='LiteCol'>26'</td><td Id='LiteCol'>7-8</td>` +
  `<td Id='LiteCol'>16-12</td><td Id='LiteCol'>21-15</td><td Id='DarkCol'>${points}</td></tr>`;
const page = (points, { home = 'Sir Susa Scai Perugia', sets = [3, 0], date = '30/12/2026' } = {}) =>
  `<table>${team(home, sets[0])}${team('Vero Volley Monza', sets[1])}</table>
  <table><tr><th>Data</th><th>Ora</th></tr><tr><td id="LiteCol">${date}&nbsp;</td><td>20:00</td></tr></table>
  <table><tr><th>Set..</th><th>Durata</th><th colspan="3">Parziali</th><th>Punteggio</td></tr>
  ${points.map((value, index) => row(index + 1, value)).join('')}
  <tr><th>TOT</th><td id="DarkCol">01:16</td><td colspan="3"></td><td>75-59</td></tr></table>
  <table><tr><td class="DettaglioA">Giannelli Simone</td><td id="HighCol">.</td></tr></table>`;
const complete = ['25-20', '25-19', '25-20', '0-0', '0-0'];

test('reads completed sets from the men box score and ignores the unplayed ones', () => {
  const box = parseMenBoxScore(page(complete));
  assert.equal(box.date, '2026-12-30');
  assert.deepEqual(box.setPoints, [{ home: 25, away: 20 }, { home: 25, away: 19 }, { home: 25, away: 20 }]);
  assert.equal(parseMenBoxScore(page(complete, { date: '6/12/2026' })).date, '2026-12-06');
  assert.throws(() => parseMenBoxScore('<html>Object moved</html>'));
});

test('completes finished matches from the official detail page', async () => {
  const requests = [];
  const [updated] = await completeSetPoints([match], async (url, options) => {
    requests.push([url, options.encoding]);
    return page(complete);
  }, now);
  assert.deepEqual(requests, [['https://ww2.legavolley.it/TabellinoGara.asp?IdGara=41284', 'windows-1252']]);
  assert.equal(updated.result.setPoints.length, 3);
  assert.equal(matchesWithoutSetPoints([updated], now).length, 0);
});

test('never saves partial, inconsistent or unrelated scores', async () => {
  for (const html of [
    page(['25-20', '25-19', '0-0', '0-0', '0-0']),
    page(complete, { sets: [3, 1] }),
    page(complete, { home: 'Itas Trentino' }),
    page(complete, { date: '29/12/2026' }),
    'errore',
  ]) assert.equal((await completeSetPoints([match], async () => html, now))[0], match);
  assert.equal((await completeSetPoints([match], async () => { throw new Error('HTTP 500'); }, now))[0], match);
});

test('requests only official pages of recent matches that lack the scores', () => {
  const women = { ...match, id: 'lvf-a1f-5022', detailUrl: 'https://www.legavolleyfemminile.it/match-center/748475/' };
  assert.equal(detailSource(women.detailUrl).kind, 'women');
  assert.equal(detailSource('https://ww2.legavolley.it.evil.example/Tabellino.asp?IdGara=1'), undefined);
  assert.deepEqual(matchesWithoutSetPoints([
    match, women,
    { ...match, id: 'old', date: '2026-10-01' },
    { ...match, id: 'future', result: undefined },
    { ...match, id: 'other', detailUrl: 'https://example.com/1' },
    { ...match, id: 'done', result: { homeSets: 3, awaySets: 0, setPoints: [{}, {}, {}] } },
  ], now).map(item => item.id), [match.id, women.id]);
});

test('spreads the expensive YouTube searches over the day', () => {
  const at = now.getTime();
  assert.equal(youtubeCheckDue(NaN, at), true);
  assert.equal(youtubeCheckDue(at - 3600000, at), false);
  assert.equal(youtubeCheckDue(at - 6 * 3600000, at), true);
});

test('uses the cup match number until the official link is available', () => {
  const { detailUrl: _link, ...noLink } = match;
  assert.deepEqual(matchesWithoutSetPoints([noLink, { ...noLink, id: 'fipav-1' }], now).map(item => item.id), [match.id]);
});
