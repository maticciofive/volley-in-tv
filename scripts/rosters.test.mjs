import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const source = await readFile(new URL('../src/rosters.ts', import.meta.url), 'utf8');
const javascript = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
const { getRosterUrl } = await import(`data:text/javascript;base64,${Buffer.from(javascript).toString('base64')}`);

test('links to the correct official and Volleybox teams', () => {
  assert.equal(getRosterUrl('superlega', '7290', '2026-10-18'), 'https://www.legavolley.it/club/sir-susa-scai-perugia/6865/');
  assert.equal(getRosterUrl('a2f', '10665', '2027-01-18'), 'https://www.legavolleyfemminile.it/club/c-b-l-costa-volpino/710956/roster/');
  assert.equal(getRosterUrl('bm', '10411', '2026-10-18'), 'https://volleybox.net/it/bassano-volley-t1356');
  assert.equal(getRosterUrl('b2f', '10920', '2026-10-18'), 'https://women.volleybox.net/it/priverno-volley-t23792');
});

test('distinguishes similarly named teams in the same competition', () => {
  assert.equal(getRosterUrl('a3f', '11468', '2026-10-18'), 'https://women.volleybox.net/it/volley-modena-t16708');
  assert.equal(getRosterUrl('a3f', '11490', '2026-10-18'), 'https://women.volleybox.net/it/modena-volley-t39397');
  assert.equal(getRosterUrl('b1f', '11686', '2026-10-18'), 'https://women.volleybox.net/it/modena-volley-b-t53019');
  assert.equal(getRosterUrl('b1f', '6886', '2026-10-18'), 'https://women.volleybox.net/it/volleyro-casal-de-pazzi-t3035');
  assert.equal(getRosterUrl('b2f', '10921', '2026-10-18'), 'https://women.volleybox.net/it/volleyro-casal-de-pazzi-b-t18222');
});

test('links every Serie B team in the current calendar to a distinct Volleybox profile', async () => {
  const { season, standings, matches } = JSON.parse(await readFile(new URL('../public/matches.json', import.meta.url), 'utf8'));
  const competitions = new Set(['bm', 'b1f', 'b2f']);
  const urls = new Map();
  for (const table of standings.filter(table => competitions.has(table.competition))) {
    for (const team of table.teams) {
      const url = getRosterUrl(table.competition, team.id, `${season}-10-18`);
      assert.ok(url, `${table.competition} ${table.group}: ${team.name}`);
      const host = table.competition === 'bm' ? 'volleybox.net' : 'women.volleybox.net';
      assert.equal(new URL(url).hostname, host, team.name);
      assert.ok(!urls.has(url), `${team.name} and ${urls.get(url)} share ${url}`);
      urls.set(url, team.name);
    }
  }
  for (const match of matches.filter(match => competitions.has(match.competition) && !match.restingTeam && match.date >= `${season}-08-01` && match.date < `${season + 1}-08-01`)) {
    assert.ok(getRosterUrl(match.competition, match.homeTeamId, match.date), match.home);
    assert.ok(getRosterUrl(match.competition, match.awayTeamId, match.date), match.away);
  }
});

test('does not use unverified teams or links from another season', () => {
  assert.equal(getRosterUrl('bm', 'unknown', '2026-10-18'), undefined);
  assert.equal(getRosterUrl('a1f', undefined, '2026-10-18'), undefined);
  assert.equal(getRosterUrl('a1f', '7650', '2026-01-18'), undefined);
  assert.equal(getRosterUrl('a1f', '7650', '2027-09-18'), undefined);
});
