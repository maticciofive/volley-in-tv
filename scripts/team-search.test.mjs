import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findSelectedTeam } from '../src/team-search.ts';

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
