import { parseMenLiveScore } from '../../scripts/lega-volley-source.mjs';
import { parseFipavLiveScore } from '../../scripts/fipav-live-source.mjs';

function romeDay(offset = 0) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date(Date.now() - offset));
  const part = type => parts.find(item => item.type === type)?.value;
  return `${part('year')}-${part('month')}-${part('day')}`;
}

const sources = {
  men: () => 'https://www.legavolley.it/livescore/',
  women: () => 'https://ww2.legavolleyfemminile.it/MobileRisultatiOnline.asp?id=1',
  fipav: () => `https://media.myvolley.net/public/json/live_score_serie_b/live_${romeDay(3600000).replaceAll('-', '_')}.json`,
};
const headers = { 'Access-Control-Allow-Origin': '*', 'X-Content-Type-Options': 'nosniff' };

function decodeText(value) {
  return value.replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/\s+/g, ' ').trim();
}

function womenRows(html) {
  if (!/id=["']HeadCol["']/i.test(html) || !/Risultati ON LINE/i.test(html)) {
    throw new Error('Pagina Lega femminile non riconosciuta');
  }
  const rows = [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(([, row]) =>
    [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(([, cell]) => decodeText(cell)));
  const scores = rows.filter(cells =>
    cells.length >= 8 && /^[0-3]\s*-\s*[0-3]$/.test(cells[2]));
  if (!scores.length && !html.includes('Il servizio è attivo durante le gare in corso')) {
    throw new Error('Risultati Lega femminile non riconosciuti');
  }
  return scores.map(cells => cells.slice(0, 8));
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
      const upstream = await fetch(url, { signal: AbortSignal.timeout(10000) });
      if (!upstream.ok) {
        await upstream.body?.cancel();
        throw new Error(`HTTP ${upstream.status}`);
      }
      const bytes = await readBounded(upstream);
      if (romeDay() !== day) throw new Error('La data è cambiata durante la verifica');
      const text = new TextDecoder(source === 'women' ? 'windows-1252' : 'utf-8').decode(bytes);
      let data;
      if (source === 'men') {
        if (!text.includes('data-lvsa-livescore')) throw new Error('Pagina Lega maschile non riconosciuta');
        data = /Oggi non ci sono gare\./i.test(text)
          ? [] : parseMenLiveScore(text).filter(match => match.status === 'live');
      } else if (source === 'women') {
        data = womenRows(text);
      } else {
        const payload = JSON.parse(text);
        if (payload?.success !== true) throw new Error('Risposta FIPAV non valida');
        data = parseFipavLiveScore(payload);
      }
      const response = Response.json({ day, checkedAt: new Date().toISOString(), data }, {
        headers: { ...headers, 'Cache-Control': 'public, max-age=90' },
      });
      ctx.waitUntil(cache.put(cacheKey, response.clone()).catch(error => {
        console.error(JSON.stringify({ source, message: 'Cache non disponibile', error: String(error) }));
      }));
      return response;
    } catch (error) {
      console.error(JSON.stringify({ source, message: 'Errore della fonte', error: String(error) }));
      return Response.json({ error: 'Fonte non disponibile o non riconosciuta' }, { status: 502, headers });
    }
  },
};
