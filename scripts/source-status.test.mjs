import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createSourceTracker } from './source-status.mjs';

test('records fresh data and preserves the previous successful time on repeated failures', async t => {
  t.mock.method(console, 'warn', () => {});
  const previous = {
    generatedAt: '2026-12-01T10:00:00.000Z',
    sourceStatus: { failed: { updatedAt: '2026-11-30T10:00:00.000Z', stale: true, label: 'Fonte' } },
  };
  const tracker = createSourceTracker(previous);
  assert.deepEqual(await tracker.load('ok', 'Fonte valida', async () => [2], [1]), [2]);
  assert.equal(tracker.statuses.ok.stale, false);
  assert.deepEqual(await tracker.load('failed', 'Fonte', async () => { throw new Error('403'); }, [1]), [1]);
  assert.deepEqual(tracker.statuses.failed, {
    label: 'Fonte', updatedAt: '2026-11-30T10:00:00.000Z', stale: true,
  });
});

test('fails explicitly when no previous data can be used', async () => {
  const tracker = createSourceTracker(undefined);
  await assert.rejects(tracker.load('missing', 'Fonte', async () => { throw new Error('403'); }, undefined), /403/);
});
