import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('renders live teams, set scores and an empty state', async () => {
  const server = await createServer({ configFile: false, server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const { getLiveCompetitionLabel, LiveTicker, LiveMatchCards, toggleTickerCategory } = await server.ssrLoadModule('/src/LiveTicker.tsx');
    assert.equal(getLiveCompetitionLabel('SuperLega'), 'SuperLega');
    assert.equal(getLiveCompetitionLabel('SuperLega', 'Coppa Italia SuperLega'), 'Coppa Italia SuperLega');
    assert.equal(getLiveCompetitionLabel('SuperLega', 'CEV Champions League 2027 | Men'), 'CEV Champions League');
    const score = {
      status: 'live', homeSets: 2, awaySets: 1, updatedAt: '2026-12-27T18:00:00Z',
      currentSet: { number: 4, homePoints: 18, awayPoints: 16 },
    };
    const markup = renderToStaticMarkup(createElement(LiveTicker, {
      matches: [
        { id: 'one', home: 'Squadra A', away: 'Squadra B', competition: 'A1', bgColor: 'bg-pink-50', borderColor: 'border-pink-200', color: 'text-pink-700', score },
        { id: 'two', home: 'Squadra C', away: 'Squadra D', competition: 'A3', bgColor: 'bg-violet-50', borderColor: 'border-violet-200', color: 'text-violet-700', score },
      ],
      onSelect() {},
    }));
    assert.match(markup, /<span class="font-semibold uppercase">Squadra A - Squadra B<\/span>/);
    assert.match(markup, /class="live-ticker-match[^"]*border-pink-200 bg-pink-50[^"]*"[^>]*><span[^>]*>Squadra A - Squadra B/);
    assert.match(markup, /class="live-ticker-match[^"]*border-violet-200 bg-violet-50[^"]*"[^>]*><span[^>]*>Squadra C - Squadra D/);
    assert.match(markup, /2 - 1/);
    assert.match(markup, /set 4: 18-16/);
    assert.match(markup, /motion-safe:animate-pulse/);
    assert.match(markup, /aria-label="Categorie nel ticker"/);
    assert.equal((markup.match(/Squadra A - Squadra B/g) ?? []).length, 2);
    assert.match(markup, /aria-pressed="true"[^>]*>Tutte<\/button>/);
    assert.match(markup, /aria-pressed="true"[^>]*>A1<\/button>/);
    assert.match(markup, /aria-pressed="true"[^>]*class="[^"]*border-pink-200 bg-pink-50 text-pink-700"[^>]*>A1<\/button>/);
    assert.match(markup, /aria-pressed="true"[^>]*class="[^"]*border-violet-200 bg-violet-50 text-violet-700"[^>]*>A3<\/button>/);
    const categories = ['A1', 'A2', 'A3'];
    assert.deepEqual(toggleTickerCategory(null, 'A1', categories), ['A1']);
    assert.deepEqual(toggleTickerCategory(['A1'], 'A2', categories), ['A1', 'A2']);
    assert.deepEqual(toggleTickerCategory(['A1', 'A2'], 'A1', categories), ['A2']);
    assert.equal(toggleTickerCategory(['A2'], 'A2', categories), null);
    assert.equal(toggleTickerCategory(['A1', 'A2'], 'A3', categories), null);
    assert.deepEqual(toggleTickerCategory(['A1'], 'A3', ['A2', 'A3']), ['A3']);
    // Le due copie del ticker stanno sulla stessa riga, dentro il contenuto che scorre.
    const content = markup.slice(markup.indexOf('live-ticker-content'));
    const between = content.slice(content.indexOf('live-ticker-cycle'), content.lastIndexOf('live-ticker-cycle'));
    assert.equal((between.match(/<\/div>/g) ?? []).length, 1);
    const cards = renderToStaticMarkup(createElement(LiveMatchCards, {
      matches: [
        { id: 'one', home: 'Squadra A', away: 'Squadra B', competition: 'A1', group: 'U', bgColor: 'bg-pink-50', borderColor: 'border-pink-200', color: 'text-pink-700', score },
      ],
      onSelect() {},
    }));
    assert.match(cards, /A1/);
    assert.match(cards, />SA<\/span>/);
    assert.match(cards, />SB<\/span>/);
    assert.match(cards, /In diretta/);
    assert.match(cards, />18-16<\/span>/);
    assert.match(cards, /Set 4/);
    const empty = renderToStaticMarkup(createElement(LiveTicker, { matches: [], onSelect() {} }));
    assert.match(empty, /Nessuna gara in diretta rilevata/);
    assert.doesNotMatch(empty, /Categorie nel ticker/);
  } finally {
    await server.close();
  }
});

test('keeps the live cards outside the fixed menu', async () => {
  const { readFile } = await import('node:fs/promises');
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const start = app.indexOf('<nav ref={menuRef}');
  const menu = app.slice(start, app.indexOf('</nav>', start));
  assert.ok(start > 0);
  assert.match(menu, /<LiveTicker /);
  assert.doesNotMatch(menu, /<LiveMatchCards /);
  assert.ok(app.indexOf('<LiveMatchCards ') > app.indexOf('id="favorite-teams-heading"'));
});

test('lets the top of the menu scroll away on small screens', async () => {
  const { readFile } = await import('node:fs/promises');
  const css = await readFile(new URL('../src/index.css', import.meta.url), 'utf8');
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.match(css, /@media \(max-width: 639px\)[^}]*\.calendar-menu \{\s*top: calc\(-1 \* var\(--menu-top-height/);
  const top = app.slice(app.indexOf('<div ref={menuTopRef}>'), app.indexOf('<CalendarStrip', app.indexOf('<div ref={menuTopRef}>')));
  assert.match(top, /id="calendar-date"/);
  assert.match(app, /setProperty\('--menu-top-height'/);
});

test('shows the previous played day once, before the daily schedule', async () => {
  const { readFile } = await import('node:fs/promises');
  const app = await readFile(new URL('../src/App.tsx', import.meta.url), 'utf8');
  const main = app.slice(app.indexOf('{/* Main Content */}'), app.indexOf('{/* Link calendari */}'));
  assert.equal(main.split('previousPlayedDay.matches').length, 2);
  assert.ok(main.indexOf('previousPlayedDay.matches') < main.indexOf('displayDates.map'));
});
