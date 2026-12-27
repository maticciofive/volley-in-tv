const channels = [
  { id: 'UCnQA-X8zl0Mwg0Aj2XYIipw', gender: 'f' },
  { id: 'UCCvANrN21QfwbC10bYxAz1A', gender: 'm' },
];

const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');

async function api(path, params, key, fetchImpl) {
  const url = new URL(`https://www.googleapis.com/youtube/v3/${path}`);
  for (const [name, value] of Object.entries(params)) url.searchParams.set(name, value);
  const response = await fetchImpl(url, {
    headers: { 'X-Goog-Api-Key': key },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`YouTube API: HTTP ${response.status}`);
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
        const page = await api('search', {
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
    const page = await api('videos', {
      part: 'snippet,liveStreamingDetails', id: allIds.slice(index, index + 50).join(','),
      maxResults: '50',
    }, key, fetchImpl);
    videos.push(...page.items);
  }
  return videos;
}

function competitionFor(title, gender) {
  const text = normalize(title);
  if (gender === 'f') {
    if (/\ba1\b/.test(text)) return 'a1f';
    if (/\ba2\b/.test(text)) return 'a2f';
  } else {
    if (/\bsuperlega\b/.test(text)) return 'superlega';
    if (/\ba2\b/.test(text)) return 'a2m';
    if (/\ba3\b/.test(text)) return 'a3m';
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
  const pair = first.split(/\s+[-–—]\s+/);
  if (pair.length !== 2) return undefined;
  const names = pair.map(normalize);
  return names.every(name => name.length >= 4) ? names : undefined;
}

function containsName(fullName, shortName) {
  return ` ${normalize(fullName)} `.includes(` ${shortName} `);
}

export function associateYoutubeVideos(matches, videos, checkedAt) {
  const teams = new Map();
  for (const match of matches) {
    for (const side of ['home', 'away']) {
      const id = match[`${side}TeamId`];
      if (!id || !match[side]) continue;
      const key = `${match.competition}:${id}`;
      if (!teams.has(key)) teams.set(key, { competition: match.competition, names: new Set() });
      teams.get(key).names.add(match[side]);
    }
  }
  const candidates = videos.map(video => {
    const channel = channels.find(entry => entry.id === video.snippet?.channelId);
    const title = video.snippet?.title;
    if (!channel || typeof title !== 'string' || !/^[\w-]{11}$/.test(video.id ?? '') ||
        !['upcoming', 'live'].includes(video.snippet?.liveBroadcastContent)) return [];
    const competition = competitionFor(title, channel.gender);
    const pair = titleTeams(title);
    const start = romeTime(video.liveStreamingDetails?.scheduledStartTime ?? video.liveStreamingDetails?.actualStartTime);
    if (!competition || !pair || !start) return [];
    const teamIds = pair.map(name => [...teams.entries()]
      .filter(([, team]) => team.competition === competition && [...team.names].some(full => containsName(full, name)))
      .map(([key]) => key));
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
  const counts = new Map();
  for (const list of candidates) for (const match of list) counts.set(match.id, (counts.get(match.id) ?? 0) + 1);
  const result = new Map();
  candidates.forEach((list, index) => {
    if (list.length === 1 && counts.get(list[0].id) === 1) {
      result.set(list[0].id, { id: videos[index].id, checkedAt });
    }
  });
  return result;
}
