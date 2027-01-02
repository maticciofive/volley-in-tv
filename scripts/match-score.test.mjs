import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('renders live set scores with motion and keeps the final score green', async () => {
  const server = await createServer({ configFile: false, server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const { MatchScore } = await server.ssrLoadModule('/src/MatchScore.tsx');
    const liveScore = {
      status: 'live', homeSets: 2, awaySets: 1, updatedAt: '2026-12-27T18:00:00Z',
      currentSet: { number: 4, homePoints: 18, awayPoints: 16 },
      setPoints: [{ home: 25, away: 20 }, { home: 22, away: 25 }, { home: 25, away: 21 }],
    };
    const live = renderToStaticMarkup(createElement(MatchScore, { liveScore }));
    assert.match(live, /IN DIRETTA/);
    assert.match(live, /motion-safe:animate-\[live-score-pulse_1\.5s_ease-in-out_infinite\]/);
    assert.match(live, /Set 4: 18 - 16/);
    assert.match(live, /Set: 25-20, 22-25, 25-21/);
    const final = renderToStaticMarkup(createElement(MatchScore, {
      liveScore, result: { homeSets: 3, awaySets: 1, setPoints: [{ home: 25, away: 20 }] },
    }));
    assert.match(final, /bg-green-100/);
    assert.match(final, /Set: 25-20/);
    assert.doesNotMatch(final, /IN DIRETTA|live-score-pulse/);
    const withoutSet = renderToStaticMarkup(createElement(MatchScore, { liveScore: { ...liveScore, currentSet: undefined } }));
    assert.doesNotMatch(withoutSet, /Set \d/);
  } finally {
    await server.close();
  }
});
