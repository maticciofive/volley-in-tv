import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getTeamGames, getTeamSeason, getTeamUpdate, isTeamWin, readTeamSlug, teamFromSearch, teamShareUrl, teamSlug } from '../src/team-page.ts';
import { teamSharePages } from './split-feed.mjs';

const team = { competition: 'bm', id: '8387' };
const game = (id, date, extra = {}) => ({ id, date, time: '18:00', home: 'A', away: 'B', homeTeamId: '8387', awayTeamId: '2', competition: 'bm', group: 'F', ...extra });

test('reads only valid team links', () => {
  assert.equal(teamSlug(team), 'bm-8387');
  assert.deepEqual(readTeamSlug('bm-8387'), team);
  assert.deepEqual(teamFromSearch('?squadra=bm-8387'), team);
  for (const bad of [null, '', 'bm', 'bm-', '<b>-1', 'bm-1/2']) assert.equal(readTeamSlug(bad), null);
});

test('separates results from upcoming games of one team', () => {
  const lost = game('2', '2027-01-02', { homeTeamId: '2', awayTeamId: '8387', result: { homeSets: 3, awaySets: 0 } });
  const { played, upcoming } = getTeamGames([
    game('4', '2027-01-20'), game('3', '2027-01-10'), lost, game('1', '2027-01-01'),
    game('x', '2027-01-10', { competition: 'b1f' }), game('y', '2027-01-10', { homeTeamId: '9' }), game('z', '2027-01-10', { restingTeam: 'A' }),
  ], team, '2027-01-10');
  assert.deepEqual(played.map(match => match.id), ['2', '1']);
  assert.deepEqual(upcoming.map(match => match.id), ['3', '4']);
  assert.equal(isTeamWin(lost, '8387'), false);
  assert.equal(isTeamWin(lost, '2'), true);
  assert.equal(isTeamWin(played[1], '8387'), undefined);
  assert.equal(getTeamUpdate(upcoming, {}), undefined);
});

test('sums every competition and keeps the league first', () => {
  const won = { result: { homeSets: 3, awaySets: 1 } };
  const lost = { result: { homeSets: 1, awaySets: 3 } };
  const played = [game('4', '2027-01-04'), game('3', '2027-01-03', won), game('2', '2027-01-02', { ...lost, tournament: 'Coppa' }), game('1', '2027-01-01', { ...won, tournament: 'Europa' })];
  const season = getTeamSeason(played, '8387', { played: 3, won: 2, lost: 1 });
  assert.deepEqual(season.total, { played: 5, won: 3, lost: 2 });
  assert.deepEqual(season.competitions.map(item => [item.tournament, item.won, item.lost]), [[undefined, 2, 1], ['Europa', 1, 0], ['Coppa', 0, 1]]);
  assert.deepEqual(getTeamSeason(played, '8387').total, { played: 3, won: 2, lost: 1 });
  assert.equal(getTeamSeason([], '8387', { played: 0, won: 0, lost: 0 }).competitions.length, 1);
});

test('creates a preview page that matches the shared link', () => {
  const pages = teamSharePages({ standings: [{ competition: 'bm', group: 'F', teams: [{ id: '8387', name: 'Rione "Terra" <b> & C' }] }] });
  const url = teamShareUrl(team, 'https://example.com/app/');
  assert.equal(url, 'https://example.com/app/squadra/bm-8387.html');
  const page = pages['squadra/bm-8387.html'];
  assert.match(page, /\.\.\/\?squadra=bm-8387/);
  assert.match(page, /Serie B maschile, girone F/);
  assert.doesNotMatch(page, /<b>/);
});
