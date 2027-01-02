import { readFile, writeFile } from 'node:fs/promises';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { readFipavEvents, readMenEvents } from '../src/live-feed.ts';
import { parseMenLiveScore } from './lega-volley-source.mjs';
import { fetchText } from './fetch-text.mjs';
import { cupArchives, cupEvents, loadCupDay, mergeCupEvents } from './cup-archive-source.mjs';
import { applyLiveResults, completedWomenResult } from './live-results.mjs';
import { assertWomenFresh, womenMatchScore } from '../workers/live-source/worker.js';
import { writeFeedManifest } from './feed-manifest.mjs';
import { serializeFeed } from './feed-file.mjs';
import { applyLeagueStandings } from './league-standings.mjs';

function romeDateTime(now) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const value = type => parts.find(part => part.type === type)?.value;
  return `${value('year')}-${value('month')}-${value('day')}T${value('hour')}:${value('minute')}`;
}

function finishedEvents(events, checkedAt) {
  return events.map(({ score, ...event }) => ({
    ...event, checkedAt, result: {
      homeSets: score.homeSets, awaySets: score.awaySets, ...(score.setPoints && { setPoints: score.setPoints }),
    },
  }));
}

async function cupResults(day, now) {
  const time = romeDateTime(now).slice(11, 16);
  const cups = await Promise.allSettled(cupArchives.map(cup =>
    loadCupDay(cup, day, url => fetchText(url, { encoding: 'windows-1252' }))));
  return cups.flatMap((cup, index) => {
    if (cup.status === 'fulfilled') return cupEvents(cup.value, day, time);
    console.warn(`Archivio coppe ${cupArchives[index]}: ${cup.reason}`);
    return [];
  });
}

async function menResults(day, now) {
  const cups = await cupResults(day, now);
  let livescore = [];
  try {
    const html = await fetchText('https://www.legavolley.it/livescore/');
    if (!html.includes('data-lvsa-livescore')) throw new Error('Pagina Lega maschile non riconosciuta');
    if (!/Oggi non ci sono gare\./i.test(html)) livescore = parseMenLiveScore(html);
  } catch (error) {
    // Le gare di coppa hanno una fonte propria: il livescore non disponibile non deve bloccarle.
    if (!cups.length) throw error;
    console.warn(`Livescore maschile non disponibile, uso l'archivio coppe: ${String(error).slice(0, 200)}`);
  }
  const matches = mergeCupEvents(livescore, cups);
  const checkedAt = now.toISOString();
  const finished = matches.filter(match => match.status === 'finished')
    .map(match => ({ ...match, status: 'live' }));
  return finishedEvents(readMenEvents(finished, day, checkedAt), checkedAt);
}

async function fipavResults(day, now) {
  const response = await fetch('https://volley-in-tv-live-source.reportvolley.workers.dev/fipav', {
    signal: AbortSignal.timeout(15000), cache: 'no-store',
  });
  if (!response.ok) throw new Error(`Lega FIPAV: HTTP ${response.status}`);
  const payload = await response.json();
  const age = now.getTime() - Date.parse(payload.checkedAt);
  if (payload.day !== day || !Number.isFinite(age) || age < -15000 || age > 15 * 60 * 1000 ||
      !payload.data || !Array.isArray(payload.data.matches) || !Array.isArray(payload.data.rejected)) {
    throw new Error('Risposta livescore FIPAV non valida o non aggiornata');
  }
  const matches = payload.data.matches.filter(match => match.status === 'finished')
    .map(match => ({ ...match, status: 'live' }));
  return finishedEvents(readFipavEvents({ matches, rejected: payload.data.rejected }, payload.checkedAt), payload.checkedAt);
}

async function womenResults(matches, day, now) {
  const localTime = romeDateTime(now);
  const fixtures = matches.filter(match =>
    ['a1f', 'a2f'].includes(match.competition) && !match.tournament &&
    (!match.result || (match.result.setPoints?.length ?? 0) < match.result.homeSets + match.result.awaySets) &&
    match.date === day && `${match.date}T${match.time}` <= localTime && match.detailUrl);
  const results = [];
  let successful = 0;
  for (let offset = 0; offset < fixtures.length; offset += 5) {
    const batch = await Promise.allSettled(fixtures.slice(offset, offset + 5).map(async match => {
      const url = new URL(match.detailUrl);
      if (url.protocol !== 'https:' || url.hostname !== 'www.legavolleyfemminile.it' ||
          url.username || url.password || url.port || !/^\/match-center\/\d+\/?$/.test(url.pathname)) {
        throw new Error(`Collegamento match center non valido per ${match.id}`);
      }
      url.search = '?no_cache_sa=1';
      const response = await fetch(url, { signal: AbortSignal.timeout(15000), cache: 'no-store' });
      if (!response.ok) {
        await response.body?.cancel();
        throw new Error(`Match center ${match.id}: HTTP ${response.status}`);
      }
      try {
        assertWomenFresh(response);
      } catch (error) {
        await response.body?.cancel();
        throw error;
      }
      const score = womenMatchScore(await response.text(), match, day);
      const result = completedWomenResult(score);
      return result && {
        source: 'women', date: day, homeName: match.home, awayName: match.away,
        checkedAt: new Date(response.headers.get('last-modified')).toISOString(), result,
      };
    }));
    for (const entry of batch) {
      if (entry.status === 'rejected') console.warn(`Lega femminile: ${entry.reason}`);
      else {
        successful++;
        if (entry.value) results.push(entry.value);
      }
    }
  }
  if (fixtures.length && !successful) throw new Error('Nessun match center femminile disponibile');
  return { results, checked: fixtures.length };
}

export async function collectLiveResults(matches, now = new Date()) {
  const day = romeDateTime(now).slice(0, 10);
  const sources = await Promise.allSettled([
    menResults(day, now), fipavResults(day, now), womenResults(matches, day, now),
  ]);
  const names = ['Lega maschile', 'FIPAV', 'Lega femminile'];
  const events = sources.flatMap((source, index) => {
    if (source.status === 'fulfilled') return index === 2 ? source.value.results : source.value;
    console.warn(`${names[index]}: aggiornamento risultati live non riuscito: ${source.reason}`);
    return [];
  });
  if (sources[0].status === 'rejected' && sources[1].status === 'rejected' &&
      (sources[2].status === 'rejected' || sources[2].value.checked === 0)) {
    throw new Error('Nessuna fonte risultati live disponibile');
  }
  if (romeDateTime(new Date()).slice(0, 10) !== day) throw new Error('La data è cambiata durante la verifica');
  return events;
}

async function main() {
  const path = fileURLToPath(new URL('../public/matches.json', import.meta.url));
  const feed = JSON.parse(await readFile(path, 'utf8'));
  if (!Array.isArray(feed.matches) || !Array.isArray(feed.standings)) throw new Error('Feed calendario non valido');
  let events;
  try {
    events = await collectLiveResults(feed.matches);
  } catch (error) {
    if (error instanceof Error && error.message === 'Nessuna fonte risultati live disponibile') {
      console.warn('Nessuna fonte live disponibile: mantengo il feed esistente e continuo.');
      await writeFeedManifest(fileURLToPath(new URL('../public/', import.meta.url)));
      if (process.env.GITHUB_OUTPUT) {
        appendFileSync(process.env.GITHUB_OUTPUT, 'live_changed=false\n');
      }
      return;
    }
    throw error;
  }
  const matches = applyLiveResults(feed.matches, events);
  const changed = matches.filter((match, index) => match !== feed.matches[index]).length;
  if (changed) {
    await writeFile(path, serializeFeed({ ...feed, matches, standings: applyLeagueStandings(feed.standings, matches) }));
  }
  await writeFeedManifest(fileURLToPath(new URL('../public/', import.meta.url)));
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `live_changed=${changed > 0 ? 'true' : 'false'}\n`);
  }
  console.log(`Risultati live salvati: ${changed}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(error => {
    console.error(`Aggiornamento risultati live fallito: ${error}`);
    process.exitCode = 1;
  });
}
