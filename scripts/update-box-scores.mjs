import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { getRomeDateTime } from '../src/forecast.ts';
import { seasonOf } from '../src/seasons.ts';
import { fetchText } from './fetch-text.mjs';
import { writeFeedManifest } from './feed-manifest.mjs';
import { boxScoreSource, parseLeagueBoxScore } from './league-box-score.mjs';

const MAX_AGE_DAYS = 14;
const MAX_REQUESTS = 12;

/** Un file per gara, così l'app scarica solo il tabellino aperto. I numeri di gara si ripetono ogni stagione. */
const boxScoreFile = match => `${seasonOf(match.date)}/${match.id}.json`;

/**
 * Legge i tabellini mancanti, dal più recente. Quello letto il giorno della gara può essere
 * provvisorio: dal giorno dopo si rilegge una volta. Se la fonte non risponde resta ciò che c'era.
 */
export async function updateBoxScores(directory, matches, { load = fetchText, now = new Date(), maxAgeDays = MAX_AGE_DAYS, limit = MAX_REQUESTS, pause = 0 } = {}) {
  const today = getRomeDateTime(now).slice(0, 10);
  const oldest = new Date(now.getTime() - maxAgeDays * 86400000).toISOString().slice(0, 10);
  const finished = matches.filter(match => match.result && !match.restingTeam && match.date >= oldest && boxScoreSource(match))
    .sort((a, b) => `${b.date}T${b.time}`.localeCompare(`${a.date}T${a.time}`));
  let requests = 0;
  let saved = 0;
  for (const match of finished) {
    if (requests >= limit) break;
    const path = `${directory}${boxScoreFile(match)}`;
    const previous = await readFile(path, 'utf8').then(JSON.parse).catch(() => undefined);
    if (previous && (previous.readOn > match.date || today <= match.date)) continue;
    if (requests++ && pause) await new Promise(resolve => setTimeout(resolve, pause));
    const { url, encoding } = boxScoreSource(match);
    try {
      const box = parseLeagueBoxScore(await load(url, { encoding }), match, url);
      if (!box) {
        console.warn(`Statistiche non ancora pubblicate: ${match.home} - ${match.away}, ${match.date}`);
        continue;
      }
      await mkdir(`${directory}${seasonOf(match.date)}`, { recursive: true });
      await writeFile(path, `${JSON.stringify({ readOn: today, ...box })}\n`);
      saved++;
    } catch (error) {
      console.warn(`Tabellino ${match.home} - ${match.away}, ${match.date}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  return saved;
}

async function main() {
  const publicDirectory = fileURLToPath(new URL('../public/', import.meta.url));
  const feed = JSON.parse(await readFile(`${publicDirectory}matches.json`, 'utf8'));
  // `--tutti` recupera l'intera stagione, con una pausa fra le richieste.
  const all = process.argv.includes('--tutti') ? { maxAgeDays: 400, limit: Infinity, pause: 300 } : {};
  const saved = await updateBoxScores(`${publicDirectory}box-scores/`, feed.matches, all);
  if (saved) await writeFeedManifest(publicDirectory);
  console.log(`Tabellini di Serie A salvati: ${saved}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(error => {
    console.error(`Aggiornamento tabellini fallito: ${error}`);
    process.exitCode = 1;
  });
}
