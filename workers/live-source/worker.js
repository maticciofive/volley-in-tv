import { parseMenLiveScore } from '../../scripts/lega-volley-source.mjs';
import { parseFipavLiveScore } from '../../scripts/fipav-live-source.mjs';
import { cupArchives, cupEvents, loadCupDay, mergeCupEvents } from '../../scripts/cup-archive-source.mjs';
import { areCompletedSetPoints } from '../../src/set-points.ts';

function romeDay(offset = 0) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(Date.now() - offset));
  const part = type => parts.find(item => item.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

function romeTime() {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).format(new Date());
}

const sources = {
  men: () => 'https://www.legavolley.it/livescore/',
  women: () => 'https://www.legavolleyfemminile.it/lsbox/servizi_cron/cache_cron/_livescore.txt',
  fipav: () => `https://media.myvolley.net/public/json/live_score_serie_b/live_${romeDay(3600000).replaceAll('-', '_')}.json`,
};
const headers = { 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff' };

function decodeText(value) {
  return value.replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/\s+/g, ' ').trim();
}

export function womenRows(html, day, now) {
  const main = html.match(/<div\s+id=["']main["'][^>]*>([\s\S]*?)<!--\s*#main\s*-->/i)?.[1];
  if (!main || !/Partite in corso/i.test(main)) throw new Error('Pagina Lega femminile non riconosciuta');
  const sourceTime = main.match(/ORA FILE:\s*(\d{2}):(\d{2}):(\d{2})/i);
  if (!sourceTime) throw new Error('Data del livescore femminile non disponibile');
  const [, hours, minutes, seconds] = sourceTime.map(Number);
  if (hours > 23 || minutes > 59 || seconds > 59) throw new Error('Ora del livescore femminile non valida');
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  }).format(new Date(now)).split(':').map(Number);
  let age = clock[0] * 3600 + clock[1] * 60 + clock[2] - hours * 3600 - minutes * 60 - seconds;
  if (age < -43200) age += 86400;
  if (age < -15 || age > 300) throw new Error('Livescore femminile non aggiornato');
  const checkedAt = new Date(now - Math.max(0, age) * 1000).toISOString();
  const cards = main.split(/(?=<div\s+class=["']text-white["']\s+style=["'][^"']*["']\s*>)/i).slice(1);
  if (!cards.length && /match-center\/\d+/i.test(main)) throw new Error('Gare Lega femminile non riconosciute');
  const candidates = [];
  for (const card of cards) {
    const dateTime = card.match(/<div\s+class=["']p-3 border-right["']\s*>\s*(\d{2})\/(\d{2})\/(\d{4})\s*<br\s*\/?>\s*(\d{2}:\d{2})/i);
    const home = card.match(/<div\s+class=["']p-3 text-right["']\s*>([\s\S]*?)<\/div>/i)?.[1];
    const away = card.match(/<div\s+class=["']p-3["']\s*>([\s\S]*?)<\/div>/i)?.[1];
    const sets = card.match(/<div\s+class=["']py-3 text-center font-weight-bold["'][^>]*>([\s\S]*?)<\/div>/i)?.[1];
    const partial = card.match(/<div\s+class=["']mb-2["']\s*>([\s\S]*?)<\/div>/i)?.[1];
    const id = card.match(/href=["']https:\/\/www\.legavolleyfemminile\.it\/match-center\/(\d+)\/["']/i)?.[1];
    if (!dateTime || home === undefined || away === undefined || sets === undefined || partial === undefined || !id) {
      throw new Error('Gara Lega femminile non riconosciuta');
    }
    const homeName = decodeText(home);
    const awayName = decodeText(away);
    const score = decodeText(sets).match(/^([0-3])\s+([0-3])$/);
    const points = decodeText(partial);
    if (!homeName || !awayName || !score ||
        (points && !/^\d{1,3}\s*-\s*\d{1,3}(?:\s*,\s*\d{1,3}\s*-\s*\d{1,3})*$/.test(points))) {
      throw new Error('Punteggio Lega femminile non riconosciuto');
    }
    const [, dd, mm, yyyy, time] = dateTime;
    const date = `${yyyy}-${mm}-${dd}`;
    const parsedDate = Date.parse(`${date}T00:00:00Z`);
    if (!Number.isFinite(parsedDate) || new Date(parsedDate).toISOString().slice(0, 10) !== date ||
        !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(time)) throw new Error('Data gara femminile non valida');
    if (date !== day || time > clock.slice(0, 2).join(':')) continue;
    const homeSets = Number(score[1]);
    const awaySets = Number(score[2]);
    if (homeSets === 3 && awaySets === 3) throw new Error('Punteggio Lega femminile non valido');
    if (Math.max(homeSets, awaySets) === 3) continue;
    candidates.push({ id, home: homeName, away: awayName });
  }
  if (candidates.length > 40 || new Set(candidates.map(candidate => candidate.id)).size !== candidates.length) {
    throw new Error('Elenco gare femminili non valido');
  }
  return { candidates, checkedAt };
}

export function womenMatchScore(html, candidate, day) {
  const section = html.match(/<div\s+id=["']contenutoAutoReload["'][^>]*>([\s\S]*?)<div\s+class=["']row riga-arbitri["']/i)?.[1];
  if (!section) throw new Error('Match center femminile non riconosciuto');
  const date = section.match(/(\d{2})\/(\d{2})\/(\d{4})\s+\d{2}:\d{2}/);
  const names = [...section.matchAll(/<b\s+class=["']nome-squadra["']\s*>([\s\S]*?)<\/b>/gi)].map(match => decodeText(match[1]));
  const scoreboard = section.match(/<div\s+class=["'][^"']*\bpunto-b\b[^"']*\bcount\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1];
  if (!date || names.length !== 2 || scoreboard === undefined ||
      `${date[3]}-${date[2]}-${date[1]}` !== day || names[0] !== candidate.home || names[1] !== candidate.away) {
    throw new Error('Identità match center femminile non riconosciuta');
  }
  const sets = [...scoreboard.matchAll(/<span[^>]*>\s*([0-3])\s*<\/span>/gi)].map(match => Number(match[1]));
  const points = decodeText(scoreboard.replace(/<span[^>]*>[\s\S]*?<\/span>/gi, ''));
  const partials = points ? points.split(/\s*,\s*/) : [];
  if (sets.length !== 2 || partials.some(partial => !/^\d{1,3}\s*-\s*\d{1,3}$/.test(partial)) ||
      (sets[0] === 3 && sets[1] === 3)) throw new Error('Punteggio match center femminile non valido');
  const completedSets = sets[0] + sets[1];
  if (partials.length > completedSets + 1) throw new Error('Parziali match center femminile non validi');
  return { homeSets: sets[0], awaySets: sets[1], partials };
}

export function womenMatchRow(html, candidate, day) {
  const { homeSets, awaySets, partials } = womenMatchScore(html, candidate, day);
  const completedSets = homeSets + awaySets;
  const current = partials.length === completedSets + 1 ? partials[completedSets] : undefined;
  if (Math.max(homeSets, awaySets) === 3 || (!homeSets && !awaySets && !current)) return undefined;
  const row = [candidate.home, candidate.away, `${homeSets}-${awaySets}`, '', '', '', '', ''];
  const completed = partials.slice(0, completedSets).map(partial => {
    const [home, away] = partial.split('-').map(Number);
    return { home, away };
  });
  if (completedSets > 0 && areCompletedSetPoints(completed, homeSets, awaySets)) {
    partials.slice(0, completedSets).forEach((partial, index) => { row[3 + index] = partial; });
  } else if (completedSets > 0 && completed.length === completedSets) {
    console.warn(JSON.stringify({ source: 'women', id: candidate.id, message: 'Parziali conclusi non coerenti' }));
  }
  if (current) row[3 + completedSets] = current;
  return row;
}

export function assertWomenFresh(response) {
  const modified = Date.parse(response.headers.get('last-modified') ?? '');
  const age = Date.now() - modified;
  if (!Number.isFinite(age) || age < -15000 || age > 300000) {
    throw new Error('File livescore femminile non aggiornato');
  }
}

async function readBounded(response) {
  if (!response.body) throw new Error('Risposta senza contenuto');
  let total = 0;
  const bounded = response.body.pipeThrough(new TransformStream({
    transform(chunk, controller) {
      total += chunk.byteLength;
      if (total > 2_000_000) throw new Error('Risposta troppo grande');
      controller.enqueue(chunk);
    },
  }));
  return new Response(bounded).arrayBuffer();
}

async function loadCupPage(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(10000) });
  if (!response.ok) {
    await response.body?.cancel();
    throw new Error(`Archivio coppe: HTTP ${response.status}`);
  }
  return new TextDecoder('windows-1252').decode(await readBounded(response));
}

/** Gare di coppa del giorno: a gara in corso si rilegge ogni volta, altrimenti al massimo ogni 30 minuti. */
async function cupDay(cup, day, origin, ctx) {
  const cacheKey = new Request(`${origin}/cup?id=${cup}&day=${day}`);
  const cached = await caches.default.match(cacheKey);
  if (cached) return cached.json();
  const matches = await loadCupDay(cup, day, loadCupPage);
  const minutes = time => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  const now = minutes(romeTime());
  const waits = matches.filter(match => Math.max(match.homeSets, match.awaySets) < 3)
    .map(match => (minutes(match.time) - now) * 60);
  const seconds = Math.min(1800, ...waits);
  if (seconds > 0) {
    ctx.waitUntil(caches.default.put(cacheKey, Response.json(matches, {
      headers: { 'Cache-Control': `public, max-age=${seconds}` },
    })).catch(error => {
      console.error(JSON.stringify({ source: 'cup', message: 'Cache non disponibile', error: String(error) }));
    }));
  }
  return matches;
}

async function readCups(day, origin, ctx) {
  const results = await Promise.allSettled(cupArchives.map(cup => cupDay(cup, day, origin, ctx)));
  results.forEach((result, index) => {
    if (result.status === 'rejected') {
      console.error(JSON.stringify({ source: 'cup', cup: cupArchives[index], error: String(result.reason) }));
    }
  });
  const matches = results.flatMap(result => result.status === 'fulfilled' ? result.value : []);
  return {
    events: cupEvents(matches, day, romeTime()),
    status: { today: matches.length, failed: results.filter(result => result.status === 'rejected').length },
  };
}

async function youtubeStatus(request, env, ctx) {
  if (!env.YOUTUBE_API_KEY) {
    return Response.json({ error: 'YouTube non configurato' }, { status: 503, headers });
  }
  const day = romeDay();
  const cache = caches.default;
  const cacheKey = new Request(`${new URL(request.url).origin}/youtube?day=${day}`);
  const cached = await cache.match(cacheKey);
  if (cached) return cached;
  try {
    const index = await fetch('https://maticciofive.github.io/volley-in-tv/youtube-videos.json', {
      signal: AbortSignal.timeout(10000), cache: 'no-store',
    });
    if (!index.ok) throw new Error(`Indice YouTube: HTTP ${index.status}`);
    const payload = JSON.parse(new TextDecoder().decode(await readBounded(index)));
    if (!Array.isArray(payload.videos) || payload.videos.length > 1000 ||
        !payload.videos.every(video => /^[\w-]{11}$/.test(video.id ?? '') &&
          /^\d{4}-\d{2}-\d{2}$/.test(video.date ?? '') &&
          Number.isFinite(Date.parse(video.checkedAt)) &&
          (video.channelId === undefined || /^UC[\w-]{22}$/.test(video.channelId)))) {
      throw new Error('Indice YouTube non valido');
    }
    const indexed = payload.videos.filter(video => {
      const age = Date.now() - Date.parse(video.checkedAt);
      return video.date === day && age >= 0 && age <= 24 * 60 * 60 * 1000;
    });
    const ids = [...new Set(indexed.map(video => video.id))].sort();
    const live = [];
    const upcoming = [];
    for (let offset = 0; offset < ids.length; offset += 50) {
      const url = new URL('https://www.googleapis.com/youtube/v3/videos');
      url.searchParams.set('part', 'snippet,liveStreamingDetails');
      url.searchParams.set('id', ids.slice(offset, offset + 50).join(','));
      const upstream = await fetch(url, {
        headers: { 'X-Goog-Api-Key': env.YOUTUBE_API_KEY }, signal: AbortSignal.timeout(10000),
      });
      if (!upstream.ok) throw new Error(`YouTube API: HTTP ${upstream.status}`);
      const data = JSON.parse(new TextDecoder().decode(await readBounded(upstream)));
      if (!Array.isArray(data.items)) throw new Error('YouTube API: risposta non valida');
      for (const item of data.items) {
        if (!ids.includes(item.id) || !item.snippet ||
            !['live', 'upcoming', 'none'].includes(item.snippet.liveBroadcastContent) ||
            (item.snippet.liveBroadcastContent === 'live' && !item.liveStreamingDetails?.actualStartTime)) {
          throw new Error('YouTube API: video non valido');
        }
        const sources = indexed.filter(video => video.id === item.id);
        const channelAllowed = sources.some(video => video.channelId
          ? video.channelId === item.snippet.channelId
          : ['UCnQA-X8zl0Mwg0Aj2XYIipw', 'UCCvANrN21QfwbC10bYxAz1A'].includes(item.snippet.channelId));
        if (!channelAllowed) continue;
        if (item.snippet.liveBroadcastContent === 'live' && item.liveStreamingDetails?.actualStartTime &&
            !item.liveStreamingDetails.actualEndTime) live.push(item.id);
        const scheduledAt = item.liveStreamingDetails?.scheduledStartTime;
        if (item.snippet.liveBroadcastContent === 'upcoming' && typeof scheduledAt === 'string' &&
            /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(scheduledAt) &&
            Number.isFinite(Date.parse(scheduledAt))) upcoming.push({ id: item.id, scheduledAt });
      }
    }
    if (romeDay() !== day) throw new Error('La data è cambiata durante la verifica');
    const response = Response.json({ day, checkedAt: new Date().toISOString(), data: live, upcoming }, {
      headers: { ...headers, 'Cache-Control': 'public, max-age=90' },
    });
    ctx.waitUntil(cache.put(cacheKey, response.clone()).catch(error => {
      console.error(JSON.stringify({ source: 'youtube', message: 'Cache non disponibile', error: String(error) }));
    }));
    return response;
  } catch (error) {
    console.error(JSON.stringify({ source: 'youtube', message: 'Errore della fonte', error: String(error) }));
    return Response.json({ error: 'YouTube non disponibile o non riconosciuto' }, { status: 502, headers });
  }
}

export default {
  async fetch(request, env, ctx) {
    const source = new URL(request.url).pathname.slice(1);
    if (request.method === 'GET' && source === 'youtube') return youtubeStatus(request, env, ctx);
    if (request.method !== 'GET' || !Object.hasOwn(sources, source)) {
      return Response.json({ error: 'Fonte non disponibile' }, { status: 404, headers });
    }
    const url = sources[source]();
    const day = romeDay();
    const cache = caches.default;
    const cacheKey = new Request(`${new URL(request.url).origin}/${source}?day=${day}&url=${encodeURIComponent(url)}`);
    const cached = await cache.match(cacheKey);
    if (cached) return cached;
    try {
      const upstream = await fetch(url, { signal: AbortSignal.timeout(10000) }).catch(error => {
        if (source === 'men') return new Response(null, { status: 504 });
        throw error;
      });
      if (source === 'fipav' && upstream.status === 404) {
        const response = Response.json(
          { day, checkedAt: new Date().toISOString(), data: { matches: [], rejected: [] } },
          { headers: { ...headers, 'Cache-Control': 'public, max-age=90' } },
        );
        ctx.waitUntil(cache.put(cacheKey, response.clone()).catch(error => {
          console.error(JSON.stringify({ source, message: 'Cache non disponibile', error: String(error) }));
        }));
        return response;
      }
      // Per la Lega maschile resta l'archivio delle coppe: decide più avanti se basta.
      const menUnavailable = source === 'men' && !upstream.ok;
      if (!upstream.ok) {
        await upstream.body?.cancel();
        if (!menUnavailable) throw new Error(`HTTP ${upstream.status}`);
      }
      if (source === 'women') {
        try {
          assertWomenFresh(upstream);
        } catch (error) {
          await upstream.body?.cancel();
          throw error;
        }
      }
      const bytes = menUnavailable ? new Uint8Array() : await readBounded(upstream);
      if (romeDay() !== day) throw new Error('La data è cambiata durante la verifica');
      const text = new TextDecoder('utf-8').decode(bytes);
      let data;
      let cup;
      let checkedAt = new Date().toISOString();
      if (source === 'men') {
        const cups = await readCups(day, new URL(request.url).origin, ctx);
        cup = cups.status;
        let livescore = [];
        try {
          if (menUnavailable) throw new Error(`HTTP ${upstream.status}`);
          if (!text.includes('data-lvsa-livescore')) throw new Error('Pagina Lega maschile non riconosciuta');
          if (!/Oggi non ci sono gare\./i.test(text)) livescore = parseMenLiveScore(text);
        } catch (error) {
          if (!cups.events.length) throw error;
          console.error(JSON.stringify({ source, message: 'Livescore non leggibile, uso l’archivio coppe', error: String(error) }));
        }
        data = mergeCupEvents(livescore, cups.events).filter(match => match.status === 'live');
      } else if (source === 'women') {
        const result = womenRows(text, day, Date.now());
        let oldestCheck = Date.parse(result.checkedAt);
        data = [];
        for (let offset = 0; offset < result.candidates.length; offset += 5) {
          const batch = result.candidates.slice(offset, offset + 5);
          const rows = await Promise.allSettled(batch.map(async candidate => {
            try {
              const matchUrl = `https://www.legavolleyfemminile.it/match-center/${candidate.id}/?no_cache_sa=1`;
              const matchResponse = await fetch(matchUrl, { signal: AbortSignal.timeout(10000) });
              if (!matchResponse.ok) {
                await matchResponse.body?.cancel();
                throw new Error(`Match center ${candidate.id}: HTTP ${matchResponse.status}`);
              }
              try {
                assertWomenFresh(matchResponse);
              } catch (error) {
                await matchResponse.body?.cancel();
                throw error;
              }
              const matchText = new TextDecoder('utf-8').decode(await readBounded(matchResponse));
              return { row: womenMatchRow(matchText, candidate, day), modified: Date.parse(matchResponse.headers.get('last-modified')) };
            } catch (error) {
              console.error(JSON.stringify({ source: 'women', message: `Match center ${candidate.id} non disponibile`, error: String(error) }));
              return undefined;
            }
          }));
          for (const entry of rows) {
            if (entry.status !== 'fulfilled' || !entry.value) continue;
            const { row, modified } = entry.value;
            if (Number.isFinite(modified)) oldestCheck = Math.min(oldestCheck, modified);
            if (row) data.push(row);
          }
        }
        if (romeDay() !== day) throw new Error('La data è cambiata durante la verifica');
        checkedAt = new Date(oldestCheck).toISOString();
      } else {
        const payload = JSON.parse(text);
        if (payload?.success !== true) throw new Error('Risposta FIPAV non valida');
        data = parseFipavLiveScore(payload);
      }
      const response = Response.json({ day, checkedAt, data, ...(cup && { cup }) }, {
        headers: { ...headers, 'Cache-Control': 'public, max-age=90' },
      });
      ctx.waitUntil(cache.put(cacheKey, response.clone()).catch(error => {
        console.error(JSON.stringify({ source, message: 'Cache non disponibile', error: String(error) }));
      }));
      return response;
    } catch (error) {
      console.error(JSON.stringify({ source, message: 'Errore della fonte', error: String(error) }));
      if (source === 'women' || source === 'fipav') {
        const fallback = Response.json(
          { day, checkedAt: new Date().toISOString(), data: source === 'fipav'
            ? { matches: [], rejected: [] } : [] },
          { headers: { ...headers, 'Cache-Control': 'public, max-age=30' } },
        );
        ctx.waitUntil(cache.put(cacheKey, fallback.clone()).catch(cacheError => {
          console.error(JSON.stringify({ source, message: 'Cache fallback non disponibile', error: String(cacheError) }));
        }));
        return fallback;
      }
      return Response.json({ error: 'Fonte non disponibile o non riconosciuta' }, { status: 502, headers });
    }
  },
};
