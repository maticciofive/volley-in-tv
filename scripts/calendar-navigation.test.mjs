import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateDateRange, getCalendarCounts, getCalendarWeekStarts, getWeekStartForDate, isCalendarDate } from '../src/calendar-navigation.ts';

test('groups continuous Monday-Sunday weeks across the new year', () => {
  assert.equal(getWeekStartForDate('2027-01-03'), '2026-12-28');
  assert.deepEqual(generateDateRange('2026-12-28', 7), [
    '2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31',
    '2027-01-01', '2027-01-02', '2027-01-03',
  ]);
  assert.deepEqual(getCalendarWeekStarts('2026-12-28', ['2027-01-05', '2026-12-25']), [
    '2026-12-14', '2026-12-21', '2026-12-28', '2027-01-04', '2027-01-11',
  ]);
});

test('includes the selected week and bounds dates far outside the feed', () => {
  const weeks = getCalendarWeekStarts('2040-01-02', ['2026-01-01', '2027-12-31']);
  assert.ok(weeks.includes('2040-01-02'));
  assert.ok(weeks.length <= 105);
  assert.equal(weeks[weeks.length - 1], '2040-01-09');
});

test('counts games and rest days independently for every date', () => {
  const counts = getCalendarCounts([
    { date: '2026-12-28' }, { date: '2026-12-28' },
    { date: '2026-12-28', restingTeam: 'Riposo' }, { date: '2027-01-03' },
  ]);
  assert.deepEqual(counts.get('2026-12-28'), { games: 2, rests: 1 });
  assert.deepEqual(counts.get('2027-01-03'), { games: 1, rests: 0 });
});

test('handles invalid dates and the limits of the date input', () => {
  assert.equal(isCalendarDate('2027-02-29'), false);
  assert.equal(isCalendarDate('0000-01-01'), false);
  assert.equal(isCalendarDate('0001-01-01'), true);
  assert.throws(() => getCalendarWeekStarts('2026-12-28', ['2026-99-99']), /non valide/);
  assert.deepEqual(getCalendarWeekStarts('0001-01-01', []), ['0001-01-01', '0001-01-08']);
  assert.deepEqual(getCalendarWeekStarts('9999-12-27', []), ['9999-12-20', '9999-12-27']);
  assert.deepEqual(generateDateRange('9999-12-27', 7), [
    '9999-12-27', '9999-12-28', '9999-12-29', '9999-12-30', '9999-12-31',
  ]);
});
