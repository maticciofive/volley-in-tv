import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { fetchText } from './fetch-text.mjs';
import { writeFeedManifest } from './feed-manifest.mjs';
import { serializeFeed } from './feed-file.mjs';
import { detailSource, readSetPoints } from './match-detail-source.mjs';

const MAX_AGE_DAYS = 45;
const MAX_REQUESTS = 12;

/** Gare finite di cui mancano i parziali, dalla più recente. */
export function matchesWithoutSetPoints(matches, now = new Date()) {
  const oldest = new Date(now.getTime() - MAX_AGE_DAYS * 86400000).toISOString().slice(0, 10);
  return matches.filter(match => match.result && !match.restingTeam && match.date >= oldest &&
    (match.result.setPoints?.length ?? 0) < match.result.homeSets + match.result.awaySets &&
    detailSource(match.detailUrl))
    .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
}

export async function completeSetPoints(matches, load = fetchText, now = new Date()) {
  const found = new Map();
  for (const match of matchesWithoutSetPoints(matches, now).slice(0, MAX_REQUESTS)) {
    const { url, encoding, kind } = detailSource(match.detailUrl);
    try {
      const setPoints = readSetPoints(await load(url, { encoding }), match, kind);
      if (setPoints) found.set(match.id, setPoints);
      else console.warn(`Parziali non ancora disponibili o non coerenti: ${match.home} - ${match.away}`);
    } catch (error) {
      console.warn(`Parziali ${match.home} - ${match.away}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return matches.map(match => found.has(match.id)
    ? { ...match, result: { ...match.result, setPoints: found.get(match.id) } } : match);
}

async function main() {
  const path = fileURLToPath(new URL('../public/matches.json', import.meta.url));
  const feed = JSON.parse(await readFile(path, 'utf8'));
  const matches = await completeSetPoints(feed.matches);
  const changed = matches.filter((match, index) => match !== feed.matches[index]).length;
  if (changed) {
    await writeFile(path, serializeFeed({ ...feed, matches }));
    await writeFeedManifest(fileURLToPath(new URL('../public/', import.meta.url)));
  }
  console.log(`Parziali completati: ${changed}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(error => {
    console.error(`Aggiornamento parziali fallito: ${error}`);
    process.exitCode = 1;
  });
}
