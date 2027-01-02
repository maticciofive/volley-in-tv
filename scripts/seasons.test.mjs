import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { matchesOfSeason, readSeasons, seasonLabel, seasonOf } from '../src/seasons.ts';
import { archiveSeason, listArchivedSeasons } from './season-archive.mjs';
import { createSourceTracker } from './source-status.mjs';
import { splitFeed } from './split-feed.mjs';

test('assigns matches to the sports year running from August to July', () => {
  assert.equal(seasonOf('2026-08-01'), 2026);
  assert.equal(seasonOf('2027-07-31'), 2026);
  assert.equal(seasonLabel(2026), '2026/27');
  assert.equal(seasonLabel(2099), '2099/00');
  assert.deepEqual(matchesOfSeason([{ date: '2026-05-10' }, { date: '2026-10-10' }, { date: '2027-05-10' }], 2026),
    [{ date: '2026-10-10' }, { date: '2027-05-10' }]);
  assert.deepEqual(readSeasons([2026, 'x', 2027], 2028), [2028, 2027, 2026]);
  assert.deepEqual(readSeasons(undefined, 2026), [2026]);
});

test('archives the concluded season with its own manifest', async t => {
  const folder = `${await mkdtemp(join(tmpdir(), 'stagioni-'))}/`;
  t.after(() => rm(folder, { recursive: true, force: true }));
  assert.deepEqual(await listArchivedSeasons(folder), []);
  const content = JSON.stringify({ season: 2026, generatedAt: '2027-07-31T10:00:00Z', matches: [{ id: 'a' }] });
  await archiveSeason(folder, 2026, content);
  assert.deepEqual(await listArchivedSeasons(folder), [2026]);
  assert.equal(await readFile(`${folder}seasons/2026/matches.json`, 'utf8'), content);
  assert.equal(JSON.parse(await readFile(`${folder}seasons/2026/feed-manifest.json`, 'utf8')).matches, 1);
  await assert.rejects(archiveSeason(folder, undefined, content));
});

test('a new season starts even when some calendars are not published yet', async t => {
  t.mock.method(console, 'warn', () => {});
  const missing = async () => { throw new Error('HTTP 404'); };
  const tracker = createSourceTracker(undefined, { allowMissing: true });
  assert.deepEqual(await tracker.load('b', 'Calendario B', missing, undefined), []);
  assert.equal(await tracker.load('c', 'Classifica B', missing, undefined, null), null);
  assert.match(tracker.statuses.b.label, /non ancora pubblicato/);
  await assert.rejects(createSourceTracker(undefined).load('b', 'Calendario B', missing, undefined));
});

test('lists the available seasons in the light calendar', () => {
  const light = JSON.parse(splitFeed({ generatedAt: '2027-09-01T10:00:00Z', season: 2027, standings: [], matches: [] },
    { seasons: [2026, 2027] })['calendar.json']);
  assert.deepEqual(readSeasons(light.seasons, light.season), [2027, 2026]);
});
