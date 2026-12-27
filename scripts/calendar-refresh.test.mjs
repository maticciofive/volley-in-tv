import assert from 'node:assert/strict';
import { test } from 'node:test';
import { scheduleCalendarRefresh } from '../src/calendar-refresh.ts';

test('refreshes an open calendar every 15 minutes and when returning to the tab', t => {
  t.mock.timers.enable({ apis: ['setInterval'] });
  const target = new EventTarget();
  target.visibilityState = 'visible';
  let calls = 0;
  const stop = scheduleCalendarRefresh(() => { calls++; }, target);
  t.mock.timers.tick(14 * 60 * 1000);
  assert.equal(calls, 0);
  t.mock.timers.tick(60 * 1000);
  assert.equal(calls, 1);
  target.visibilityState = 'hidden';
  t.mock.timers.tick(15 * 60 * 1000);
  target.dispatchEvent(new Event('visibilitychange'));
  assert.equal(calls, 1);
  target.visibilityState = 'visible';
  target.dispatchEvent(new Event('visibilitychange'));
  assert.equal(calls, 2);
  stop();
  t.mock.timers.tick(15 * 60 * 1000);
  target.dispatchEvent(new Event('visibilitychange'));
  assert.equal(calls, 2);
});
