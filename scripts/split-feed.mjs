import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { serializeFeed } from './feed-file.mjs';

// Il Riepilogo generale mostra i pronostici di due settimane prima e dopo oggi.
const FORECAST_DAYS = 15;
// Le schede aperte più spesso: ultimi risultati e prossime gare.
const TEAM_DAYS_BEFORE = 4;
const TEAM_DAYS_AFTER = 10;

const revisionOf = content => createHash('sha256').update(content).digest('hex').slice(0, 16);

function dayOffset(day, offset) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10);
}

/**
 * Divide il calendario completo in un file leggero, scaricato all'apertura, e in un file
 * di dettagli per mese (condizioni e pronostici salvati), scaricato quando si apre una gara.
 */
export function splitFeed(feed) {
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(feed.generatedAt));
  const within = (date, before, after) => date >= dayOffset(today, -before) && date <= dayOffset(today, after);
  const months = new Map();
  const matches = feed.matches.map(match => {
    const { forecastSnapshot, teamSnapshot, ...light } = match;
    const later = {};
    if (forecastSnapshot) {
      if (within(match.date, FORECAST_DAYS, FORECAST_DAYS)) light.forecastSnapshot = forecastSnapshot;
      else later.forecastSnapshot = forecastSnapshot;
    }
    if (teamSnapshot) {
      if (within(match.date, TEAM_DAYS_BEFORE, TEAM_DAYS_AFTER)) light.teamSnapshot = teamSnapshot;
      else later.teamSnapshot = teamSnapshot;
    }
    if (Object.keys(later).length) {
      const month = match.date.slice(0, 7);
      months.set(month, { ...months.get(month), [match.id]: later });
    }
    return light;
  });
  const files = {};
  const details = {};
  for (const [month, content] of [...months].sort(([a], [b]) => a.localeCompare(b))) {
    const text = JSON.stringify(content);
    files[`details/${month}.json`] = text;
    details[month] = revisionOf(text);
  }
  const calendar = serializeFeed({ ...feed, matches, details });
  files['calendar.json'] = calendar;
  files['calendar-manifest.json'] = `${JSON.stringify({
    revision: revisionOf(calendar), generatedAt: feed.generatedAt, matches: matches.length,
  }, null, 2)}\n`;
  return files;
}

/** Plugin Vite: genera i file leggeri a ogni pubblicazione, senza salvarli nella repo. */
export function splitFeedPlugin(source = new URL('../public/matches.json', import.meta.url)) {
  return {
    name: 'split-feed',
    apply: 'build',
    async generateBundle() {
      const files = splitFeed(JSON.parse(await readFile(source, 'utf8')));
      for (const [fileName, content] of Object.entries(files)) {
        this.emitFile({ type: 'asset', fileName, source: content });
      }
    },
  };
}
