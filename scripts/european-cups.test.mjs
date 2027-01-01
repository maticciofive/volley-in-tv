import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collectEuropeanCups, isCevFixtureReady, parsePoolStandings, romeTimeFromLocal } from './european-cups.mjs';
import { associateYoutubeHighlights } from './youtube-highlights.mjs';
import { getCupPath, readEuropeanCups } from '../src/european-cups.ts';

const tabId = '597f9dd0-cf73-4ab7-a7d6-bae347c275f6';
// Riga con le 18 colonne della pagina ufficiale.
const row = (position, name, [played, won, lost, points, setsWon, setsLost]) => `<tr role="row" class="data"><td>${position}</td>
  <td class="u-text-left"><span class="flag-icon" style="background-image: url(https://webmedia.cev.eu/x);"></span>${name}</td>
  <td>${played}</td><td>${won}</td><td class="u-pr-8">${lost}</td><td>1</td><td>0</td><td>0</td><td>0</td><td>0</td><td class="u-pr-2">0</td>
  <td class="u-pr-8">${points}</td><td>${setsWon}</td><td>${setsLost}</td><td>100.000</td><td>75</td><td>55</td><td>1.364</td></tr>`;
const page = `<div data-require="./src/components/pool-standings"><a id="tab-${tabId}-0" data-tabid="${tabId}-0" class="pool-tab is-active">Pool A</a>
  <a id="tab-${tabId}-1" data-tabid="${tabId}-1" class="pool-tab ">Pool B</a><table><thead><tr><th>Rank</th></tr></thead>
  <tbody id="body-tab-${tabId}-0" data-tabContent="${tabId}-0" class="show">${row(1, 'Galatasaray ISTANBUL', [1, 1, 0, 3, 3, 0])}</tbody>
  <tbody id="body-tab-${tabId}-1" data-tabContent="${tabId}-1" class="hidden">${row(1, 'Sir Sicoma Monini PERUGIA', [1, 1, 0, 3, 3, 0])}${row(2, 'Dinamo BUCURESTI', [1, 0, 1, 0, 0, 3])}</tbody></table></div>
  <div data-score-endpoint="https://championsleague.cev.eu/umbraco/api/CompetitionApi/GetResultList?tabKey=1&amp;nodeId=2"></div>
  <div data-score-endpoint="https://example.com/GetResultList"></div>`;
const center = 'https://cev.eu/match-centres/2027-european-cups-6/cev-xtb-champions-league-volley-2027-men/clvm-33-perugia-v-bucuresti/';
const match = { id: 'cev-champions-league-men-87399', date: '2026-12-09', time: '20:30', home: 'Sir Sicoma Monini PERUGIA', away: 'Dinamo BUCURESTI',
  homeTeamId: '7290', awayTeamId: 'cev-team-dinamo bucuresti', competition: 'superlega', tournament: 'CEV Champions League 2027 | Men',
  round: 'CLVM 33 · 4th Round · Pool B', result: { homeSets: 3, awaySets: 0 } };
const stats = (spikes, blocks, aces, errors) => [['Winning Spikes', spikes], ['Kill Blocks', blocks], ['Aces', aces], ['Opponent Errors', errors], ['Points', [9, 9]]]
  .map(([Name, [HomeTeamValue, AwayTeamValue]]) => ({ Name, HomeTeamValue, AwayTeamValue }));
const player = (Team, Name, PlayerNumber, Points, extra = {}) => ({ Team, Name, PlayerNumber, Points, Serves: 1, Spikes: 9, Blocks: 2, Reception: 3,
  Position: 'Outside spiker', SpikePerc: '54%', PositiveReceptionPerc: '40%', ...extra });
const idle = { Points: 0, Serves: 0, Spikes: 0, Blocks: 0, Reception: 0, SpikePerc: '0%', PositiveReceptionPerc: '0%' };
const api = name => `https://umbraco.cev.eu/umbraco/api/${name}?nodeId=1`;
const site = {
  'https://championsleague.cev.eu/en/men/': page,
  'https://championsleague.cev.eu/umbraco/api/CompetitionApi/GetResultList?tabKey=1&nodeId=2': JSON.stringify({ Pools: [{ Results: [{ MatchId: 87399, MatchCentreUrl: center }] }] }),
  [center]: ['MatchCentreApi/getlivescorehero', 'StatisticsApi/GetTeamStatsComponentMC', 'StatisticsApi/GetPlayerStatsComponentMC']
    .map((name, index) => `<div data-${index ? '' : 'score-'}endpoint="${api(name)}"></div>`).join(''),
  [api('MatchCentreApi/getlivescorehero')]: JSON.stringify({ MatchId: '87399', Duration: '71 mins', HomeTeam: { Name: match.home, Score: 3 }, AwayTeam: { Name: match.away, Score: 0 } }),
  // Questi due servizi rispondono con un testo JSON dentro al JSON.
  [api('StatisticsApi/GetTeamStatsComponentMC')]: JSON.stringify(JSON.stringify({ Tabs: ['Set 1', 'Set 2', 'Set 3', 'Match'].map(Name => ({ Name, Statistics: stats([14, 9], [1, 0], [2, 1], [6, 5]) })) })),
  [api('StatisticsApi/GetPlayerStatsComponentMC')]: JSON.stringify(JSON.stringify({ Teams: [
    { Players: [player(match.home, 'Primo', 1, 5), player(match.home, 'Secondo', 2, 12), player(match.home, 'Fermo', 3, 0, idle)] },
    { Players: [player(match.away, 'Terzo', 4, 7)] }] })),
};
const load = (pages, calls = []) => async url => {
  calls.push(url);
  if (!(url in pages)) throw new Error(`404 ${url}`);
  return pages[url];
};

test('reads official pool standings', () => {
  const pools = parsePoolStandings(page);
  assert.deepEqual(pools.map(pool => [pool.name, pool.teams.length]), [['Pool A', 1], ['Pool B', 2]]);
  assert.deepEqual(pools[1].teams[0], { position: 1, name: 'Sir Sicoma Monini PERUGIA', played: 1, won: 1, lost: 0, points: 3, setsWon: 3, setsLost: 0 });
  assert.throws(() => parsePoolStandings(page.replace('<td>75</td>', '')));
});

test('collects standings and box scores once, and keeps them when the source fails', async () => {
  const calls = [];
  const options = pages => ({ load: load(pages, calls), now: new Date('2027-01-02T00:00:00Z') });
  const cups = await collectEuropeanCups([match], undefined, 2026, options(site));
  assert.deepEqual(cups.pools.map(pool => pool.name), ['Pool B']);
  assert.equal(cups.pools[0].teams[0].id, '7290');
  const box = cups.boxScores[match.id];
  assert.equal(box.minutes, 71);
  assert.equal(box.sets.length, 3);
  assert.deepEqual(box.total.home, { spikes: 14, blocks: 1, aces: 2, opponentErrors: 6 });
  assert.deepEqual(box.players.home.map(item => item.name), ['Secondo', 'Primo']);
  assert.equal(calls.some(url => url.includes('example.com')), false);
  // Il sito accetta ciò che lo script scrive.
  assert.deepEqual(readEuropeanCups(JSON.parse(JSON.stringify(cups))), JSON.parse(JSON.stringify(cups)));

  calls.length = 0;
  const again = await collectEuropeanCups([match], cups, 2026, options(site));
  assert.deepEqual(again, cups);
  assert.equal(calls.includes(center), false);
  assert.deepEqual(await collectEuropeanCups([match], cups, 2026, options({})), cups);
  assert.deepEqual((await collectEuropeanCups([match], cups, 2027, options({}))).pools, []);
});

test('rejects the box score of another result', async () => {
  const wrong = { ...match, result: { homeSets: 3, awaySets: 1 } };
  const cups = await collectEuropeanCups([wrong], undefined, 2026, { load: load(site), now: new Date('2027-01-02T00:00:00Z') });
  assert.deepEqual(cups.boxScores, {});
});

test('shows Champions League times in Italian time and skips undrawn rounds', () => {
  assert.deepEqual(romeTimeFromLocal('2026-12-17T20:00:00', 'TUR'), { date: '2026-12-17', time: '18:00' });
  assert.deepEqual(romeTimeFromLocal('2027-01-20T20:00:00', 'ROU'), { date: '2027-01-20', time: '19:00' });
  assert.deepEqual(romeTimeFromLocal('2027-01-05T21:00:00', 'FRA'), { date: '2027-01-05', time: '21:00' });
  assert.equal(isCevFixtureReady({ HomeTeam: { Name: 'Bye' }, AwayTeam: { Name: 'Chieri' } }), false);
  assert.equal(isCevFixtureReady({ HomeTeam: { Name: 'Cannes' }, AwayTeam: { Name: 'Chieri' }, MatchDateTime: '1900-01-01T00:00:00' }), false);
  assert.equal(isCevFixtureReady({ HomeTeam: { Name: 'Cannes' }, AwayTeam: { Name: 'Chieri' }, MatchDateTime: '2026-12-16T20:00:00' }), true);
});

test('follows knockout ties', () => {
  const game = (id, round, home, away, result, date) => ({ id: `cev-cup-${id}`, date, time: '20:00', home, away, competition: 'superlega', tournament: 'CEV Volleyball Cup 2027 | Men',
    homeTeamId: home === 'Modena' ? 'mo' : `cev-team-${home}`, awayTeamId: away === 'Modena' ? 'mo' : `cev-team-${away}`, round, ...(result && { result: { homeSets: result[0], awaySets: result[1] } }) });
  const first = [game(1, 'CCM 01 · 32nd Finals', 'Napredak', 'Modena', [0, 3], '2026-11-11'), game(2, 'CCM 02 · 32nd Finals', 'Modena', 'Napredak', [3, 0], '2026-11-17')];
  const second = [game(3, 'CCM 37 · 16th Finals', 'Modena', 'Halkbank', [1, 3], '2026-12-09')];
  const path = games => getCupPath([...first, ...second, ...games], 'mo', 'superlega')[0].ties.map(tie => [tie.round, tie.outcome]);
  const back = result => [game(4, 'CCM 38 · 16th Finals', 'Halkbank', 'Modena', result, '2027-01-06')];
  assert.deepEqual(path(back()), [['Trentaduesimi', 'avanti'], ['Sedicesimi', undefined]]);
  assert.deepEqual(path(back([2, 3])), [['Trentaduesimi', 'avanti'], ['Sedicesimi', 'fuori']]);
  // 3 punti a testa: decide il golden set.
  assert.deepEqual(path(back([0, 3]))[1], ['Sedicesimi', undefined]);
  assert.deepEqual(getCupPath([match], '7290', 'superlega'), []);
});

test('keeps European and league highlights apart', () => {
  const channel = { url: 'https://www.youtube.com/channel/UC8XRC858pOERvclUDb_d7rg', competitions: [], europe: true, teams: [] };
  const club = { url: 'https://www.youtube.com/@club', competitions: [], teams: [{ competition: 'superlega', id: '1669' }] };
  const cup = { ...match, id: 'cev-champions-league-men-87459', date: '2026-12-08', home: 'Lube J.P. Mynè CIVITANOVA', away: 'TRENTINO Itas', homeTeamId: '3711', awayTeamId: '1669', result: { homeSets: 3, awaySets: 2 } };
  const league = { ...cup, id: 'sl', tournament: undefined, date: '2026-12-06' };
  const clip = { id: 'abcdefghijk', channelId: `UC${'b'.repeat(22)}`, channelTitle: 'European Volleyball', source: channel, publishedAt: '2026-12-09T09:00:00Z',
    title: 'Highlights | Lube J.P. Mynè CIVITANOVA vs. TRENTINO Itas | CEV XTB Champions League Volley 2027' };
  const find = changes => [...associateYoutubeHighlights([cup, league], [{ ...clip, ...changes }], '2026-12-20T10:00:00Z').keys()];
  assert.deepEqual(find({}), [cup.id]);
  assert.deepEqual(find({ source: club }), [cup.id]);
  assert.deepEqual(find({ source: { url: 'https://www.youtube.com/@legavolley', competitions: ['superlega'], teams: [] }, title: clip.title.split(' | ').slice(0, 2).join(' | ') }), ['sl']);
});
