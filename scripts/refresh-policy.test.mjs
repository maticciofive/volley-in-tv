import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BACKUP_SCHEDULE, shouldRefreshFeed } from './refresh-policy.mjs';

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
