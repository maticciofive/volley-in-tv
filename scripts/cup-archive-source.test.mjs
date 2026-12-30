import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cupEvents, loadCupDay, mergeCupEvents, parseCupArchive } from './cup-archive-source.mjs';
import worker from '../workers/live-source/worker.js';

const row = (number, home, away, score, note) => `
  <tr Id="EvenRow" valign="middle"> <td width="20">${number}</td>
  <td align="center" class="DettaglioCal" onmouseout="this.className='DettaglioCal'";
    onclick="return document.location.href=('DettaglioSquadra.asp?IdSquadra=${home}')"
  >Casa</td>
  <td align="center" width="50" valign="middle" nowrap>
    ${score} 
  </td>
  <td align="center" onclick="return document.location.href=('DettaglioSquadra.asp?IdSquadra=${away}')">Ospite</td>
  <td title="Addetto Video Check
Nome">Arbitro<br>Arbitro</td><td title='Indirizzo:'>Impianto</td><td align="center"  >${note} </td></tr>`;
const page = (rows, { cup = '1015', phase = '5' } = {}) => `
  <table id="GareGiornata"><tr id="HeadCol"><td colspan="8">Calendario</td></tr><tr><td><table id="GareGiornata"><tr>
  <td><select id="Anno"><option selected value=2026>2026/2027</option><option value=2025>2025/2026</option></select>
  <select id="Campionato"><option value=999>SuperLega</option><option selected value=${cup}>Coppa</option></select>
  <select id="Fase"><option ${phase === '5' ? 'selected ' : ''}value=5>Quarti</option><option ${phase === '6' ? 'selected ' : ''}value=6>Semifinali</option></select></td>
  </tr></table></td></tr></table>
  <table Id="GareGiornata"><tr id="HeadCol"><td colspan="7">
  <span>Gara Unica Quarti - Mercoled&iacute; 30 Dicembre 2026 Ore 20:30</span></td></tr>${rows}</table>`;
const quarterfinals = score => page(
  row(2001, 6865, 6868, '0-0', 'Ore 20:00') + row(2002, 6861, 6867, score, '29/12/2026 Ore 20:45') +
  row(2003, 6860, 6859, '0-0', ''));

test('reads clubs, own dates and set scores from the league cup archive', () => {
  assert.deepEqual(parseCupArchive(quarterfinals('1-0'), '1015', 2026).matches, [
    { id: '1015-2001', homeTeamId: '6865', awayTeamId: '6868', homeSets: 0, awaySets: 0, date: '2026-12-30', time: '20:00' },
    { id: '1015-2002', homeTeamId: '6861', awayTeamId: '6867', homeSets: 1, awaySets: 0, date: '2026-12-29', time: '20:45' },
    { id: '1015-2003', homeTeamId: '6860', awayTeamId: '6859', homeSets: 0, awaySets: 0, date: '2026-12-30', time: '20:30' },
  ]);
  assert.throws(() => parseCupArchive(quarterfinals('1-0'), '1017', 2026), /inatteso/);
  assert.throws(() => parseCupArchive('<html></html>', '1015', 2026), /non trovato/);
});

test('does not call a 0-0 or a match before kickoff live', () => {
  const events = (score, time = '21:20') => cupEvents(parseCupArchive(quarterfinals(score), '1015', 2026).matches, '2026-12-29', time);
  assert.deepEqual(events('0-0'), []);
  assert.deepEqual(events('1-0', '20:44'), []);
  assert.deepEqual(events('2-1').map(event => [event.competition, event.status, event.homeSets, event.awaySets]), [['cup', 'live', 2, 1]]);
  assert.equal(events('3-1')[0].status, 'finished');
});

test('prefers the livescore over the archive for the same match', () => {
  const archive = [{ homeTeamId: '6861', awayTeamId: '6867', homeSets: 1, awaySets: 0 }];
  const livescore = [{ ...archive[0], currentSet: { number: 2, homePoints: 3, awayPoints: 1 } }];
  assert.deepEqual(mergeCupEvents(livescore, archive), livescore);
  assert.deepEqual(mergeCupEvents([], archive), archive);
});

test('looks for the day in the other cup phases', async () => {
  const urls = [];
  const matches = await loadCupDay('1015', '2026-12-29', async url => {
    urls.push(url);
    return url.endsWith('&IdFase=6') ? page(row(3001, 6861, 6862, '0-0', '29/12/2026 Ore 18:00'), { phase: '6' }) : page('');
  });
  assert.equal(urls.length, 2);
  assert.equal(matches[0].id, '1015-3001');
});

for (const [reason, livescore] of [
  ['has no matches', () => new Response('<div data-lvsa-livescore>Oggi non ci sono gare.</div>')],
  ['is refused', () => new Response('denied', { status: 403 })],
  ['does not answer', () => { throw new Error('timeout'); }],
]) test(`the Worker shows the cup score from the archive when the livescore ${reason}`, async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-29T20:20:00Z') });
  t.mock.method(console, 'error', () => {});
  const originalCaches = globalThis.caches;
  const stored = new Map();
  globalThis.caches = { default: {
    match: async request => stored.get(request.url)?.clone(),
    put: async (request, response) => { stored.set(request.url, response); },
  } };
  t.after(() => { globalThis.caches = originalCaches; });
  t.mock.method(globalThis, 'fetch', async url => {
    if (String(url).includes('/livescore/')) return livescore();
    if (String(url).includes('IdCampionato=1015')) return new Response(quarterfinals('1-0'));
    return new Response('denied', { status: 403 });
  });
  const response = await worker.fetch(new Request('https://worker.example/men'), {}, { waitUntil() {} });
  const body = await response.json();
  assert.equal(response.status, 200);
  assert.deepEqual(body.cup, { today: 1, failed: 2 });
  assert.deepEqual(body.data.map(({ homeTeamId, awayTeamId, homeSets, awaySets, status, competition }) =>
    [homeTeamId, awayTeamId, homeSets, awaySets, status, competition]), [['6861', '6867', 1, 0, 'live', 'cup']]);
});
