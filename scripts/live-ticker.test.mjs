import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('renders live teams, set scores and an empty state', async () => {
  const server = await createServer({ configFile: false, server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const { LiveTicker } = await server.ssrLoadModule('/src/LiveTicker.tsx');
    const score = {
      status: 'live', homeSets: 2, awaySets: 1, updatedAt: '2026-12-27T18:00:00Z',
      currentSet: { number: 4, homePoints: 18, awayPoints: 16 },
    };
    const markup = renderToStaticMarkup(createElement(LiveTicker, {
      matches: [{ id: 'one', home: 'Squadra A', away: 'Squadra B', competition: 'A1', score }],
      onSelect() {},
    }));
    assert.match(markup, /Squadra A - Squadra B/);
    assert.match(markup, /2 - 1/);
    assert.match(markup, /set 4: 18-16/);
    assert.match(markup, /motion-safe:animate-pulse/);
    assert.match(renderToStaticMarkup(createElement(LiveTicker, { matches: [], onSelect() {} })), /Nessuna gara in diretta rilevata/);
  } finally {
    await server.close();
  }
});
