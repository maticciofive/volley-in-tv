import assert from 'node:assert/strict';
import { test } from 'node:test';
import { associateLiveScores, readMenEvents } from '../src/live-feed.ts';
import { applyLiveResults } from './live-results.mjs';

const day = '2026-12-29';
const checkedAt = '2026-12-29T20:30:00Z';
const cup = {
  id: 'legavolley-cup-1015-41285', date: day, competition: 'superlega', tournament: 'Coppa Italia SuperLega',
  home: 'Gas Sales Bluenergy Piacenza', away: 'Valsa Group Modena', homeTeamId: '8616', awayTeamId: '7506',
};
const live = competition => readMenEvents([{
  status: 'live', competition, homeTeamId: '6861', awayTeamId: '6867', homeSets: 1, awaySets: 0,
  currentSet: { number: 2, homePoints: 12, awayPoints: 10 },
}], day, checkedAt);

test('shows the live score of Coppa Italia whichever section the league uses', () => {
  for (const section of ['cup', 'superlega']) {
    assert.equal(associateLiveScores([cup], live(section)).get(cup.id).homeSets, 1, section);
  }
});

test('associates cup scores only to the same clubs, date and a cup fixture', () => {
  assert.equal(associateLiveScores([{ ...cup, date: '2026-12-30' }], live('cup')).size, 0);
  assert.equal(associateLiveScores([{ ...cup, homeTeamId: '7506', awayTeamId: '8616' }], live('cup')).size, 0);
  assert.equal(associateLiveScores([{ ...cup, tournament: undefined }], live('cup')).size, 0);
  assert.equal(associateLiveScores([{ ...cup, awayTeamId: 'sconosciuta' }], live('cup')).size, 0);
});

test('saves the final cup result', () => {
  const [match] = applyLiveResults([cup], [{
    source: 'men', date: day, competition: 'cup', homeId: '6861', awayId: '6867', checkedAt,
    result: { homeSets: 3, awaySets: 2 },
  }]);
  assert.deepEqual(match.result, { homeSets: 3, awaySets: 2 });
});
