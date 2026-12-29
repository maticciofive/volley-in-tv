import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getCurrentLiveScore, getLiveMatches, getOfficialLiveScoreUrl, isLiveScore } from '../src/live-score.ts';

const match = { competition: 'superlega', date: '2026-12-27', time: '18:00' };

test('links to official live scores from the scheduled start on the same day', () => {
  assert.equal(getOfficialLiveScoreUrl(match, '2026-12-27T17:59'), undefined);
  assert.equal(getOfficialLiveScoreUrl(match, '2026-12-27T18:00'), 'https://www.legavolley.it/livescore/');
  assert.equal(getOfficialLiveScoreUrl(match, '2026-12-27T23:59'), 'https://www.legavolley.it/livescore/');
  assert.equal(getOfficialLiveScoreUrl(match, '2026-12-28T00:01'), undefined);
  assert.equal(getOfficialLiveScoreUrl({ ...match, time: 'da definire' }, '2026-12-27T18:00'), undefined);
  assert.equal(getOfficialLiveScoreUrl({ ...match, time: '25:00' }, '2026-12-27T18:00'), undefined);
  assert.equal(getOfficialLiveScoreUrl({ ...match, result: { homeSets: 3, awaySets: 1 } }, '2026-12-27T18:00'), undefined);
  assert.equal(getOfficialLiveScoreUrl({ ...match, restingTeam: 'Riposo' }, '2026-12-27T18:00'), undefined);
  assert.equal(getOfficialLiveScoreUrl(match, 'invalid'), undefined);
});

test('selects the appropriate public source and excludes unverified tournaments', () => {
  const now = '2026-12-27T18:00';
  assert.match(getOfficialLiveScoreUrl({ ...match, competition: 'a2m' }, now), /^https:\/\/www\.legavolley\.it\/livescore\//);
  assert.equal(getOfficialLiveScoreUrl({ ...match, competition: 'a1f' }, now), 'https://www.legavolleyfemminile.it/livescore/');
  assert.equal(getOfficialLiveScoreUrl({ ...match, competition: 'a2f' }, now), 'https://www.legavolleyfemminile.it/livescore/');
  assert.equal(getOfficialLiveScoreUrl({ ...match, competition: 'a3f' }, now), 'https://www.federvolley.it/livescore-a3-femminile');
  assert.equal(getOfficialLiveScoreUrl({ ...match, competition: 'bm' }, now), 'https://www.federvolley.it/livescore-serieb');
  assert.equal(getOfficialLiveScoreUrl({ ...match, competition: 'b1f' }, now), 'https://www.federvolley.it/livescore-serieb');
  assert.equal(getOfficialLiveScoreUrl({ ...match, competition: 'b2f' }, now), 'https://www.federvolley.it/livescore-serieb');
  assert.equal(getOfficialLiveScoreUrl({ ...match, tournament: 'Coppa Italia SuperLega' }, now), undefined);
  assert.equal(getOfficialLiveScoreUrl({ ...match, tournament: 'CEV Champions League 2027 | Men' }, now), undefined);
  assert.equal(getOfficialLiveScoreUrl({ ...match, competition: 'bm', tournament: 'Coppa Italia B Maschile' }, now), undefined);
  assert.equal(getOfficialLiveScoreUrl({ ...match, competition: 'unknown' }, now), undefined);
});

test('only displays fresh live scores and keeps final results separate', () => {
  const liveScore = {
    status: 'live', homeSets: 2, awaySets: 1, updatedAt: '2026-12-27T18:00:00.000Z',
    currentSet: { number: 4, homePoints: 18, awayPoints: 16 },
  };
  const now = Date.parse('2026-12-27T18:15:00Z');
  assert.deepEqual(getCurrentLiveScore({ ...match, liveScore }, now), liveScore);
  assert.equal(getCurrentLiveScore({ ...match, liveScore }, now + 1), undefined);
  assert.equal(getCurrentLiveScore({ ...match, liveScore }, Date.parse('2026-12-27T17:59:59Z')), liveScore);
  assert.equal(getCurrentLiveScore({ ...match, liveScore }, Date.parse('2026-12-27T17:59:44Z')), undefined);
  assert.equal(getCurrentLiveScore({ ...match, liveScore, result: { homeSets: 3, awaySets: 1 } }, now), undefined);
  assert.equal(getCurrentLiveScore({ ...match, liveScore, restingTeam: 'Riposo' }, now), undefined);
  assert.equal(isLiveScore({ ...liveScore, currentSet: undefined }), true);
  for (const invalid of [
    { ...liveScore, status: 'finished' },
    { ...liveScore, homeSets: 3, awaySets: 3 },
    { ...liveScore, updatedAt: 'invalid' },
    { ...liveScore, currentSet: { number: 4, homePoints: -1, awayPoints: 16 } },
    { ...liveScore, currentSet: { number: 6, homePoints: 18, awayPoints: 16 } },
    { ...liveScore, setPoints: [{ home: 25, away: 20 }] },
    { ...liveScore, setPoints: [{ home: 25, away: 20 }, { home: 25, away: 20 }, { home: 25, away: 20 }] },
  ]) assert.equal(isLiveScore(invalid), false);
  assert.equal(isLiveScore({ ...liveScore, setPoints: [
    { home: 25, away: 20 }, { home: 22, away: 25 }, { home: 25, away: 21 },
  ] }), true);
});

test('selects only current live matches and prefers the latest live feed over stored data', () => {
  const now = Date.parse('2026-12-27T18:10:00Z');
  const stored = { status: 'live', homeSets: 0, awaySets: 0, updatedAt: '2026-12-27T18:00:00Z' };
  const updated = { ...stored, homeSets: 1, updatedAt: '2026-12-27T18:09:00Z' };
  const matches = [
    { ...match, id: 'one', liveScore: stored },
    { ...match, id: 'two', liveScore: { ...stored, updatedAt: '2026-12-27T17:00:00Z' } },
    { ...match, id: 'three', liveScore: stored, result: { homeSets: 3, awaySets: 0 } },
    { ...match, id: 'four', liveScore: stored, restingTeam: 'Riposo' },
    { ...match, id: 'five', liveScore: stored },
  ];
  assert.deepEqual(getLiveMatches(matches, new Map([['one', updated]]), now), [
    { match: matches[0], score: updated },
    { match: matches[4], score: stored },
  ]);
});
