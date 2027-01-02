import { getRosterUrl } from '../src/rosters.ts';

const channels = [
  { id: 'UCnQA-X8zl0Mwg0Aj2XYIipw', gender: 'f' },
  { id: 'UCCvANrN21QfwbC10bYxAz1A', gender: 'm' },
];
const spikeHandles = ['SpikeVolley_TV', 'SpikeVolley_TV1', 'SpikeVolley_TV2'];

const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');

export async function youtubeApi(path, params, key, fetchImpl) {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const response = await fetchImpl(url, {
    headers: { 'X-Goog-Api-Key': key },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    const error = new Error(`YouTube API: HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }
  const body = await response.json();
  if (!Array.isArray(body.items)) throw new Error('YouTube API: risposta non valida');
  return body;
}

export async function fetchYoutubeVideos(key, fetchImpl = fetch) {
  if (!key) throw new Error('YOUTUBE_API_KEY non configurata');
  const ids = new Set();
  for (const channel of channels) {
    for (const eventType of ['upcoming', 'live']) {
      let pageToken;
      let pageCount = 0;
      do {
        if (++pageCount > 5) throw new Error('YouTube API: troppi risultati da verificare');
        const page = await youtubeApi('search', {
          part: 'snippet', type: 'video', channelId: channel.id, eventType,
          maxResults: '50', ...(pageToken && { pageToken }),
        }, key, fetchImpl);
        for (const item of page.items) {
          if (item.snippet?.channelId !== channel.id || !/^[\w-]{11}$/.test(item.id?.videoId ?? '')) {
            throw new Error('YouTube API: video o canale non valido');
          }
          ids.add(item.id.videoId);
        }
        pageToken = page.nextPageToken;
      } while (pageToken);
    }
  }
  const videos = [];
  const allIds = [...ids];
  for (let index = 0; index < allIds.length; index += 50) {
    const page = await youtubeApi('videos', {
      part: 'snippet,liveStreamingDetails,contentDetails', id: allIds.slice(index, index + 50).join(','),
      maxResults: '50',
    }, key, fetchImpl);
    videos.push(...page.items);
  }
  return videos;
}

export async function fetchSpikeVideos(key, fetchImpl = fetch) {
  if (!key) throw new Error('YOUTUBE_API_KEY non configurata');
  const resolved = [];
  const ids = new Set();
  const failures = [];
  for (const handle of spikeHandles) {
    try {
      const channel = await youtubeApi('channels', { part: 'id', forHandle: handle }, key, fetchImpl);
      if (channel.items.length !== 1 || !/^UC[\w-]{22}$/.test(channel.items[0]?.id ?? '')) {
        throw new Error(`Canale Spike Volley non riconosciuto: ${handle}`);
      }
      const id = channel.items[0].id;
      const channelIds = new Set();
      for (const eventType of ['upcoming', 'live']) {
        let pageToken;
        let count = 0;
        do {
          if (++count > 5) throw new Error(`Troppi risultati Spike Volley: ${handle}`);
          const page = await youtubeApi('search', {
            part: 'snippet', type: 'video', channelId: id, eventType,
            maxResults: '50', ...(pageToken && { pageToken }),
          }, key, fetchImpl);
          for (const item of page.items) {
            if (item.snippet?.channelId !== id || !/^[\w-]{11}$/.test(item.id?.videoId ?? '')) {
              throw new Error(`Video Spike Volley non valido: ${handle}`);
            }
            channelIds.add(item.id.videoId);
          }
          pageToken = page.nextPageToken;
        } while (pageToken);
      }
      resolved.push({ id, gender: 'b', handle });
      for (const videoId of channelIds) ids.add(videoId);
    } catch (error) {
      if (error?.status === 401 || error?.status === 403 || error?.status === 429) throw error;
      failures.push({ handle, message: String(error) });
    }
  }
  const videos = [];
  const allIds = [...ids];
  for (let index = 0; index < allIds.length; index += 50) {
    const page = await youtubeApi('videos', {
      part: 'snippet,liveStreamingDetails,contentDetails', id: allIds.slice(index, index + 50).join(','), maxResults: '50',
    }, key, fetchImpl);
    videos.push(...page.items);
  }
  return { channels: resolved, videos, failures };
}

function competitionFor(title, gender) {
  const text = normalize(title);
  if (gender === 'f') {
    if (/\ba1\b/.test(text)) return 'a1f';
    if (/\ba2\b/.test(text)) return 'a2f';
  } else if (gender === 'm') {
    if (/\bsuperlega\b/.test(text)) return 'superlega';
    if (/\ba2\b/.test(text)) return 'a2m';
    if (/\ba3\b/.test(text)) return 'a3m';
  } else if (gender === 'b') {
    if (/\bb1f?\b/.test(text)) return 'b1f';
    if (/\bb2f?\b/.test(text)) return 'b2f';
    if (/\bserie b\b/.test(text) && !/\bfemminile\b/.test(text)) return 'bm';
  }
}

function romeTime(timestamp) {
  const date = new Date(timestamp);
  if (!Number.isFinite(date.getTime())) return undefined;
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(date);
  const get = type => parts.find(part => part.type === type)?.value;
  return { date: `${get('year')}-${get('month')}-${get('day')}`, minutes: Number(get('hour')) * 60 + Number(get('minute')) };
}

function titleTeams(title) {
  const first = title.split('|')[0].replace(/^\s*(?:live|diretta)\s+/i, '');
  const pair = first.split(/\s+(?:[-–—]|vs?\.?)\s+/i);
  if (pair.length !== 2) return undefined;
  const names = pair.map(normalize);
  return names.every(name => name.length >= 4) ? names : undefined;
}

function containsName(fullName, shortName) {
  return ` ${normalize(fullName)} `.includes(` ${shortName} `);
}

export function associateYoutubeVideos(matches, videos, checkedAt, extraChannels = []) {
  const teams = new Map();
  for (const match of matches) {
    for (const side of ['home', 'away']) {
      const id = match[`${side}TeamId`];
      if (!id || !match[side]) continue;
      const key = `${match.competition}:${id}`;
      if (!teams.has(key)) teams.set(key, { competition: match.competition, names: new Set() });
      teams.get(key).names.add(match[side]);
      const roster = getRosterUrl(match.competition, id, match.date);
      const slug = roster && new URL(roster).pathname.match(/^\/club\/([^/]+)\//)?.[1];
      if (slug) teams.get(key).names.add(slug.replaceAll('-', ' '));
    }
  }
  const candidates = videos.map(video => {
    const channel = [...channels, ...extraChannels].find(entry => entry.id === video.snippet?.channelId);
    const title = video.snippet?.title;
    if (!channel || typeof title !== 'string' || !/^[\w-]{11}$/.test(video.id ?? '') ||
        !['upcoming', 'live'].includes(video.snippet?.liveBroadcastContent)) return [];
    const competition = competitionFor(title, channel.gender);
    const pair = titleTeams(title);
    const start = romeTime(video.liveStreamingDetails?.scheduledStartTime ?? video.liveStreamingDetails?.actualStartTime);
    if (!competition || !pair || !start) return [];
    const resolveNames = names => names.map(name => [...teams.entries()]
      .filter(([, team]) => team.competition === competition && [...team.names].some(full => containsName(full, name)))
      .map(([key]) => key));
    let teamIds = resolveNames(pair);
    if (teamIds.some(ids => ids.length !== 1)) {
      const descriptionLine = typeof video.snippet.description === 'string'
        ? /^Watch LIVE[^\r\n]*\r?\n([^\r\n]+)/i.exec(video.snippet.description)?.[1]
        : undefined;
      const descriptionPair = descriptionLine && titleTeams(descriptionLine);
      if (descriptionPair) {
        const describedIds = resolveNames(descriptionPair);
        if (describedIds.every((ids, side) => ids.length === 1 &&
            (teamIds[side].length === 0 || teamIds[side].includes(ids[0])))) teamIds = describedIds;
      }
    }
    if (teamIds.some(ids => ids.length !== 1)) return [];
    const cup = /\bcoppa\s+italia\b/i.test(title);
    return matches.filter(match => {
      const time = /^(\d{2}):(\d{2})$/.exec(match.time);
      return !match.restingTeam && match.competition === competition && match.date === start.date &&
        (cup ? /\bcoppa\s+italia\b/i.test(match.tournament ?? '') : !match.tournament) && time &&
        Math.abs(Number(time[1]) * 60 + Number(time[2]) - start.minutes) <= 240 &&
        `${competition}:${match.homeTeamId}` === teamIds[0][0] &&
        `${competition}:${match.awayTeamId}` === teamIds[1][0];
    });
  });
  const result = new Map();
  candidates.forEach((list, index) => {
    if (list.length === 1) {
      const video = videos[index];
      const sourceHandle = extraChannels.find(entry => entry.id === video.snippet.channelId)?.handle;
      const scheduledAt = video.snippet.liveBroadcastContent === 'upcoming'
        ? video.liveStreamingDetails?.scheduledStartTime : undefined;
      const restriction = video.contentDetails?.regionRestriction;
      const unavailableInItaly = Array.isArray(restriction?.allowed)
        ? !restriction.allowed.includes('IT')
        : Array.isArray(restriction?.blocked) && restriction.blocked.includes('IT');
      if (!result.has(list[0].id)) result.set(list[0].id, []);
      if (result.get(list[0].id).some(item => item.id === video.id)) return;
      result.get(list[0].id).push({
        id: video.id, channelId: video.snippet.channelId,
        source: channels.some(entry => entry.id === video.snippet.channelId) ? 'league' : 'spike', checkedAt,
        ...(unavailableInItaly && { unavailableInItaly: true }),
        ...(sourceHandle && { sourceHandle }),
        ...(typeof scheduledAt === 'string' &&
          /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(scheduledAt) &&
          Number.isFinite(Date.parse(scheduledAt)) && { scheduledAt }),
      });
    }
  });
  return result;
}
