import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getTeamSnapshot, isTeamSnapshot, saveTeamSnapshots } from '../src/team-snapshots.ts';

const fixture = (id, date, home = 'a', away = 'b', result, extra = {}) => ({
  id, date, time: '18:00', competition: 'a2m', group: 'A',
  home, away, homeTeamId: home, awayTeamId: away,
  ...(result && { result }), ...extra,
});
const standings = (position = 2) => [{
  competition: 'a2m', group: 'A',
  teams: [{ id: 'a', position }, { id: 'b', position: 1 }, { id: 'c', position: 3 }],
}];

test('freezes pre-match standings and last five results, and updates the next fixture', () => {
  const history = Array.from({ length: 6 }, (_, index) =>
    fixture(`history-${index}`, `2026-12-${20 + index}`, 'a', 'c', { homeSets: 3, awaySets: 1 }));
  const game = fixture('game', '2026-12-27');
  const next = fixture('next', '2026-12-30');
  const before = saveTeamSnapshots([...history, game, next], [], new Date('2026-12-27T09:00:00Z'), standings());
  const saved = getTeamSnapshot(before.find(match => match.id === game.id));
  assert.equal(saved.home.position, 2);
  assert.deepEqual(saved.home.recent.map(result => result.date),
    ['2026-12-25', '2026-12-24', '2026-12-23', '2026-12-22', '2026-12-21']);
  const finished = { ...game, result: { homeSets: 3, awaySets: 0 } };
  const correctedHistory = history.map(match => ({ ...match, result: { homeSets: 0, awaySets: 3 } }));
  const after = saveTeamSnapshots([...correctedHistory, finished, next], before,
    new Date('2026-12-28T09:00:00Z'), standings(1));
  assert.deepEqual(getTeamSnapshot(after.find(match => match.id === game.id)), saved);
  const upcoming = getTeamSnapshot(after.find(match => match.id === next.id));
  assert.equal(upcoming.home.position, 1);
  assert.equal(upcoming.home.recent[0].date, game.date);
  assert.equal(upcoming.home.recent[0].teamSets, 3);
});

test('reconstructs historical conditions without the target, same-day or later results and freezes them', () => {
  const history = fixture('prior', '2026-12-20', 'a', 'b', { homeSets: 3, awaySets: 0 });
  const played = fixture('played', '2026-12-27', 'a', 'b', { homeSets: 0, awaySets: 3 });
  const sameDay = fixture('same-day', played.date, 'a', 'c', { homeSets: 0, awaySets: 3 }, { time: '10:00' });
  const later = fixture('later', '2026-12-28', 'a', 'b', { homeSets: 0, awaySets: 3 });
  const matches = [history, sameDay, played, later];
  const first = saveTeamSnapshots(matches, [], new Date('2026-12-29T09:00:00Z'), standings(3));
  const saved = getTeamSnapshot(first.find(match => match.id === played.id));
  assert.equal(saved.origin, 'reconstructed');
  assert.equal(saved.rankingOrigin, 'reconstructed');
  assert.equal(saved.home.position, 1);
  assert.deepEqual(saved.home.recent.map(result => result.date), [history.date]);
  const second = saveTeamSnapshots([
    { ...history, result: { homeSets: 0, awaySets: 3 } }, sameDay, played, later,
  ], first, new Date('2026-12-30T09:00:00Z'), standings());
  assert.deepEqual(getTeamSnapshot(second.find(match => match.id === played.id)), saved);
});

test('uses volleyball points, wins and set ratio, without cup or other-group results', () => {
  const matches = [
    fixture('ab', '2026-12-20', 'a', 'b', { homeSets: 3, awaySets: 2 }),
    fixture('ac', '2026-12-21', 'a', 'c', { homeSets: 0, awaySets: 3 }),
    fixture('cup', '2026-12-22', 'a', 'c', { homeSets: 3, awaySets: 0 }, { tournament: 'Coppa' }),
    fixture('other', '2026-12-23', 'a', 'c', { homeSets: 3, awaySets: 0 }, { group: 'B' }),
    fixture('target', '2026-12-27'),
  ];
  const enriched = saveTeamSnapshots(matches, [], new Date('2026-12-29T09:00:00Z'), standings());
  const saved = getTeamSnapshot(enriched.at(-1));
  assert.equal(saved.home.position, 2);
  assert.equal(saved.away.position, 3);
  assert.equal(saved.home.recent.length, 3);
});

test('freezes at kickoff, rejects changed identities and malformed snapshots', () => {
  const game = fixture('game', '2026-12-27');
  const before = saveTeamSnapshots([game], [], new Date('2026-12-27T09:00:00Z'), standings());
  const saved = getTeamSnapshot(before[0]);
  const unchanged = saveTeamSnapshots([game], before, new Date('2026-12-27T09:15:00Z'), standings());
  assert.deepEqual(getTeamSnapshot(unchanged[0]), saved);
  const started = saveTeamSnapshots([game], before, new Date('2026-12-27T17:00:00Z'), standings(1));
  assert.deepEqual(getTeamSnapshot(started[0]), saved);
  const renamed = saveTeamSnapshots([{ ...game, id: 'renamed' }], before,
    new Date('2026-12-28T09:00:00Z'), standings(1));
  assert.deepEqual(getTeamSnapshot(renamed[0]), saved);
  assert.equal(getTeamSnapshot({ ...before[0], awayTeamId: 'c' }), undefined);
  assert.equal(getTeamSnapshot({ ...before[0], date: '2026-12-26' }), undefined);
  assert.equal(isTeamSnapshot({ ...saved, home: { position: -1, recent: [] } }), false);
  assert.equal(getTeamSnapshot({ ...before[0], teamSnapshot: {
    ...saved, home: { position: 2, recent: [{ date: game.date, time: game.time, opponent: 'b',
      teamSets: 3, opponentSets: 0, isHome: true }] },
  } }), undefined);
});

test('cup fixtures retain league standings and prior results for teams from different groups', () => {
  const tables = [
    { competition: 'a2m', group: 'A', teams: [{ id: 'a', position: 2 }, { id: 'c', position: 1 }] },
    { competition: 'a2m', group: 'B', teams: [{ id: 'b', position: 1 }, { id: 'd', position: 2 }] },
  ];
  const matches = [
    fixture('league-a', '2026-12-20', 'a', 'c', { homeSets: 0, awaySets: 3 }),
    fixture('league-b', '2026-12-20', 'b', 'd', { homeSets: 3, awaySets: 0 }, { group: 'B' }),
    fixture('cup-prior', '2026-12-21', 'a', 'b', { homeSets: 3, awaySets: 2 },
      { group: 'Coppa Italia', tournament: 'Coppa Italia' }),
    fixture('cup', '2026-12-27', 'a', 'b', undefined,
      { group: 'Coppa Italia', tournament: 'Coppa Italia' }),
  ];
  const before = saveTeamSnapshots(matches, [], new Date('2026-12-26T09:00:00Z'), tables);
  const saved = getTeamSnapshot(before.at(-1));
  assert.equal(saved.home.position, 2);
  assert.equal(saved.away.position, 1);
  assert.equal(saved.home.recent.length, 2);
  assert.equal(saved.away.recent.length, 2);
  const reconstructed = saveTeamSnapshots(matches, [], new Date('2026-12-28T09:00:00Z'), tables);
  assert.equal(getTeamSnapshot(reconstructed.at(-1)).home.position, 2);
  assert.equal(getTeamSnapshot(reconstructed.at(-1)).away.position, 1);
});

test('stores conditions only for fixtures close to kickoff and removes distant copies', () => {
  const played = fixture('played', '2026-12-20', 'a', 'b', { homeSets: 3, awaySets: 0 });
  const near = fixture('near', '2027-01-05');
  const distant = fixture('distant', '2027-02-20');
  const now = new Date('2026-12-29T09:00:00Z');
  const full = saveTeamSnapshots([played, near, distant], [], now, standings());
  assert.ok(full.every(match => match.teamSnapshot));
  const limited = saveTeamSnapshots(full, full, now, standings(), { daysAhead: 10 });
  assert.deepEqual(limited.map(match => Boolean(match.teamSnapshot)), [true, true, false]);
  assert.deepEqual(limited[2], distant);
  const later = saveTeamSnapshots(limited, limited, new Date('2027-02-15T09:00:00Z'), standings(), { daysAhead: 10 });
  assert.equal(getTeamSnapshot(later[2]).origin, 'recorded');
});
