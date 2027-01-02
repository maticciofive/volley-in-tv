import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readAppScript } from '../src/app-version.ts';
import { withCacheTimeout } from '../src/feed-cache.ts';

test('recognises the published version from the page', () => {
  assert.equal(readAppScript('<script type="module" crossorigin src="/volley-in-tv/assets/index-AbC1.js"></script>'), '/volley-in-tv/assets/index-AbC1.js');
  assert.equal(readAppScript('<html></html>'), undefined);
});

test('does not wait forever for a blocked device archive', async () => {
  await assert.rejects(withCacheTimeout(new Promise(() => {}), 10), /non disponibile/);
  assert.equal(await withCacheTimeout(Promise.resolve(1), 10), 1);
});
