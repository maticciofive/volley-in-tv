import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('renders the approved match summary closed with live, results and forecast columns', async () => {
  const server = await createServer({ configFile: false, server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const { MatchSummary } = await server.ssrLoadModule('/src/MatchSummary.tsx');
    const markup = renderToStaticMarkup(createElement(MatchSummary, {
      matches: [{
        id: 'live-1',
        date: '2026-12-28',
        time: '20:30',
        home: 'Conegliano',
        away: 'Novara',
        competition: 'A1 Femminile',
        descriptor: 'Girone Unico',
        forecast: '3-1',
        liveScore: {
          status: 'live',
          homeSets: 2,
          awaySets: 1,
          updatedAt: '2026-12-28T18:30:00Z',
          currentSet: { number: 4, homePoints: 18, awayPoints: 16 },
        },
      }],
      onSelect() {},
    }));
    assert.match(markup, /Riepilogo generale/);
    assert.match(markup, /aria-expanded="false"/);
    assert.doesNotMatch(markup, /LIVE/);
  } finally {
    await server.close();
  }
});
