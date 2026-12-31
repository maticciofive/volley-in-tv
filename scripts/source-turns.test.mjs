import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createLimitedFetch, orderByTurn } from './source-turns.mjs';

test('makes few spaced requests per run', async () => {
  const pauses = [];
  const source = createLimitedFetch(async url => url, { max: 2, sleep: async ms => { pauses.push(ms); } });
  assert.equal(await source.fetch('a'), 'a');
  assert.equal(await source.fetch('b'), 'b');
  await assert.rejects(source.fetch('c'), /turno/);
  assert.deepEqual([pauses, source.answered], [[3000], 2]);
});

test('stops when the site asks or does not answer, but not for one broken page', async () => {
  for (const [status, calls] of [[429, 1], [undefined, 1], [500, 2]]) {
    let count = 0;
    const source = createLimitedFetch(async () => { count++; throw Object.assign(new Error('no'), { status }); }, { sleep: async () => {} });
    await assert.rejects(source.fetch('a'));
    await assert.rejects(source.fetch('b'));
    assert.equal(count, calls);
    assert.equal(source.answered, status === 500 ? 2 : 0);
  }
});

test('gives every group its turn', () => {
  const groups = Array.from({ length: 22 }, (_, index) => `g${index}`);
  const statuses = {};
  const seen = new Set();
  for (let run = 0; run < 11; run++) {
    for (const group of orderByTurn(groups, item => item, statuses).slice(0, 2)) {
      seen.add(group);
      statuses[group] = { updatedAt: '2026-12-27T00:00:00Z', attemptedAt: new Date(Date.UTC(2027, 0, 1, run)).toISOString() };
    }
  }
  assert.equal(seen.size, 22);
});
