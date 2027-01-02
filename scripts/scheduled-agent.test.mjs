import assert from 'node:assert/strict';
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createOperationPlan, operationStatusChanged, readCommittedFile } from './scheduled-agent.mjs';

test('reads committed feeds larger than the default process buffer for the emergency restore', async t => {
  const directory = await mkdtemp(join(tmpdir(), 'volley-feed-'));
  t.after(() => rm(directory, { recursive: true, force: true }));
  const git = (...args) => execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.com',
    '-c', 'commit.gpgsign=false', ...args], { cwd: directory, stdio: 'ignore' });
  const content = 'x'.repeat(3 * 1024 * 1024);
  await writeFile(join(directory, 'feed.json'), content);
  git('init');
  git('add', 'feed.json');
  git('commit', '-m', 'feed');
  assert.equal(readCommittedFile('feed.json', directory), content);
  assert.equal(readCommittedFile('missing.json', directory), undefined);
});

test('plans live and highlight checks only inside a matchday window', () => {
  const matches = [{ date: '2026-12-28', time: '18:00' }];
  const now = new Date('2026-12-28T16:45:00Z');
  const plan = createOperationPlan('*/15 * * * *', matches, now);
  assert.equal(plan.matchday, true);
  assert.deepEqual(plan.tasks.map(task => task.name), ['live-results', 'worker-routes', 'set-points', 'box-scores', 'highlights', 'validate-feed']);
});

test('plans no live checks outside the matchday window', () => {
  const matches = [{ date: '2026-12-28', time: '18:00' }];
  const now = new Date('2026-12-28T15:00:00Z');
  const plan = createOperationPlan('*/15 * * * *', matches, now);
  assert.equal(plan.matchday, false);
  assert.deepEqual(plan.tasks.map(task => task.name), ['set-points', 'box-scores', 'highlights', 'validate-feed']);
});

test('adds a calendar retry to the regular schedule when the feed is stale', () => {
  const plan = createOperationPlan(
    '*/15 * * * *',
    [],
    new Date('2026-12-28T15:00:00Z'),
    true,
  );
  assert.deepEqual(plan.tasks.map(task => task.name), ['calendar', 'set-points', 'box-scores', 'highlights', 'validate-feed']);
});

test('adds a calendar refresh to maintenance and manual plans', () => {
  const matches = [{ date: '2026-12-28', time: '18:00' }];
  const plan = createOperationPlan('17 9,21 * * *', matches, new Date('2026-12-28T08:00:00Z'));
  assert.equal(plan.tasks[0].name, 'calendar');
  assert.equal(plan.tasks.at(-1).name, 'validate-feed');
});

test('does not mark a skipped calendar retry as a new status change', () => {
  const previous = {
    matchday: false,
    success: true,
    lastCalendarAttemptAt: '2026-12-28T08:00:00.000Z',
    lastCalendarAttemptSuccess: false,
    results: [
      { name: 'calendar', success: false, attempt: 3, output: 'Temporary upstream failure' },
      { name: 'highlights', success: true, attempt: 1, output: 'Updated: 0' },
      { name: 'validate-feed', success: true, attempt: 1, output: 'Valid feed' },
    ],
  };
  const next = {
    ...previous,
    checkedAt: '2026-12-28T08:15:00.000Z',
    results: previous.results.filter(result => result.name !== 'calendar'),
  };
  assert.equal(operationStatusChanged(previous, next), false);
  assert.equal(operationStatusChanged(previous, {
    ...next,
    lastCalendarAttemptAt: '2026-12-28T09:00:00.000Z',
  }), true);
  assert.equal(operationStatusChanged(previous, {
    ...next,
    results: next.results.map(result => result.name === 'highlights'
      ? { ...result, success: false, output: 'HTTP 403' } : result),
  }), true);
});
