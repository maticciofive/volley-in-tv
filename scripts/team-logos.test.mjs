import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createServer } from 'vite';

test('returns only verified image URLs for missing and corrected Serie A teams', async () => {
  const server = await createServer({ configFile: false, server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const { getTeamLogoUrl } = await server.ssrLoadModule('/src/team-logos.ts');
    const cases = [
      ['superlega', '7506'],
      ['superlega', '7646'],
      ['superlega', '10433'],
      ['a2m', '10027'],
      ['a3m', '11479'],
    ];
    for (const [competition, teamId] of cases) {
      const url = getTeamLogoUrl(competition, teamId);
      assert.ok(url);
      assert.match(url, /^https:\/\//);
      assert.doesNotMatch(url, /\.pdf($|\?|#)/i);
      assert.doesNotMatch(url, /\.zip($|\?|#)/i);
    }
  } finally {
    await server.close();
  }
});

test('builds the initials shown when a team logo cannot be loaded', async () => {
  const server = await createServer({ configFile: false, server: { middlewareMode: true }, logLevel: 'silent' });
  try {
    const { getTeamInitials } = await server.ssrLoadModule('/src/team-logos.ts');
    assert.equal(getTeamInitials('PALLAVOLO PADOVA'), 'PP');
    assert.equal(getTeamInitials("Acqua Sant'Anna Cuneo"), 'AS');
    assert.equal(getTeamInitials('Modena'), 'M');
    assert.equal(getTeamInitials(''), '');
  } finally {
    await server.close();
  }
});

test('falls back to the original logo when the reduced one disappears', async () => {
  const { getOriginalLogoUrl, getTeamLogoUrl } = await import('../src/team-logos.ts');
  const small = getTeamLogoUrl('superlega', '7290');
  assert.match(small, /-300x229\.png$/);
  assert.equal(getOriginalLogoUrl(small), small.replace('-300x229', ''));
  assert.equal(getOriginalLogoUrl('https://volleybox.net/media/upload/teams/1.png'), undefined);
});
