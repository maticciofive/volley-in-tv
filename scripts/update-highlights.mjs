import { readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { appendFileSync } from 'node:fs';
import { associateYoutubeHighlights, fetchYoutubeHighlights, selectYoutubeHighlights } from './youtube-highlights.mjs';
import { HIGHLIGHT_MAX_AGE, isYoutubeHighlight } from '../src/youtube-streams.ts';
import { writeFeedManifest } from './feed-manifest.mjs';
import { serializeFeed } from './feed-file.mjs';

/** Rinnova la verifica di un link invariato due volte al giorno, per non ripubblicare il feed ogni 15 minuti. */
const RECHECK_AFTER = 12 * 60 * 60 * 1000;

/** I link dei canali in `failedSources`, che ora non rispondono, restano fino alla scadenza. */
export function applyDiscoveredHighlights(matches, discovered, now = new Date(), failedSources = new Set()) {
  return matches.map(match => {
    if (!match.result) {
      if (match.youtubeHighlights === undefined) return match;
      const { youtubeHighlights: _removed, ...withoutHighlights } = match;
      return withoutHighlights;
    }
    const old = match.youtubeHighlights?.[0];
    const age = now.getTime() - Date.parse(old?.checkedAt ?? '');
    const usable = isYoutubeHighlight(old) && age >= 0;
    if (usable && failedSources.has(old.sourceUrl) && age <= HIGHLIGHT_MAX_AGE) return match;
    const items = discovered.get(match.id) ?? [];
    const selected = selectYoutubeHighlights(items, match.competition);
    if (selected) {
      if (match.youtubeHighlights?.length === 1 &&
          match.youtubeHighlights[0].id === selected.id &&
          now.getTime() - Date.parse(match.youtubeHighlights[0].checkedAt) < RECHECK_AFTER) return match;
      return { ...match, youtubeHighlights: [selected] };
    }
    if (usable && age <= 24 * 60 * 60 * 1000) return match;
    if (match.youtubeHighlights === undefined) return match;
    const { youtubeHighlights: _removed, ...withoutHighlights } = match;
    return withoutHighlights;
  });
}

async function main() {
  const path = fileURLToPath(new URL('../public/matches.json', import.meta.url));
  const feed = JSON.parse(await readFile(path, 'utf8'));
  if (!Array.isArray(feed.matches) || !Array.isArray(feed.standings)) {
    throw new Error('Feed calendario non valido');
  }
  const now = new Date();
  const seasonStartYear = now.getUTCMonth() >= 7 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  let found;
  try {
    found = await fetchYoutubeHighlights(process.env.YOUTUBE_API_KEY, feed.matches, seasonStartYear, fetch,
      { recentOnly: true });
  } catch (error) {
    console.warn(`Highlights YouTube non aggiornati: ${error instanceof Error ? error.message : String(error)}`);
    process.exitCode = 1;
    return;
  }
  if (found.failures.length) {
    console.warn(`Canali highlights saltati: ${found.failures.map(({ url, message }) => `${url} (${message})`).join('; ')}`);
    // Senza alcun video il problema è generale: si riprova senza toccare i link salvati.
    if (!found.videos.length) {
      process.exitCode = 1;
      return;
    }
  }
  const discovered = associateYoutubeHighlights(feed.matches, found.videos, now.toISOString());
  // Qui si vedono solo i video recenti: i link già salvati li ricontrolla la verifica completa dei calendari.
  const matches = applyDiscoveredHighlights(feed.matches, discovered, now, { has: () => true });
  const changed = matches.filter((match, index) => match !== feed.matches[index]).length;
  if (changed) {
    await writeFile(path, serializeFeed({ ...feed, matches }));
  }
  await writeFeedManifest(fileURLToPath(new URL('../public/', import.meta.url)));
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `highlights_changed=${changed > 0 ? 'true' : 'false'}\n`);
  }
  console.log(`Highlights aggiornati: ${changed}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(error => {
    console.error(`Aggiornamento highlights fallito: ${error}`);
    process.exitCode = 1;
  });
}
