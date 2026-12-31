import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { applyDetails, areDetailsPending, readDetailRevisions, readMonthDetails } from '../src/feed-details.ts';
import { splitFeed } from './split-feed.mjs';

test('splits the real calendar without losing any saved data', async () => {
  const text = await readFile(new URL('../public/matches.json', import.meta.url), 'utf8');
  const feed = JSON.parse(text);
  const files = splitFeed(feed);
  const light = JSON.parse(files['calendar.json']);
  const manifest = JSON.parse(files['calendar-manifest.json']);
  assert.equal(manifest.matches, feed.matches.length);
  assert.equal(manifest.revision, createHash('sha256').update(files['calendar.json']).digest('hex').slice(0, 16));
  assert.ok(files['calendar.json'].length < text.length / 2);
  const revisions = readDetailRevisions(light.details);
  assert.deepEqual(Object.keys(files).filter(name => name.startsWith('details/')),
    Object.keys(revisions).map(month => `details/${month}.json`));
  const loaded = Object.fromEntries(Object.entries(revisions).map(([month, revision]) =>
    [month, { revision, matches: readMonthDetails(JSON.parse(files[`details/${month}.json`])) }]));
  assert.deepEqual(applyDetails(light.matches, loaded), feed.matches);
});

test('keeps forecasts for the summary and recent cards in the light calendar', () => {
  const day = (id, date) => ({ id, date, forecastSnapshot: { id }, teamSnapshot: { id } });
  const files = splitFeed({ generatedAt: '2026-12-31T10:00:00Z', standings: [], matches: [
    day('oggi', '2026-12-31'), day('riepilogo', '2026-12-18'), day('vecchia', '2026-10-10'), { id: 'nuda', date: '2026-10-10' },
  ] });
  const [today, summary, old] = JSON.parse(files['calendar.json']).matches;
  assert.ok(today.forecastSnapshot && today.teamSnapshot);
  assert.ok(summary.forecastSnapshot && !summary.teamSnapshot);
  assert.deepEqual(old, { id: 'vecchia', date: '2026-10-10' });
  assert.deepEqual(Object.keys(JSON.parse(files['details/2026-10.json'])), ['vecchia']);
});

test('tracks which months are still to download and rejects invalid details', () => {
  const revisions = readDetailRevisions({ '2026-10': 'a'.repeat(16), '../x': 'a'.repeat(16), '2026-11': 'no' });
  assert.deepEqual(revisions, { '2026-10': 'a'.repeat(16) });
  assert.equal(areDetailsPending('2026-10-10', revisions, {}), true);
  assert.equal(areDetailsPending('2026-11-10', revisions, {}), false);
  assert.equal(areDetailsPending('2026-10-10', revisions, { '2026-10': { revision: 'x', matches: {}, failed: true } }), false);
  assert.deepEqual(readMonthDetails({ gara: { forecastSnapshot: { score: 'x' }, teamSnapshot: null } }), { gara: {} });
  assert.throws(() => readMonthDetails([]));
});
