import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyLeagueStandings } from './league-standings.mjs';

const team = (id, position, values = {}) => ({ id, name: id, position, points: 0, played: 0, won: 0, lost: 0, recent: [], ...values });
const table = teams => ({ competition: 'a2m', group: 'U', teams });
const game = (homeTeamId, awayTeamId, homeSets, awaySets, extra = {}) =>
  ({ competition: 'a2m', group: 'U', homeTeamId, awayTeamId, result: { homeSets, awaySets }, ...extra });
const summary = result => result[0].teams.map(({ id, position, points, played, won, lost }) => [id, position, points, played, won, lost]);

test('updates Serie A standings from league results with 3-2 worth two points and one', () => {
  const result = applyLeagueStandings([table([team('a', 1), team('b', 2), team('c', 3)])], [
    game('a', 'b', 2, 3), game('b', 'c', 3, 0), game('a', 'c', 0, 3, { tournament: 'Coppa' }), { ...game('a', 'c', 3, 0), result: undefined },
  ]);
  assert.deepEqual(summary(result), [['b', 1, 5, 2, 2, 0], ['a', 2, 1, 1, 0, 1], ['c', 3, 0, 1, 0, 1]]);
});

test('breaks ties with set ratio', () => {
  const result = applyLeagueStandings([table([team('a', 1), team('b', 2), team('c', 3), team('d', 4)])], [
    game('a', 'c', 3, 1), game('b', 'd', 3, 0),
  ]);
  assert.deepEqual(result[0].teams.map(entry => entry.id), ['b', 'a', 'c', 'd']);
});

test('keeps a more complete table and never touches Serie B', () => {
  const ahead = [table([team('a', 1, { played: 2, won: 2, points: 6 }), team('b', 2)])];
  assert.equal(applyLeagueStandings(ahead, [game('a', 'b', 3, 0)])[0], ahead[0]);
  const serieB = [{ ...table([team('a', 1)]), competition: 'bm' }];
  assert.equal(applyLeagueStandings(serieB, [])[0], serieB[0]);
});

test('learns penalties from the official table and keeps them afterwards', () => {
  const official = [table([team('a', 1, { played: 1, won: 1, points: 2 }), team('b', 2, { played: 1, lost: 1 })])];
  const first = applyLeagueStandings(official, [game('a', 'b', 3, 0)], () => true);
  assert.equal(first[0].teams[0].points, 2);
  const second = applyLeagueStandings(first, [game('a', 'b', 3, 0), game('b', 'a', 0, 3)]);
  assert.equal(second[0].teams[0].points, 5);
});
