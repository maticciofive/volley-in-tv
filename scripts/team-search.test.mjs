import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildTeamCatalog, findSelectedTeam, searchTeamCatalog } from '../src/team-search.ts';

const normalize = name => name.toLowerCase().trim();
const standings = [
  { competition: 'a1f', group: 'U', teams: [{ id: '1', name: 'Prosecco Imoco' }] },
  { competition: 'b1f', group: 'B', teams: [{ id: '2', name: 'Cortina Imoco' }] },
];
const matches = [{
  competition: 'a1f', home: 'Imoco Conegliano', homeTeamId: '1',
  away: 'Altra squadra', awayTeamId: '3',
}];

test('recognizes a team by its name in match data as well as standings', () => {
  assert.equal(findSelectedTeam(standings, matches, 'Conegliano', normalize)?.team.id, '1');
  assert.equal(findSelectedTeam(standings, matches, 'Prosecco', normalize)?.team.id, '1');
});

test('does not guess for ambiguous names or associate IDs from another competition', () => {
  assert.equal(findSelectedTeam(standings, matches, 'Imoco', normalize), undefined);
  assert.equal(findSelectedTeam(
    [{ competition: 'b1f', group: 'B', teams: [{ id: '1', name: 'Diversa' }] }],
    matches, 'Conegliano', normalize,
  ), undefined);
});

test('finds distinct teams by standings and match aliases, including teams without standings', () => {
  const catalog = buildTeamCatalog(standings, matches, normalize);
  assert.deepEqual(searchTeamCatalog(catalog, 'Imoco', normalize).map(team => team.id).sort(), ['1', '2']);
  assert.deepEqual(searchTeamCatalog(catalog, 'Conegliano', normalize).map(team => team.id), ['1']);
  assert.deepEqual(searchTeamCatalog(catalog, 'Altra', normalize).map(team => team.id), ['3']);
  assert.equal(searchTeamCatalog(catalog, 'I', normalize).length, 0);
});

test('keeps teams with the same identifier distinct across competitions', () => {
  const catalog = buildTeamCatalog([
    { competition: 'a1f', group: 'U', teams: [{ id: '1', name: 'Volley Milano' }] },
    { competition: 'bm', group: 'B', teams: [{ id: '1', name: 'Volley Milano' }] },
  ], [], normalize);
  assert.deepEqual(searchTeamCatalog(catalog, 'Milano', normalize).map(team => team.competition).sort(), ['a1f', 'bm']);
});
