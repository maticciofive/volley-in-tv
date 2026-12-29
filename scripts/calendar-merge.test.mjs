import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mergeCalendarFromDate } from './calendar-merge.mjs';

test('preserves past matches exactly and refreshes only today and future fixtures', () => {
  const past = {
    id: 'past',
    date: '2026-12-28',
    time: '18:00',
    venue: 'Old venue',
    result: { homeSets: 3, awaySets: 1 },
  };
  const oldFuture = { id: 'future', date: '2026-12-30', time: '18:00', venue: 'Old venue' };
  const updatedPast = { ...past, venue: 'Changed venue', result: undefined };
  const updatedFuture = { ...oldFuture, venue: 'New venue' };
  const addedPast = { id: 'new-past', date: '2026-12-27', time: '17:00' };
  const addedToday = { id: 'today', date: '2026-12-29', time: '17:00' };
  const addedFuture = { id: 'new-future', date: '2026-12-31', time: '18:00' };

  const merged = mergeCalendarFromDate(
    [updatedPast, updatedFuture, addedPast, addedToday, addedFuture],
    [past, oldFuture],
    '2026-12-29',
  );

  assert.equal(merged.find(match => match.id === 'past'), past);
  assert.deepEqual(merged.map(match => match.id), ['past', 'today', 'future', 'new-future']);
  assert.equal(merged.find(match => match.id === 'future').venue, 'New venue');
});

test('removes future fixtures no longer present in the refreshed calendar', () => {
  const past = { id: 'past', date: '2026-12-28', time: '18:00' };
  const removedFuture = { id: 'removed', date: '2026-12-30', time: '18:00' };
  const keptFuture = { id: 'kept', date: '2026-12-31', time: '18:00' };
  const merged = mergeCalendarFromDate([keptFuture], [past, removedFuture], '2026-12-29');

  assert.deepEqual(merged, [past, keptFuture]);
});

test('seeds the full calendar when there is no previous season feed', () => {
  const past = { id: 'past', date: '2026-12-28', time: '18:00' };
  const future = { id: 'future', date: '2026-12-30', time: '18:00' };

  assert.deepEqual(mergeCalendarFromDate([future, past], [], '2026-12-29'), [past, future]);
});
