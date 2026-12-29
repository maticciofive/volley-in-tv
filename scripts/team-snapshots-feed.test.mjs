import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { loadVerifiedFeed, MAX_FEED_CHARACTERS } from '../src/feed-loader.ts';
import { getTeamSnapshot, saveTeamSnapshots } from '../src/team-snapshots.ts';

test('loads the real season feed with frozen team conditions within the bounded payload size', async t => {
  const feed = JSON.parse(await readFile(new URL('../public/matches.json', import.meta.url), 'utf8'));
  const matches = saveTeamSnapshots(feed.matches, feed.matches, new Date('2026-12-29T09:00:00Z'), feed.standings);
  for (const match of matches) {
    if (match.teamSnapshot) assert.ok(getTeamSnapshot(match), match.id);
  }
  const rawText = JSON.stringify({ ...feed, matches }, null, 2);
  assert.ok(rawText.length > 12_000_000);
  assert.ok(rawText.length <= MAX_FEED_CHARACTERS);
  const revision = createHash('sha256').update(rawText).digest('hex').slice(0, 16);
  const originalWindow = globalThis.window;
  globalThis.window = { location: { href: 'http://localhost/' }, setTimeout, clearTimeout };
  t.after(() => { globalThis.window = originalWindow; });
  t.mock.method(globalThis, 'fetch', async url => {
    if (url.includes('api.github.com')) return new Response('', { status: 404 });
    const body = url.endsWith('feed-manifest.json')
      ? JSON.stringify({ revision, generatedAt: feed.generatedAt, matches: matches.length }) : rawText;
    return new Response(body, { headers: { 'content-type': 'application/json' } });
  });
  const loaded = await loadVerifiedFeed('/', data => Array.isArray(data.matches));
  assert.equal(loaded.revision, revision);
  assert.deepEqual(loaded.data.matches.find(match => match.teamSnapshot)?.teamSnapshot,
    matches.find(match => match.teamSnapshot)?.teamSnapshot);
});
