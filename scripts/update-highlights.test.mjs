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
