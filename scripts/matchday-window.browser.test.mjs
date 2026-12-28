import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getRomeLocalDateTime, isMatchdayControlActive } from '../src/matchday-window.ts';

const matches = [
  { date: '2026-12-28', time: '18:00' },
  { date: '2026-12-28', time: '21:30' },
];

test('browser result controls use Rome time and the scheduled matchday window', () => {
  assert.equal(getRomeLocalDateTime(Date.parse('2026-12-28T16:44:00Z')), '2026-12-28T17:44');
  assert.equal(isMatchdayControlActive(matches, Date.parse('2026-12-28T16:44:00Z')), false);
  assert.equal(isMatchdayControlActive(matches, Date.parse('2026-12-28T16:45:00Z')), true);
  assert.equal(isMatchdayControlActive(matches, Date.parse('2026-12-28T21:29:00Z')), true);
  assert.equal(isMatchdayControlActive(matches, Date.parse('2026-12-28T23:31:00Z')), false);
});
