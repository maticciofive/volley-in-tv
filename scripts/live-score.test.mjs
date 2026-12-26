import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getOfficialLiveScoreUrl } from '../src/live-score.ts';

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
  assert.match(getOfficialLiveScoreUrl({ ...match, competition: 'a2f' }, now), /legavolleyfemminile\.it\/MobileRisultatiOnline\.asp\?id=2$/);
  assert.equal(getOfficialLiveScoreUrl({ ...match, competition: 'a3f' }, now), 'https://a3live.federvolley.it/');
  assert.equal(getOfficialLiveScoreUrl({ ...match, competition: 'bm' }, now), 'https://www.federvolley.it/livescore-serieb');
  assert.equal(getOfficialLiveScoreUrl({ ...match, competition: 'b1f' }, now), 'https://www.federvolley.it/livescore-serieb');
  assert.equal(getOfficialLiveScoreUrl({ ...match, competition: 'b2f' }, now), 'https://www.federvolley.it/livescore-serieb');
  assert.equal(getOfficialLiveScoreUrl({ ...match, tournament: 'Coppa Italia SuperLega' }, now), undefined);
  assert.equal(getOfficialLiveScoreUrl({ ...match, tournament: 'CEV Champions League 2027 | Men' }, now), undefined);
  assert.equal(getOfficialLiveScoreUrl({ ...match, competition: 'bm', tournament: 'Coppa Italia B Maschile' }, now), undefined);
  assert.equal(getOfficialLiveScoreUrl({ ...match, competition: 'unknown' }, now), undefined);
});
