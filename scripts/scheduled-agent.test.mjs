import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createOperationPlan } from './scheduled-agent.mjs';

test('plans live and highlight checks only inside a matchday window', () => {
  const matches = [{ date: '2026-12-28', time: '18:00' }];
  const now = new Date('2026-12-28T16:45:00Z');
  const plan = createOperationPlan('*/15 * * * *', matches, now);
  assert.equal(plan.matchday, true);
  assert.deepEqual(plan.tasks.map(task => task.name), ['live-results', 'worker-routes', 'highlights', 'validate-feed']);
});

test('plans no live checks outside the matchday window', () => {
  const matches = [{ date: '2026-12-28', time: '18:00' }];
  const now = new Date('2026-12-28T15:00:00Z');
  const plan = createOperationPlan('*/15 * * * *', matches, now);
  assert.equal(plan.matchday, false);
  assert.deepEqual(plan.tasks.map(task => task.name), ['highlights', 'validate-feed']);
});

test('adds a calendar refresh to maintenance and manual plans', () => {
  const matches = [{ date: '2026-12-28', time: '18:00' }];
  const plan = createOperationPlan('17 9,21 * * *', matches, new Date('2026-12-28T08:00:00Z'));
  assert.equal(plan.tasks[0].name, 'calendar');
  assert.equal(plan.tasks.at(-1).name, 'validate-feed');
});
