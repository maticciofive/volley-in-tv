import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { isTeamSnapshot } from '../src/team-snapshots.ts';

const path = fileURLToPath(new URL('../public/matches.json', import.meta.url));
const manifestPath = fileURLToPath(new URL('../public/feed-manifest.json', import.meta.url));
const feed = JSON.parse(await readFile(path, 'utf8'));
if (!feed || !Array.isArray(feed.matches) || !Array.isArray(feed.standings) ||
    typeof feed.generatedAt !== 'string' || !Number.isFinite(Date.parse(feed.generatedAt))) {
  throw new Error('Feed calendari non valido');
}
// A inizio stagione le classifiche possono non essere ancora pubblicate.
if (feed.matches.length === 0 || (feed.standings.length === 0 && feed.matches.some(match => match?.result))) {
  throw new Error('Feed calendari incompleto');
}
const ids = new Set();
for (const match of feed.matches) {
  if (!match || typeof match.id !== 'string' || typeof match.date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}$/.test(match.date) || typeof match.time !== 'string' ||
      typeof match.home !== 'string' || typeof match.away !== 'string' ||
      typeof match.competition !== 'string' || typeof match.group !== 'string' ||
      typeof match.round !== 'string' || typeof match.venue !== 'string') {
    throw new Error(`Gara calendario non valida: ${match?.id ?? 'sconosciuta'}`);
  }
  if (ids.has(match.id)) throw new Error(`ID gara duplicato: ${match.id}`);
  if (match.teamSnapshot !== undefined && !isTeamSnapshot(match.teamSnapshot)) {
    throw new Error(`Fotografia pre-gara non valida: ${match.id}`);
  }
  ids.add(match.id);
}
let manifest;
try {
  manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
} catch (error) {
  throw new Error(`Manifesto feed mancante o non valido: ${error.message}`);
}
if (!manifest || manifest.matches !== feed.matches.length ||
    !/^[a-f0-9]{16}$/i.test(manifest.revision ?? '')) {
  throw new Error('Manifesto feed incoerente');
}
const feedBytes = await readFile(path);
const revision = createHash('sha256').update(feedBytes).digest('hex').slice(0, 16);
if (revision !== manifest.revision.toLowerCase()) {
  throw new Error(`Revisioni incoerenti: feed ${revision}, manifesto ${manifest.revision}`);
}
console.log(`Feed valido: ${feed.matches.length} gare, ${feed.standings.length} classifiche`);
