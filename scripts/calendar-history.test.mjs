import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getRecentMatchDates, getUpcomingMatchDates } from '../src/calendar-history.ts';

test('returns the five most recent distinct past dates with games in selected competitions', () => {
  const dates = ['20', '19', '18', '17', '16', '15'];
  const matches = dates.map(day => ({ date: `2026-12-${day}`, competition: 'a1f' }));
  matches.push(
    { date: '2026-12-20', competition: 'a1f' },
    { date: '2026-12-23', competition: 'a1f', restingTeam: 'Riposo' },
    { date: '2026-12-24', competition: 'bm' },
    { date: '2026-12-26', competition: 'a1f' },
    { date: '2026-12-27', competition: 'a1f' },
  );
  assert.deepEqual(getRecentMatchDates(matches, ['a1f'], '2026-12-26'), [
    '2026-12-20', '2026-12-19', '2026-12-18', '2026-12-17', '2026-12-16',
  ]);
  assert.deepEqual(getRecentMatchDates(matches, ['bm'], '2026-12-26'), ['2026-12-24']);
  assert.deepEqual(getRecentMatchDates(matches, [], '2026-12-26'), []);
});

test('returns the five nearest distinct future dates with games in selected competitions', () => {
  const matches = ['2027-01-03', '2026-12-30', '2026-12-28', '2026-12-27', '2026-12-31', '2027-01-02']
    .map(date => ({ date, competition: 'a1f' }));
  matches.push(
    { date: '2026-12-27', competition: 'a1f' },
    { date: '2026-12-26', competition: 'a1f' },
    { date: '2026-12-25', competition: 'a1f' },
    { date: '2026-12-29', competition: 'a1f', restingTeam: 'Riposo' },
    { date: '2026-12-29', competition: 'bm' },
  );
  assert.deepEqual(getUpcomingMatchDates(matches, ['a1f'], '2026-12-26'), [
    '2026-12-27', '2026-12-28', '2026-12-30', '2026-12-31', '2027-01-02',
  ]);
  assert.deepEqual(getUpcomingMatchDates(matches, ['bm'], '2026-12-26'), ['2026-12-29']);
  assert.deepEqual(getUpcomingMatchDates(matches, [], '2026-12-26'), []);
  assert.deepEqual(getUpcomingMatchDates(matches, ['a1f'], '2027-01-03'), []);
});
