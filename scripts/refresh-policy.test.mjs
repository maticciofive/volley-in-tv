import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BACKUP_SCHEDULE, CALENDAR_RETRY_COOLDOWN_MS, INTERVAL_SCHEDULE, shouldRefreshFeed,
} from './refresh-policy.mjs';

test('only skips a backup when the published feed is recent', () => {
  const now = Date.parse('2026-12-27T08:17:00Z');
  assert.equal(shouldRefreshFeed(BACKUP_SCHEDULE, '2026-12-27T07:53:00Z', now), false);
  assert.equal(shouldRefreshFeed(BACKUP_SCHEDULE, '2026-12-27T07:17:00Z', now), false);
  assert.equal(shouldRefreshFeed(BACKUP_SCHEDULE, '2026-12-27T07:16:00Z', now), true);
  assert.equal(shouldRefreshFeed(BACKUP_SCHEDULE, '2026-12-27T08:18:00Z', now), true);
  assert.equal(shouldRefreshFeed(BACKUP_SCHEDULE, undefined, now), true);
  assert.equal(shouldRefreshFeed(BACKUP_SCHEDULE, 'invalid', now), true);
  assert.equal(shouldRefreshFeed(BACKUP_SCHEDULE, 2026, now), true);
  assert.equal(shouldRefreshFeed('53 8,12,16,20 * * *', '2026-12-27T08:16:00Z', now), true);
  assert.equal(shouldRefreshFeed('', '2026-12-27T08:16:00Z', now), true);
});

test('retries calendar refreshes on the regular schedule when the feed is stale', () => {
  const now = Date.parse('2026-12-27T08:17:00Z');
  assert.equal(shouldRefreshFeed(INTERVAL_SCHEDULE, '2026-12-27T07:53:00Z', now), false);
  assert.equal(shouldRefreshFeed(INTERVAL_SCHEDULE, '2026-12-27T07:16:00Z', now), true);
  assert.equal(shouldRefreshFeed(INTERVAL_SCHEDULE, undefined, now), true);
});

test('backs off after a failed calendar attempt instead of fetching every interval', () => {
  const now = Date.parse('2026-12-27T08:17:00Z');
  const recentAttempt = new Date(now - 15 * 60 * 1000).toISOString();
  const expiredAttempt = new Date(now - CALENDAR_RETRY_COOLDOWN_MS).toISOString();
  assert.equal(shouldRefreshFeed(INTERVAL_SCHEDULE, '2026-12-26T08:00:00Z', now, recentAttempt), false);
  assert.equal(shouldRefreshFeed(INTERVAL_SCHEDULE, '2026-12-26T08:00:00Z', now, expiredAttempt), true);
  assert.equal(shouldRefreshFeed('workflow_dispatch', '2026-12-26T08:00:00Z', now, recentAttempt), true);
});
