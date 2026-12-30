import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyDiscoveredHighlights } from './update-highlights.mjs';

test('adds discovered highlights and removes expired or no-longer-discovered highlights from unfinished matches', () => {
  const now = new Date('2026-12-27T22:00:00Z');
  const match = {
    id: 'match-1',
    competition: 'a1f',
    result: { homeSets: 3, awaySets: 1 },
  };
  const highlight = {
    id: 'highlight12',
    channel: 'Lega Volley',
    sourceUrl: 'https://www.youtube.com/@legavolleyfemminile',
    checkedAt: '2026-12-27T21:00:00Z',
  };
  const discovered = new Map([[match.id, [highlight]]]);
  assert.deepEqual(applyDiscoveredHighlights([match], discovered, now)[0].youtubeHighlights, [highlight]);

  const old = { ...highlight, checkedAt: '2026-12-26T21:00:00Z' };
  const staleMatch = { ...match, youtubeHighlights: [old] };
  assert.equal(applyDiscoveredHighlights([staleMatch], new Map(), now)[0].youtubeHighlights, undefined);
  assert.deepEqual(applyDiscoveredHighlights([{ ...match, result: undefined, youtubeHighlights: [old] }],
    new Map(), now)[0], { ...match, result: undefined });
});

test('keeps links from unavailable channels while the other channels keep updating', () => {
  const now = new Date('2026-12-27T22:00:00Z');
  const url = 'https://www.youtube.com/@club';
  const link = (id, sourceUrl, checkedAt) => ({ id, channel: 'Canale', sourceUrl, checkedAt });
  const match = (id, highlight) => ({ id, competition: 'bm', result: { homeSets: 3, awaySets: 1 },
    ...(highlight && { youtubeHighlights: [highlight] }) });
  const kept = match('kept', link('clubvideo01', url, '2026-12-22T21:00:00Z'));
  const expired = match('expired', link('clubvideo02', url, '2026-12-19T21:00:00Z'));
  const removed = match('removed', link('othervideo1', 'https://www.youtube.com/@other', '2026-12-22T21:00:00Z'));
  const fresh = link('newvideo001', 'https://www.youtube.com/@legavolley', now.toISOString());
  const result = applyDiscoveredHighlights([kept, expired, removed, match('new')],
    new Map([['new', [fresh]]]), now, new Set([url]));
  assert.equal(result[0], kept);
  assert.equal(result[1].youtubeHighlights, undefined);
  assert.equal(result[2].youtubeHighlights, undefined);
  assert.deepEqual(result[3].youtubeHighlights, [fresh]);
});
