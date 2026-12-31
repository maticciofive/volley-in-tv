import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { serializeFeed } from './feed-file.mjs';
import { loadVerifiedFeed, MAX_FEED_CHARACTERS } from '../src/feed-loader.ts';
import { getTeamSnapshot, saveTeamSnapshots, SNAPSHOT_DAYS_AHEAD } from '../src/team-snapshots.ts';

const isFeed = data => Array.isArray(data.matches);

function serve(t, feed, { pagesAvailable = true, lightAvailable = true } = {}) {
  const rawText = serializeFeed(feed);
  const revision = createHash('sha256').update(rawText).digest('hex').slice(0, 16);
  const requests = [];
  const originalWindow = globalThis.window;
  globalThis.window = { location: { href: 'http://localhost/' }, setTimeout: (run, delay) => setTimeout(run, delay < 5000 ? 0 : delay), clearTimeout };
  t.after(() => { globalThis.window = originalWindow; });
  t.mock.method(globalThis, 'fetch', async url => {
    requests.push(url);
    if (url.includes('api.github.com') || (!pagesAvailable && url.startsWith('http://localhost')) ||
        (!lightAvailable && url.includes('/calendar'))) {
      return new Response('', { status: 404 });
    }
    const body = url.endsWith('-manifest.json')
      ? JSON.stringify({ revision, generatedAt: feed.generatedAt, matches: feed.matches.length }) : rawText;
    return new Response(body, { headers: { 'content-type': 'application/json' } });
  });
  return { rawText, revision, requests };
}

test('loads the real season feed with frozen team conditions within the bounded payload size', async t => {
  const feed = JSON.parse(await readFile(new URL('../public/matches.json', import.meta.url), 'utf8'));
  const matches = saveTeamSnapshots(feed.matches, feed.matches, new Date(feed.generatedAt), feed.standings,
    { daysAhead: SNAPSHOT_DAYS_AHEAD });
  for (const match of matches) {
    if (match.teamSnapshot) assert.ok(getTeamSnapshot(match), match.id);
  }
  const { rawText, revision, requests } = serve(t, { ...feed, matches });
  assert.ok(rawText.length <= MAX_FEED_CHARACTERS);
  assert.deepEqual(JSON.parse(rawText), JSON.parse(JSON.stringify({ ...feed, matches })));
  const loaded = await loadVerifiedFeed('/', isFeed);
  assert.equal(loaded.revision, revision);
  assert.equal(loaded.data.matches.length, matches.length);
  assert.equal(requests.some(url => url.includes('api.github.com')), false);
});

const smallFeed = { generatedAt: '2026-12-29T09:00:00Z', matches: [{ id: 'one' }], standings: [] };

test('does not download the calendar again when the cached revision is current', async t => {
  const { revision, requests } = serve(t, smallFeed);
  assert.equal(await loadVerifiedFeed('/', isFeed, { cachedRevision: revision }), undefined);
  assert.deepEqual(requests, ['http://localhost/calendar-manifest.json']);
  assert.equal((await loadVerifiedFeed('/', isFeed, { cachedRevision: 'old' })).revision, revision);
});

test('falls back to the published branch when GitHub Pages is unavailable', async t => {
  serve(t, smallFeed, { pagesAvailable: false });
  const loaded = await loadVerifiedFeed('/', isFeed);
  assert.equal(loaded.source, 'GitHub raw');
});

test('uses the light calendar first and the full one when it is missing', async t => {
  const { requests } = serve(t, smallFeed, { lightAvailable: false });
  const loaded = await loadVerifiedFeed('/', isFeed);
  assert.equal(loaded.source, 'GitHub Pages');
  assert.deepEqual(requests, ['http://localhost/calendar-manifest.json',
    'http://localhost/feed-manifest.json', 'http://localhost/matches.json']);
});
