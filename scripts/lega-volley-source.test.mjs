import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findUniqueTeamPrefix, mergeFemaleCalendarResults, mergeLegacyLeagueMatches, parseFemaleScoreAndLink, parseLegacyLeaguePage, parseMenLiveScore, parseSuperlegaLiveScore, validateLegacyFixtures, venueName } from './lega-volley-source.mjs';
import { getOfficialMatchDetailUrl } from '../src/match-details.ts';

const page = (rows, phase = '1') => `
  <select id="Anno"><option selected value=2026>2026/2027</option></select>
  <select id="Campionato"><option selected value=999>SuperLega</option></select>
  <select id="Fase"><option selected value=${phase}>Andata</option><option value=2>Ritorno</option></select>
  <table id="GareGiornata"><tr><td colspan="7">1ª Giornata Andata - Domenica 18 Ottobre 2026 Ore 18:00</td></tr>${rows}</table>`;
const row = (number, score, link = '') => `<tr Id="EvenRow">
  <td>${number}</td><td>Casa</td><td ${link}>${score}</td><td>Ospite</td>
  <td></td><td>Palazzetto</td><td>17/10/2026 Ore 20:30</td></tr>`;
const teams = name => ({ Casa: { id: 'a' }, Ospite: { id: 'b' } })[name];
const previous = {
  id: 'fipav-A1-M-U-1', date: '2026-10-17', homeTeamId: 'a', awayTeamId: 'b',
  result: { homeSets: 3, awaySets: 1, setPoints: [{ home: 25, away: 20 }] },
};

test('reads only finished SuperLega livescore fixtures and validates their identities', () => {
  const liveRow = (id, status, home, away) => `<li class="livescore-riga stato-${status}" id="filtro_${id}">
    <img src="https://www.legavolley.it/GetLogo.aspx?Web=1&#038;Key=123">
    <b class="livescore-set">${home}</b><b class="livescore-set">${away}</b>
    <img src="https://www.legavolley.it/GetLogo.aspx?Web=1&#038;Key=456">
    <ol><li>25-20</li></ol></li>`;
  const livePage = rows => `<section id="serie_1"><ul>${rows}</ul></section>`;
  const finished = liveRow(42, 'finita', 3, 1);
  assert.deepEqual(parseSuperlegaLiveScore(livePage(finished + liveRow(43, 'live', 2, 1))), [
    { id: '42', homeTeamId: '123', awayTeamId: '456', homeSets: 3, awaySets: 1 },
  ]);
  assert.equal(parseSuperlegaLiveScore(livePage(finished + liveRow(43, 'live', 3, 3))).length, 1);
  assert.throws(() => parseSuperlegaLiveScore(livePage(liveRow(42, 'finita', 3, 3))), /non valida/);
  assert.throws(() => parseSuperlegaLiveScore(livePage(finished + finished)), /non valida/);
  assert.throws(() => parseSuperlegaLiveScore('<html></html>'), /non trovata/);
});

test('reads live and finished scores across the three male leagues without treating scheduled games as live', () => {
  const row = (id, status, home, away) => `<li class="livescore-riga stato-${status}" id="filtro_${id}">
    <img src="https://www.legavolley.it/GetLogo.aspx?Key=123">
    <b class="livescore-set">${home}</b><b class="livescore-set">${away}</b>
    <img src="https://www.legavolley.it/GetLogo.aspx?Key=456"></li>`;
  const section = (id, rows) => `<section id="serie_${id}"><ul>${rows}</ul></section>`;
  const page = section(1, row(1, 'attesa', 0, 0) + row(2, 'live', 0, 0)) +
    section(2, row(3, 'live', 2, 1)) + section(3, row(4, 'finita', 2, 3));
  assert.deepEqual(parseMenLiveScore(page).map(({ id, competition, status, homeSets, awaySets }) =>
    ({ id, competition, status, homeSets, awaySets })), [
    { id: '2', competition: 'superlega', status: 'live', homeSets: 0, awaySets: 0 },
    { id: '3', competition: 'a2m', status: 'live', homeSets: 2, awaySets: 1 },
    { id: '4', competition: 'a3m', status: 'finished', homeSets: 2, awaySets: 3 },
  ]);
  assert.throws(() => parseMenLiveScore(section(1, '') + section(2, '') + section(3, row(4, 'finita', 2, 2))), /non valida/);
  assert.throws(() => parseMenLiveScore(section(1, '') + section(2, row(3, 'sospesa', 1, 0)) + section(3, '')), /non riconosciuto/);
  assert.equal(parseMenLiveScore(section(1, row(5, 'live', 1, 0))).length, 1);
  assert.throws(() => parseMenLiveScore('<html></html>'), /Nessuna sezione/);
});

test('reads the current set only when the league supplies its partial score', t => {
  const warnings = [];
  t.mock.method(console, 'warn', message => warnings.push(message));
  const row = (id, sets, partials) => `<li class="livescore-riga stato-live" id="filtro_${id}">
    <img src="https://www.legavolley.it/GetLogo.aspx?Key=6894">
    <b class="livescore-set">${sets[0]}</b><b class="livescore-set">${sets[1]}</b>
    <img src="https://www.legavolley.it/GetLogo.aspx?Key=6892">
    <ol class="livescore-parziali">${partials.map(value => `<li>${value}</li>`).join('')}</ol></li>`;
  const page = `<section id="serie_1"><ul></ul></section><section id="serie_2"><ul></ul></section>
    <section id="serie_3"><ul>
      ${row('40887', [0, 0], ['5-9'])}
      ${row('2', [0, 1], ['20-25', '13-9'])}
      ${row('3', [0, 1], ['20-25'])}
      ${row('4', [0, 0], ['non disponibile'])}
    </ul></section>`;
  const matches = parseMenLiveScore(page);
  assert.deepEqual(matches[0].currentSet, { number: 1, homePoints: 5, awayPoints: 9 });
  assert.deepEqual(matches[1].currentSet, { number: 2, homePoints: 13, awayPoints: 9 });
  assert.deepEqual(matches[1].setPoints, [{ home: 20, away: 25 }]);
  assert.deepEqual(matches[2].setPoints, [{ home: 20, away: 25 }]);
  assert.equal(matches[2].currentSet, undefined);
  assert.equal(matches[3].currentSet, undefined);
  assert.equal(warnings.length, 1);
});

test('reads completed set points of finished male league games', () => {
  const row = `<li class="livescore-riga stato-finita" id="filtro_40887">
    <img src="https://www.legavolley.it/GetLogo.aspx?Key=6894">
    <b class="livescore-set">3</b><b class="livescore-set">0</b>
    <img src="https://www.legavolley.it/GetLogo.aspx?Key=6892">
    <ol class="livescore-parziali"><li>25-23</li><li>25-19</li><li>25-18</li></ol></li>`;
  const html = [1, 2, 3].map(id => `<section id="serie_${id}"><ul>${id === 3 ? row : ''}</ul></section>`).join('');
  assert.deepEqual(parseMenLiveScore(html)[0].setPoints, [
    { home: 25, away: 23 }, { home: 25, away: 19 }, { home: 25, away: 18 },
  ]);
});

test('reads phase, official fixture, result, detail link and rescheduled date', () => {
  const parsed = parseLegacyLeaguePage(page(row(1, '3-1', `onclick="Tabellino.asp?IdGara=42"`)), '999', 2026, '1');
  assert.deepEqual(parsed.phases, ['1', '2']);
  assert.deepEqual(parsed.matches[0], {
    number: '1', home: 'Casa', away: 'Ospite', date: '2026-10-17', time: '20:30',
    round: '1ª Giornata Andata', venue: 'Palazzetto',
    result: { homeSets: 3, awaySets: 1 },
    detailUrl: 'https://ww2.legavolley.it/Tabellino.asp?IdGara=42',
  });
  assert.throws(() => parseLegacyLeaguePage(page(''), '1000', 2026), /Campionato/);
  assert.throws(() => parseLegacyLeaguePage(page(''), '999', 2025), /Stagione/);
  assert.throws(() => parseLegacyLeaguePage(page(''), '999', 2026, '2'), /Fase/);
  assert.throws(() => parseLegacyLeaguePage(page(''), '999', 2026), /Nessuna partita/);
  assert.equal(parseLegacyLeaguePage(page(''), '999', 2026, undefined, { allowEmpty: true }).matches.length, 0);
});

test('preserves partials for the same score, does not overwrite with 0-0, and rejects mismatched teams', () => {
  const played = parseLegacyLeaguePage(page(row(1, '3-1', `onclick="Tabellino.asp?IdGara=42"`)), '999', 2026).matches;
  const merged = mergeLegacyLeagueMatches([previous], played, teams);
  assert.deepEqual(merged.matches[0].result, previous.result);
  assert.equal(merged.matches[0].detailUrl, played[0].detailUrl);
  const unplayed = parseLegacyLeaguePage(page(row(1, '0-0')), '999', 2026).matches;
  assert.deepEqual(mergeLegacyLeagueMatches([previous], unplayed, teams).matches[0].result, previous.result);
  const changed = parseLegacyLeaguePage(page(row(1, '2-3')), '999', 2026).matches;
  assert.deepEqual(mergeLegacyLeagueMatches([previous], changed, teams).matches[0].result, { homeSets: 2, awaySets: 3 });
  const liveResult = { ...previous, liveResultSource: { source: 'men', checkedAt: '2026-12-27T18:00:00Z' } };
  assert.equal(mergeLegacyLeagueMatches([liveResult], changed, teams).matches[0].liveResultSource, undefined);
  assert.deepEqual(mergeLegacyLeagueMatches([liveResult], unplayed, teams).matches[0].liveResultSource, liveResult.liveResultSource);
  const mismatch = mergeLegacyLeagueMatches([{ ...previous, awayTeamId: 'other' }], played, teams);
  assert.equal(mismatch.unmatched.length, 1);
  assert.deepEqual(mismatch.matches[0].result, previous.result);
  assert.equal(mergeLegacyLeagueMatches([previous], [], teams).matches[0], previous);
});

test('follows league venue and date changes only for unplayed matches when asked', () => {
  const upcoming = { ...previous, result: undefined, venue: 'Vecchio campo', date: '2026-10-18', time: '18:00' };
  const unplayed = parseLegacyLeaguePage(page(row(1, '0-0')), '999', 2026).matches;
  const [moved] = mergeLegacyLeagueMatches([upcoming], unplayed, teams, { updateSchedule: true }).matches;
  assert.deepEqual([moved.venue, moved.date, moved.time], ['Palazzetto', '2026-10-17', '20:30']);
  const [kept] = mergeLegacyLeagueMatches([upcoming], unplayed, teams).matches;
  assert.deepEqual([kept.venue, kept.date, kept.time], ['Vecchio campo', '2026-10-18', '18:00']);
  const played = { ...upcoming, result: previous.result };
  assert.equal(mergeLegacyLeagueMatches([played], unplayed, teams, { updateSchedule: true }).matches[0].venue, 'Vecchio campo');
});

test('accepts only official HTTPS match detail links', () => {
  assert.ok(getOfficialMatchDetailUrl('https://www.legavolleyfemminile.it/match-center/123/'));
  assert.ok(getOfficialMatchDetailUrl('https://ww2.legavolley.it/Tabellino.asp?IdGara=42'));
  assert.ok(getOfficialMatchDetailUrl('https://www.legavolley.it/match/42'));
  for (const url of ['javascript:alert(1)', 'http://www.legavolley.it/match/42',
    'https://www.legavolley.it.evil.example/match/42', 'https://ww2.legavolley.it/other?IdGara=42']) {
    assert.equal(getOfficialMatchDetailUrl(url), undefined);
  }
});

test('resolves a unique abbreviated team token but rejects ambiguous prefixes', () => {
  const tokens = value => new Set(value.toLowerCase().split(/\s+/));
  const candidates = [{ name: 'YUASA BAT GROTTAZZ' }, { name: 'CONSAR RAVENNA' }];
  assert.equal(findUniqueTeamPrefix('Yuasa Battery Grottazzolina', candidates, tokens), candidates[0]);
  assert.equal(findUniqueTeamPrefix('Yuasa Battery Grottazzolina',
    [...candidates, { name: 'GROTTAZZOLINA ALTRO' }], tokens), undefined);
});

test('reads official female results and match-center links without treating 0-0 as final', () => {
  const table = (home, away) => `<th class="num">${home}</th><th class="num">${away}</th>
    <a href="/match-center/123/">MATCH CENTER</a>`;
  assert.deepEqual(parseFemaleScoreAndLink(table(1, 3)), {
    result: { homeSets: 1, awaySets: 3 },
    detailUrl: 'https://www.legavolleyfemminile.it/match-center/123/',
  });
  assert.equal(parseFemaleScoreAndLink(table(0, 0)).result, undefined);
  assert.equal(parseFemaleScoreAndLink(table(3, '')).result, undefined);
  assert.throws(() => parseFemaleScoreAndLink('<a href="https://evil.example/match-center/123/">x</a>'), /non valido/);
});

test('merges female official results and detail links without losing calendar data', () => {
  const calendar = [{ id: '1', venue: 'Pala', result: { homeSets: 3, awaySets: 0 } }];
  const results = [{ id: '1', detailUrl: 'https://www.legavolleyfemminile.it/match-center/123/' }, { id: '2' }];
  assert.deepEqual(mergeFemaleCalendarResults(calendar, results), [
    { ...calendar[0], detailUrl: results[0].detailUrl }, results[1],
  ]);
  assert.deepEqual(mergeFemaleCalendarResults([], results), results);
  assert.deepEqual(mergeFemaleCalendarResults(calendar, []), calendar);
});

test('rejects incomplete or duplicate official fixture lists', () => {
  const matches = [{ number: '1' }, { number: '2' }];
  assert.equal(validateLegacyFixtures(matches, ['1', '2']), matches);
  assert.throws(() => validateLegacyFixtures(matches, ['1', '2', '3']), /incompleto/);
  assert.throws(() => validateLegacyFixtures([...matches, { number: '1' }], ['1']), /duplicati/);
});

test('reads cup sections without letting an unknown layout hide the leagues', t => {
  t.mock.method(console, 'warn', () => {});
  const row = (id, status, home, away) => `<li class="livescore-riga stato-${status}" id="filtro_${id}">
    <img src="https://www.legavolley.it/GetLogo.aspx?Key=6861">
    <b class="livescore-set">${home}</b><b class="livescore-set">${away}</b>
    <img src="https://www.legavolley.it/GetLogo.aspx?Key=6867"></li>`;
  const section = (id, rows) => `<section id="serie_${id}"><ul>${rows}</ul></section>`;
  assert.deepEqual(parseMenLiveScore(section(9, row(41285, 'live', 1, 0))).map(match => [match.competition, match.id]),
    [['cup', '41285']]);
  assert.deepEqual(parseMenLiveScore(section(1, row(1, 'live', 0, 0)) + section(9, row(2, 'sospesa', 0, 0)))
    .map(match => match.id), ['1']);
});

test('does not repeat the city in league venue names', () => {
  assert.equal(venueName('Palasport di Cuneo Cuneo (CN)'), 'Palasport di Cuneo (CN)');
  assert.equal(venueName('Palazzetto dello sport Porto Viro Porto Viro (RO)'), 'Palazzetto dello sport Porto Viro (RO)');
  assert.equal(venueName('Palajacazzi Aversa (CE)'), 'Palajacazzi Aversa (CE)');
});
