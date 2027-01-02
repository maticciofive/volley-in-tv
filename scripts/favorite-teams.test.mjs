import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FAVORITE_TEAMS_KEY, getFavoritePlayedMatches, getFavoriteUpcomingMatches, readFavoriteTeams, writeFavoriteTeams } from '../src/favorite-teams.ts';

const first = { competition: 'a1f', id: '1', name: 'Prima', group: 'U', selected: true };
const second = { competition: 'a1f', id: '2', name: 'Seconda', group: 'U', selected: false };

test('persists favorites and their separate selection without duplicate identities', () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  assert.deepEqual(readFavoriteTeams(storage), []);
  writeFavoriteTeams(storage, [first, second, first]);
  assert.ok(values.has(FAVORITE_TEAMS_KEY));
  assert.deepEqual(readFavoriteTeams(storage), [first, second]);
  writeFavoriteTeams(storage, []);
  assert.deepEqual(readFavoriteTeams(storage), []);
});

test('rejects invalid or inaccessible saved preferences', () => {
  assert.throws(() => readFavoriteTeams({ getItem: () => '{' }), SyntaxError);
  assert.throws(() => readFavoriteTeams({ getItem: () => '[{"id":42}]' }), /non validi/);
  assert.throws(() => readFavoriteTeams({ getItem: () => { throw new Error('storage blocked'); } }), /storage blocked/);
  assert.throws(() => writeFavoriteTeams({ setItem: () => { throw new Error('storage blocked'); } }, [first]), /storage blocked/);
});

test('shows upcoming matches of selected teams only, once, including cups in the same competition', () => {
  const match = (id, values = {}) => ({ id, competition: 'a1f', date: '2026-12-28', time: '18:00', homeTeamId: '1', awayTeamId: '2', ...values });
  const matches = [
    match('cup', { date: '2026-12-27', time: '20:00', group: 'Coppa Italia' }),
    match('both'),
    match('other', { competition: 'b1f' }),
    match('past', { date: '2026-12-26' }),
    match('final', { date: '2026-12-27', result: { homeSets: 3, awaySets: 0 } }),
    match('rest', { restingTeam: 'Prima' }),
    match('unselected', { homeTeamId: '2', awayTeamId: '3' }),
  ];
  assert.deepEqual(getFavoriteUpcomingMatches(matches, [first, second], '2026-12-27').map(game => game.id), ['cup', 'both']);
  assert.deepEqual(getFavoriteUpcomingMatches(matches, [{ ...first, selected: false }, second], '2026-12-27'), []);
  assert.deepEqual(getFavoriteUpcomingMatches(matches, [first, { ...second, selected: true }], '2026-12-27').map(game => game.id), ['cup', 'both', 'unselected']);
});

test('shows finished games for selected teams, including today, in reverse order without duplicates', () => {
  const game = (id, values = {}) => ({
    id, competition: 'a1f', date: '2026-12-26', time: '18:00',
    homeTeamId: '1', awayTeamId: '2', result: { homeSets: 3, awaySets: 1 }, ...values,
  });
  const games = [
    game('yesterday'),
    game('today', { date: '2026-12-27' }),
    game('today-earlier', { date: '2026-12-27', time: '15:00' }),
    game('cup', { date: '2026-12-25', group: 'Coppa Italia' }),
    game('future', { date: '2026-12-28' }),
    game('unknown', { result: undefined }),
    game('rest', { restingTeam: 'Prima' }),
    game('other-competition', { competition: 'b1f' }),
    game('unselected', { homeTeamId: '2', awayTeamId: '3' }),
  ];
  assert.deepEqual(getFavoritePlayedMatches(games, [first, second], '2026-12-27').map(match => match.id), [
    'today', 'today-earlier', 'yesterday', 'cup',
  ]);
  assert.deepEqual(getFavoritePlayedMatches(games, [{ ...first, selected: false }, second], '2026-12-27'), []);
  assert.equal(getFavoritePlayedMatches(games, [first, { ...second, selected: true }], '2026-12-27')
    .filter(match => match.id === 'yesterday').length, 1);
});
