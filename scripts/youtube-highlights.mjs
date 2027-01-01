import { getClubChannelUrl } from '../src/club-channels.ts';
import { getRosterUrl } from '../src/rosters.ts';
import { youtubeApi } from './youtube-source.mjs';

const publicChannels = [
  { url: 'https://www.youtube.com/@legavolleyfemminile', competitions: ['a1f', 'a2f'] },
  { url: 'https://www.youtube.com/@legavolley', competitions: ['superlega', 'a2m', 'a3m'] },
  { url: 'https://www.youtube.com/channel/UCiWIC7oM6VY_5JB1xvXNUzA', competitions: ['a3f', 'bm', 'b1f', 'b2f'] },
  ...['SpikeVolley_TV', 'SpikeVolley_TV1', 'SpikeVolley_TV2'].map(handle => ({
    url: `https://www.youtube.com/@${handle}`, competitions: ['bm', 'b1f', 'b2f'],
  })),
  // European Volleyball, canale ufficiale della CEV: solo gare delle coppe europee.
  { url: 'https://www.youtube.com/channel/UC8XRC858pOERvclUDb_d7rg', competitions: [], europe: true },
];

const rosterAliases = {
  // Official league highlight: https://www.youtube.com/watch?v=CoUDrNrW5fg
  'a2m:10549': ['Gruppo Fisiomed Macerata'],
  // Lega maschile: https://www.youtube.com/watch?v=jmNdtM5MPf0
  'a2m:11466': ['Yuasa Grottazzolina'],
  // Lega maschile: https://www.youtube.com/watch?v=STv_hYeoOfI
  'superlega:7646': ['Sonepar Padova'],
  // Lega femminile: https://www.youtube.com/watch?v=aE2ZnhCBJLU
  'a2f:11656': ['Dragons Offanengo'],
  // Lega femminile: https://www.youtube.com/watch?v=urqUQAnfWF4
  'a2f:10064': ['Cosedil Akademia Messina'],
  // Volley Casoria, 5ª giornata: gara in casa del 14/11/2026
  'bm:8545': ['Volley Genzano'],
};

/** Errori della Lega nel titolo o nella data della descrizione, verificati sul video. */
const videoCorrections = {
  // La descrizione riporta 10/04/2026, ma la gara è del 10 ottobre.
  '4qdkIhlPqA4': { date: '2026-10-10' },
  // Intitolato "Roma - Altino", ma descrizione e video sono di Costa Volpino - Altamura.
  '70ETajP7KDs': { names: ['Costa Volpino', 'Altamura'] },
};

const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');

const womenLeagueChannel = 'UCnQA-X8zl0Mwg0Aj2XYIipw';

function isHighlight(title, description = '', channelId = undefined) {
  // La Lega maschile abbrevia in "HL" i titoli di Coppa Italia.
  return /\b(?:highlights?|sintesi)\b/i.test(title) || /\bHL\b/.test(title) ||
    // YouTube taglia i titoli a 100 caratteri: "... VBTV Match Highli".
    (title.length >= 95 && /\bmatch h(?:i(?:g(?:h(?:l(?:i(?:g(?:h(?:t)?)?)?)?)?)?)?)?$/i.test(title.trim())) ||
    // A volte la Lega femminile dimentica "Highlights" nel titolo, ma non nella descrizione.
    (channelId === womenLeagueChannel && /^Watch the Match Highlights from\s/im.test(description ?? ''));
}

function youtubeLookup(url) {
  const parsed = new URL(url);
  if (parsed.hostname !== 'www.youtube.com') throw new Error('Canale YouTube non valido');
  const segments = parsed.pathname.split('/').filter(Boolean);
  if (segments.length === 1 && segments[0].startsWith('@')) return { forHandle: segments[0] };
  if (segments.length === 2 && segments[0] === 'user') return { forUsername: segments[1] };
  if (segments.length === 2 && segments[0] === 'channel' && /^UC[\w-]{22}$/.test(segments[1])) return { id: segments[1] };
  throw new Error(`Canale non risolvibile tramite API: ${url}`);
}

function channelSources(matches) {
  const sources = new Map(publicChannels.map(channel => [channel.url, { ...channel, teams: [] }]));
  for (const match of matches) {
    for (const teamId of [match.homeTeamId, match.awayTeamId]) {
      const url = getClubChannelUrl(match.competition, teamId, match.date);
      if (!url || !teamId) continue;
      if (!sources.has(url)) sources.set(url, { url, competitions: [], teams: [] });
      const source = sources.get(url);
      if (!source.teams.some(team => team.competition === match.competition && team.id === teamId)) {
        source.teams.push({ competition: match.competition, id: teamId });
      }
    }
  }
  return [...sources.values()];
}

async function mapConcurrent(items, limit, callback) {
  const results = new Array(items.length);
  let next = 0;
  let fatal;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length && !fatal) {
      const index = next++;
      try {
        results[index] = { value: await callback(items[index]) };
      } catch (error) {
        if (error?.status === 401 || error?.status === 403 || error?.status === 429) fatal = error;
        results[index] = { error };
      }
    }
  }));
  if (fatal) throw fatal;
  return results;
}

/**
 * La verifica completa (tutti i canali e tutta la stagione) costa centinaia di unità di quota.
 * Con `recentOnly` si leggono solo gli ultimi video dei canali che coprono interi campionati.
 */
export async function fetchYoutubeHighlights(key, matches, seasonStartYear, fetchImpl = fetch, { recentOnly = false } = {}) {
  if (!key) throw new Error('YOUTUBE_API_KEY non configurata');
  const start = `${seasonStartYear}-07-31T22:00:00Z`;
  const requestedSources = recentOnly
    ? publicChannels.map(channel => ({ ...channel, teams: [] })) : channelSources(matches);
  const resolved = await mapConcurrent(requestedSources, 8, async source => {
    const data = await youtubeApi('channels', {
      part: 'snippet,contentDetails,statistics', ...youtubeLookup(source.url),
    }, key, fetchImpl);
    if (data.items.length !== 1) throw new Error(`Canale non trovato: ${source.url}`);
    const channel = data.items[0];
    if (!/^UC[\w-]{22}$/.test(channel.id ?? '') ||
        typeof channel.contentDetails?.relatedPlaylists?.uploads !== 'string') {
      throw new Error(`Canale non valido: ${source.url}`);
    }
    return { ...source, id: channel.id, playlist: channel.contentDetails.relatedPlaylists.uploads,
      publicVideoCount: channel.statistics?.videoCount };
  });
  const failures = resolved.flatMap((result, index) => result.error
    ? [{ url: requestedSources[index].url, message: String(result.error) }] : []);
  const sources = new Map();
  for (const { value } of resolved) {
    if (!value) continue;
    if (!sources.has(value.id)) sources.set(value.id, { ...value, urls: [], competitions: [], teams: [] });
    const source = sources.get(value.id);
    source.urls.push(value.url);
    source.competitions.push(...value.competitions);
    source.teams.push(...value.teams);
  }
  const channels = [...sources.values()];
  const pages = await mapConcurrent(channels, 6, async source => {
    const videos = [];
    if (source.publicVideoCount === '0') return videos;
    let pageToken;
    let count = 0;
    do {
      if (++count > 200) throw new Error('Troppi video nel canale per una verifica completa');
      const page = await youtubeApi('playlistItems', {
        part: 'snippet,contentDetails,status', playlistId: source.playlist,
        maxResults: '50', ...(pageToken && { pageToken }),
      }, key, fetchImpl);
      let older = false;
      for (const item of page.items) {
        if (!item || typeof item !== 'object' || typeof item.status?.privacyStatus !== 'string') {
          throw new Error('Video della playlist non valido');
        }
        if (item.status.privacyStatus !== 'public') continue;
        const publishedAt = item.contentDetails?.videoPublishedAt ?? item.snippet?.publishedAt;
        if (typeof publishedAt !== 'string' || !Number.isFinite(Date.parse(publishedAt))) {
          throw new Error('Data del video non valida');
        }
        if (publishedAt < start) { older = true; continue; }
        const id = item.contentDetails?.videoId;
        if (!/^[\w-]{11}$/.test(id ?? '') || item.snippet?.videoOwnerChannelId !== source.id ||
            typeof item.snippet?.title !== 'string') throw new Error('Video o autore non valido');
        if (!isHighlight(item.snippet.title, item.snippet.description, source.id)) continue;
        videos.push({
          id, channelId: source.id, title: item.snippet.title,
          channelTitle: item.snippet.videoOwnerChannelTitle ?? item.snippet.channelTitle,
          description: typeof item.snippet.description === 'string' ? item.snippet.description : '',
          publishedAt, source,
        });
      }
      pageToken = older || recentOnly ? undefined : page.nextPageToken;
    } while (pageToken);
    return videos;
  });
  pages.forEach((result, index) => {
    if (result.error) {
      for (const url of channels[index].urls) failures.push({ url, message: String(result.error) });
    }
  });
  return { videos: pages.flatMap(result => result.value ?? []), failures };
}

function titleTeams(title) {
  for (const part of title.replace(/\s+I\s+(?=(?:highlights?|sintesi)\b|\d+\^)/i, ' | ').split('|')) {
    let text = part.trim().replace(/^\s*(?:highlights?|sintesi)\s*[:–—-]?\s*/i, '')
      .replace(/^\d{1,2}\/\d{1,2}\/20\d{2}\s*:\s*/, '')
      .replace(/^\d{1,2}\s+(?:gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)[a-z]*\s+(?:20\d{2}\s+)?/i, '')
      .replace(/\s+\d\s*[-–]\s*\d\s*$/, '');
    const versus = text.split(/\s+vs?\.?\s+/i);
    if (versus.length === 2) {
      text = `${versus[0]} - ${versus[1].split(/\s+[-–—]\s+/)[0]}`;
    }
    let pair = text.split(/\s+[-–—]\s+/);
    // "Pallavolo Padova-Tinet Prata": trattino senza spazi, accettato solo se è l'unico.
    if (pair.length === 1) pair = text.split(/[-–—]/);
    if (pair.length !== 2) continue;
    const names = pair.map(normalize);
    if (names.every(name => name.length >= 4)) return names;
  }
}

function matchesName(variants, name) {
  return variants.some(value => {
    const full = normalize(value);
    if (` ${full} `.includes(` ${name} `) || ` ${name} `.includes(` ${full} `)) return true;
    const generic = new Set(['asd', 'ssd', 'srl', 'volley', 'pallavolo', 'fc']);
    const tokens = text => text.split(' ').filter(token => !generic.has(token));
    const wanted = tokens(name);
    const available = tokens(full);
    if (wanted.filter(token => token.length >= 4).length < 2) return false;
    return ` ${available.join(' ')} `.includes(` ${wanted.join(' ')} `);
  });
}

const genericWords = new Set(['volley', 'pallavolo', 'pallav', 'pall', 'group', 'team', 'club', 'sport', 'serie',
  'polisportiva', 'academy', 'school', 'femminile', 'maschile', 'highlights', 'highlight', 'sintesi', 'under']);

/** Basta una parola distintiva in comune, anche scritta attaccata ("Rione Terra" e "RIONETERRA"). */
function resemblesName(variants, name) {
  const words = text => text.split(' ').filter(word => word.length >= 4 && !genericWords.has(word) && !/^\d+$/.test(word));
  return variants.some(value => {
    const full = normalize(value);
    const [compactFull, compactName] = [full, name].map(text => text.replaceAll(' ', ''));
    return words(name).some(word => full.split(' ').includes(word) || (word.length >= 6 && compactFull.includes(word))) ||
      words(full).some(word => word.length >= 6 && compactName.includes(word));
  });
}

/**
 * Le società abbreviano molto i nomi. Sul loro canale verificato il titolo può indicare le squadre
 * in modo approssimativo, se la gara è una sola negli ultimi 7 giorni e il risultato non è diverso.
 */
function matchesClubVideo(match, video, names, days) {
  const text = video.title;
  if (days > 7 || !video.source.teams.some(team => team.competition === match.competition &&
        [match.homeTeamId, match.awayTeamId].includes(team.id)) ||
      /\b(?:under|u)\s?-?\d{2}|\bserie\s+[acd]\b|\b[acd]\d?\s+(?:femminile|maschile)|divisione|giovanil|amichevol|allenamento|torneo|coppa/i.test(text)) return false;
  const series = /\bB([12])\b/i.exec(text)?.[1];
  if (series && match.competition !== `b${series}f`) return false;
  const score = /(?:^|\s)([0-3])\s*[-–]\s*([0-3])(?=\s|$)/.exec(text);
  if (score && (Number(score[1]) !== match.result.homeSets || Number(score[2]) !== match.result.awaySets)) return false;
  return ['home', 'away'].every((side, index) => resemblesName(teamVariants(match, side), names[index]));
}

/** "Trento" e "Itas Trentino": stessa parola o stessa radice. */
function sameWord(a, b) {
  return a === b || (a.length >= 6 && b.length >= 6 && a.slice(0, 5) === b.slice(0, 5));
}

/**
 * Titoli discorsivi dei canali delle Leghe ("Trento supera Verona in rimonta | Highlights Coppa Italia"):
 * entrambe le squadre devono essere nominate, in una gara degli ultimi 3 giorni e con lo stesso risultato.
 */
function matchesStoryTitle(match, video, days) {
  if (days > 3 || !video.source.competitions.includes(match.competition)) return false;
  // "Squadra - Squadra" e "Squadra vs Squadra" seguono solo le regole precise sui nomi.
  if (/\s[-–]\s|\bvs?\b/i.test(video.title)) return false;
  if (/coppa italia/i.test(video.title) !== /coppa italia/i.test(match.tournament ?? '')) return false;
  const score = /\b([0-3])\s*[-–]\s*([0-3])\b/.exec(video.title);
  if (score && [score[1], score[2]].sort().join() !==
      [match.result.homeSets, match.result.awaySets].map(String).sort().join()) return false;
  const title = normalize(video.title).split(' ');
  return ['home', 'away'].every(side => teamVariants(match, side).some(name =>
    normalize(name).split(' ').some(word => word.length >= 4 && !genericWords.has(word) &&
      title.some(other => sameWord(word, other)))));
}

const isEuropeanMatch = match => typeof match.id === 'string' && match.id.startsWith('cev-');

/** Un video che cita le coppe europee non è della gara di campionato tra le stesse squadre, e viceversa. */
function fitsCompetition(match, video) {
  if (isEuropeanMatch(match)) return video.source.europe || video.source.teams.length > 0;
  return !video.source.europe && !/\bCEV\b|champions league|challenge cup/i.test(video.title);
}

function matchesSource(match, source) {
  if (source.europe) return isEuropeanMatch(match);
  return source.competitions.includes(match.competition) ||
    source.teams.some(team => team.competition === match.competition &&
      [match.homeTeamId, match.awayTeamId].includes(team.id));
}

function teamVariants(match, side) {
  const name = match[side];
  const roster = getRosterUrl(match.competition, match[`${side}TeamId`], match.date);
  const slug = roster && new URL(roster).pathname.match(/^\/club\/([^/]+)\//)?.[1];
  const aliases = roster || match.competition.startsWith('b') ? rosterAliases[`${match.competition}:${match[`${side}TeamId`]}`] ?? [] : [];
  return [name, ...(slug ? [slug.replaceAll('-', ' ')] : []), ...aliases];
}

function explicitDates(text) {
  const result = new Set();
  for (const match of text.matchAll(/\b(\d{1,2})[/.](\d{1,2})[/.](20\d{2})\b/g)) {
    for (const [day, month] of [[match[1], match[2]], [match[2], match[1]]]) {
      const value = `${match[3]}-${month.padStart(2, '0')}-${day.padStart(2, '0')}`;
      const date = new Date(`${value}T00:00:00Z`);
      if (Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value) result.add(value);
    }
  }
  for (const match of text.matchAll(/\b(20\d{2}-\d{2}-\d{2})\b/g)) result.add(match[1]);
  return result;
}

function officialMatchDescription(video) {
  if (video.channelId !== womenLeagueChannel || typeof video.description !== 'string') return;
  const found = /^Watch the Match Highlights from\s+(.+?)\s+vs\.?\s+(.+?),\s*(\d{1,2})\/(\d{1,2})\/(20\d{2})\s*$/im
    .exec(video.description);
  if (!found) return;
  const date = `${found[5]}-${found[3].padStart(2, '0')}-${found[4].padStart(2, '0')}`;
  const parsed = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return;
  return { names: [normalize(found[1]), normalize(found[2])], date };
}

export function selectYoutubeHighlights(items, competition) {
  const priority = item => {
    const index = publicChannels.findIndex(channel =>
      channel.url === item.sourceUrl && channel.competitions.includes(competition));
    return index < 0 ? publicChannels.length : index;
  };
  return [...items].sort((a, b) =>
    Date.parse(b.checkedAt) - Date.parse(a.checkedAt) || priority(a) - priority(b))[0];
}

export function associateYoutubeHighlights(matches, videos, checkedAt) {
  const result = new Map();
  const checkedDate = new Date(checkedAt);
  if (!Number.isFinite(checkedDate.getTime())) throw new Error('Data di verifica highlights non valida');
  const rome = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(checkedDate);
  const year = Number(rome.slice(0, 4)) - (Number(rome.slice(5, 7)) < 8 ? 1 : 0);
  const seasonStart = `${year}-08-01`;
  const seasonEnd = `${year + 1}-08-01`;
  for (const video of videos) {
    if (!/^[\w-]{11}$/.test(video.id ?? '') || !video.source || !isHighlight(video.title ?? '', video.description, video.channelId) ||
        typeof video.channelTitle !== 'string' || !video.channelTitle.trim()) continue;
    const correction = videoCorrections[video.id];
    const names = correction?.names?.map(normalize) ?? titleTeams(video.title);
    const described = officialMatchDescription(video);
    const officialDescription = described && correction?.date ? { ...described, date: correction.date } : described;
    const published = Date.parse(video.publishedAt);
    if (!Number.isFinite(published) || published > Date.parse(checkedAt)) continue;
    const dates = explicitDates(`${video.title}\n${video.description ?? ''}`);
    const publishedDay = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date(published));
    let candidates = !names ? [] : matches.filter(match => {
      if (!match.result || match.restingTeam || match.date < seasonStart || match.date >= seasonEnd ||
          !matchesSource(match, video.source)) return false;
      const days = (Date.parse(`${publishedDay}T00:00:00Z`) - Date.parse(`${match.date}T00:00:00Z`)) / 86400000;
      if (days < 0 || (days > 14 && !dates.has(match.date))) return false;
      const titleMatches = ['home', 'away'].map((side, index) =>
        matchesName(teamVariants(match, side), names[index]));
      if (!officialDescription) return titleMatches.every(Boolean);
      // La descrizione può essere rimasta quella di un'altra gara della giornata: con entrambe
      // le squadre nel titolo basta che la data coincida, se la descrizione non indica
      // un'altra gara dello stesso giorno con una delle due squadre (caso ambiguo).
      if (titleMatches.every(Boolean) && officialDescription.date === match.date &&
          !matches.some(other => other !== match && other.date === match.date &&
            other.competition === match.competition &&
            [other.homeTeamId, other.awayTeamId].some(id => id === match.homeTeamId || id === match.awayTeamId) &&
            ['home', 'away'].every((side, index) =>
              matchesName(teamVariants(other, side), officialDescription.names[index])))) return true;
      if (officialDescription.date !== match.date ||
          !['home', 'away'].every((side, index) =>
            matchesName(teamVariants(match, side), officialDescription.names[index]))) return false;
      return ['home', 'away'].every((side, index) =>
        titleMatches[index] || !matches.some(other => other.competition === match.competition &&
          ['home', 'away'].some(otherSide => other[`${otherSide}TeamId`] !== match[`${side}TeamId`] &&
            matchesName(teamVariants(other, otherSide), names[index]))));
    });
    if (names && !candidates.length && video.source.teams.length && !officialDescription) {
      candidates = matches.filter(match => {
        const days = (Date.parse(`${publishedDay}T00:00:00Z`) - Date.parse(`${match.date}T00:00:00Z`)) / 86400000;
        return match.result && !match.restingTeam && match.date >= seasonStart && match.date < seasonEnd &&
          days >= 0 && matchesClubVideo(match, video, names, days);
      });
    }
    if (!candidates.length && !officialDescription) {
      candidates = matches.filter(match => {
        const days = (Date.parse(`${publishedDay}T00:00:00Z`) - Date.parse(`${match.date}T00:00:00Z`)) / 86400000;
        return match.result && !match.restingTeam && days >= 0 && matchesStoryTitle(match, video, days);
      });
    }
    candidates = candidates.filter(match => fitsCompetition(match, video));
    if (candidates.length !== 1) continue;
    const matchId = candidates[0].id;
    if (!result.has(matchId)) result.set(matchId, []);
    const items = result.get(matchId);
    if (!items.some(item => item.id === video.id)) {
      items.push({ id: video.id, channel: video.channelTitle.trim().slice(0, 100),
        sourceUrl: video.source.url, checkedAt });
    }
  }
  for (const [matchId, items] of result) {
    const match = matches.find(item => item.id === matchId);
    result.set(matchId, [selectYoutubeHighlights(items, match.competition)]);
  }
  return result;
}
