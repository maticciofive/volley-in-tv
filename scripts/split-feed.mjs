import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { serializeFeed } from './feed-file.mjs';
import { listArchivedSeasons } from './season-archive.mjs';

// Il Riepilogo generale mostra i pronostici di due settimane prima e dopo oggi.
const FORECAST_DAYS = 15;
// Le schede aperte più spesso: ultimi risultati e prossime gare.
const TEAM_DAYS_BEFORE = 4;
const TEAM_DAYS_AFTER = 10;

const revisionOf = content => createHash('sha256').update(content).digest('hex').slice(0, 16);

function romeDay(date) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(date);
}

function dayOffset(day, offset) {
  return new Date(Date.parse(`${day}T00:00:00Z`) + offset * 86400000).toISOString().slice(0, 10);
}

/**
 * Divide il calendario completo in un file leggero, scaricato all'apertura, e in un file
 * di dettagli per mese (condizioni e pronostici salvati), scaricato quando si apre una gara.
 */
export function splitFeed(feed, { seasons } = {}) {
  const today = romeDay(new Date(feed.generatedAt));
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
  const calendar = serializeFeed({ ...feed, matches, details, seasons });
  files['calendar.json'] = calendar;
  files['calendar-manifest.json'] = `${JSON.stringify({
    revision: revisionOf(calendar), generatedAt: feed.generatedAt, matches: matches.length,
  }, null, 2)}\n`;
  return files;
}

const competitionLabels = {
  superlega: 'SuperLega', a1f: 'Serie A1 femminile', a2m: 'Serie A2 maschile', a2f: 'Serie A2 femminile',
  a3m: 'Serie A3 maschile', a3f: 'Serie A3 femminile', bm: 'Serie B maschile', b1f: 'Serie B1 femminile', b2f: 'Serie B2 femminile',
};

/** Elenco minimo delle gare vicine, letto ogni 5 minuti dal Worker che spedisce gli avvisi. */
export function notificationMatches(feed, now = new Date(feed.generatedAt)) {
  const today = romeDay(now);
  const from = dayOffset(today, -3);
  const to = dayOffset(today, 2);
  return feed.matches.filter(match => !match.restingTeam && match.date >= from && match.date <= to).map(match => {
    const where = [...new Set([match.tv, ...(match.streaming ?? [])].filter(Boolean))].join(', ');
    const sets = match.result?.setPoints?.map(set => `${set.home}-${set.away}`).join(', ');
    return {
      id: match.id, date: match.date, time: match.time, competition: match.competition,
      home: match.home, away: match.away, homeId: match.homeTeamId, awayId: match.awayTeamId,
      label: match.tournament ?? competitionLabels[match.competition],
      ...(match.group && { group: match.group }),
      ...(where && { where }),
      ...(match.result && { result: `${match.result.homeSets}-${match.result.awaySets}` }),
      ...(sets && { sets }),
      ...(match.youtubeHighlights?.length && { video: match.youtubeHighlights[0].id }),
    };
  });
}

const APP = 'https://maticciofive.github.io/volley-in-tv/';
const escapeHtml = text => text.replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);

/** Una piccola pagina per squadra: dà titolo e immagine all'anteprima dei messaggi, poi apre l'app sulla squadra. */
export function teamSharePages(feed) {
  const files = {};
  for (const table of feed.standings) {
    for (const team of table.teams) {
      if (!/^[\w-]{1,40}$/.test(team.id)) continue;
      const slug = `${table.competition}-${team.id}`;
      const title = escapeHtml(team.name);
      const group = table.group && table.group !== 'U' ? `, girone ${table.group}` : '';
      const text = escapeHtml(`Gare, risultati e classifica · ${competitionLabels[table.competition]}${group}`);
      const target = `../?squadra=${slug}`;
      files[`squadra/${slug}.html`] = `<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light dark">
<title>${title} · Volley 25</title><meta name="description" content="${text}">
<meta property="og:type" content="website"><meta property="og:locale" content="it_IT"><meta property="og:site_name" content="VolleyCloud²⁵">
<meta property="og:title" content="${title}"><meta property="og:description" content="${text}"><meta property="og:url" content="${APP}squadra/${slug}.html">
<meta property="og:image" content="${APP}icons/anteprima.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image"><script>location.replace(${JSON.stringify(target)})</script>
<noscript><meta http-equiv="refresh" content="0;url=${target}"></noscript></head><body><p><a href="${target}">${title}: ${text}</a></p></body></html>\n`;
    }
  }
  return files;
}

/** Plugin Vite: genera i file leggeri a ogni pubblicazione, senza salvarli nella repo. */
export function splitFeedPlugin(source = new URL('../public/matches.json', import.meta.url)) {
  return {
    name: 'split-feed',
    apply: 'build',
    async generateBundle() {
      const feed = JSON.parse(await readFile(source, 'utf8'));
      const directory = fileURLToPath(new URL('./', source));
      const archived = (await listArchivedSeasons(directory)).filter(season => season !== feed.season);
      for (const season of archived) {
        const old = JSON.parse(await readFile(`${directory}seasons/${season}/matches.json`, 'utf8'));
        for (const [name, content] of Object.entries(splitFeed(old))) {
          this.emitFile({ type: 'asset', fileName: `seasons/${season}/${name}`, source: content });
        }
      }
      const files = { ...splitFeed(feed, { seasons: [...archived, feed.season] }), ...teamSharePages(feed), 'notify.json': JSON.stringify({ matches: notificationMatches(feed) }) };
      for (const [fileName, content] of Object.entries(files)) {
        this.emitFile({ type: 'asset', fileName, source: content });
      }
    },
  };
}
