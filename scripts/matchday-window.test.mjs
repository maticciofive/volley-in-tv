import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getMatchdayWindow } from './matchday-window.mjs';

const matches = [
  { date: '2026-12-28', time: '18:00' },
  { date: '2026-12-28', time: '21:30' },
  { date: '2026-12-28', time: '18:30', restingTeam: 'Riposo' },
  { date: '2026-12-29', time: '20:00' },
];

test('activates result controls from 15 minutes before the first match', () => {
  assert.equal(getMatchdayWindow(matches, new Date('2026-12-28T16:44:00Z')), undefined);
  assert.ok(getMatchdayWindow(matches, new Date('2026-12-28T16:45:00Z')));
});

test('stays active until four hours after the last scheduled start', () => {
  assert.ok(getMatchdayWindow(matches, new Date('2026-12-28T22:59:00Z')));
  assert.equal(getMatchdayWindow(matches, new Date('2026-12-29T01:31:00Z')), undefined);
});

test('does not activate outside or between match days', () => {
  assert.equal(getMatchdayWindow(matches, new Date('2026-12-29T16:44:00Z')), undefined);
  assert.ok(getMatchdayWindow(matches, new Date('2026-12-29T18:45:00Z')));
});
