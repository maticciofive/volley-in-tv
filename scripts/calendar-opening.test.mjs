import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

test('opens the calendar on today without filtering the rest of the week', async (t) => {
  const server = await createServer({ configFile: false, server: { middlewareMode: true }, logLevel: 'silent' });
  const originalWindow = globalThis.window;
  try {
    const { default: App } = await server.ssrLoadModule('/src/App.tsx');
    globalThis.window = { localStorage: { getItem: () => null } };
    t.mock.timers.enable({ apis: ['Date'], now: new Date(2026, 11, 27, 12).getTime() });
    const html = renderToStaticMarkup(createElement(App));
    assert.match(html, /id="calendar-date"[^>]*value="2026-12-27"/);
    assert.match(html, /data-calendar-date="2026-12-27"[^>]*class="[^"]*bg-blue-600/);
    assert.match(html, /data-calendar-date="2026-12-27"[^>]*aria-pressed="false"/);
  } finally {
    t.mock.timers.reset();
    globalThis.window = originalWindow;
    await server.close();
  }
});
