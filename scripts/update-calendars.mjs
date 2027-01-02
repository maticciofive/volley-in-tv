import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { fetchText } from './fetch-text.mjs';
import { createSourceTracker } from './source-status.mjs';
import { createLimitedFetch, orderByTurn } from './source-turns.mjs';
import { parsePallavoloCalendar, parsePallavoloStandings } from './pallavolo-source.mjs';
import { saveForecastSnapshots } from '../src/forecast-snapshots.ts';
import { saveTeamSnapshots, SNAPSHOT_DAYS_AHEAD } from '../src/team-snapshots.ts';
import { serializeFeed } from './feed-file.mjs';
import { youtubeCheckDue } from './refresh-policy.mjs';
import { associateYoutubeVideos, fetchSpikeVideos, fetchYoutubeVideos } from './youtube-source.mjs';
import { associateYoutubeHighlights, fetchYoutubeHighlights, selectYoutubeHighlights } from './youtube-highlights.mjs';
import { HIGHLIGHT_MAX_AGE, isYoutubeHighlight, isYoutubeVideo } from '../src/youtube-streams.ts';
import { retainPreviousResults } from './live-results.mjs';
import { writeFeedManifest } from './feed-manifest.mjs';
import { archiveSeason } from './season-archive.mjs';
import { matchesOfSeason, seasonLabel } from '../src/seasons.ts';
import { mergeCalendarFromDate } from './calendar-merge.mjs';
import { isCevFixtureReady, romeTimeFromLocal, updateEuropeanCups } from './european-cups.mjs';
import {
  parseLegacyLeaguePage, mergeLegacyLeagueMatches, findUniqueTeamPrefix,
  parseFemaleScoreAndLink, mergeFemaleCalendarResults, validateLegacyFixtures,
} from './lega-volley-source.mjs';
import { applyVenueChanges } from './venue-changes.mjs';
import { applyLeagueStandings } from './league-standings.mjs';

const seasonStartYear = new Date().getUTCMonth() >= 7
  ? new Date().getUTCFullYear()
  : new Date().getUTCFullYear() - 1;

async function fetchLegacyLeague(championship, { cup = false } = {}) {
  const url = `https://ww2.legavolley.it/Calendario.asp?Anno=${seasonStartYear}&IdCampionato=${championship}`;
  const parse = (html, phase) => parseLegacyLeaguePage(html, championship, seasonStartYear, phase, { allowEmpty: cup });
  const initial = parse(await fetchText(url, { encoding: 'windows-1252' }));
  const pages = await Promise.all(initial.phases.map(async phase =>
    parse(await fetchText(`${url}&IdFase=${phase}`, { encoding: 'windows-1252' }), phase)));
  return pages.flatMap(page => page.matches);
}

function decodeHtml(text) {
  return text
    .replace(/&#x([0-9a-f]+);/gi, (_, value) => String.fromCodePoint(Number.parseInt(value, 16)))
    .replace(/&#(\d+);/g, (_, value) => String.fromCodePoint(Number(value)))
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&apos;/g, "'");
}

function textContent(html) {
  return decodeHtml(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
}

function makeDate(year, month, day) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const fipavCalendarGroups = [
  ['A1', 'M', 'U'],
  ['A2', 'M', 'U'],
  ...['A', 'B'].map(group => ['A3', 'M', group]),
  ...['A', 'B'].map(group => ['A3', 'F', group]),
  ...Array.from({ length: 8 }, (_, index) => ['B', 'M', String.fromCharCode(65 + index)]),
  ...Array.from({ length: 4 }, (_, index) => ['B1', 'F', String.fromCharCode(65 + index)]),
  ...['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'L'].map(group => ['B2', 'F', group]),
];

const fipavCupGroups = [
  { series: 'CIB', gender: 'M', group: '1', tournament: 'Coppa Italia B Maschile' },
  { series: 'CIB1', gender: 'F', group: '1', tournament: 'Coppa Italia B1 Femminile' },
  { series: 'CIB2', gender: 'F', group: '1', tournament: 'Coppa Italia B2 Femminile' },
];

const standingsGroups = [
  ...fipavCalendarGroups,
  ['A1', 'F', 'U'],
  ['A2', 'F', 'U'],
];

function getCompetitionKey(series, gender) {
  const competition = {
    'A1:M': 'superlega',
    'A1:F': 'a1f',
    'A2:M': 'a2m',
    'A2:F': 'a2f',
    'A3:M': 'a3m',
    'A3:F': 'a3f',
    'B:M': 'bm',
    'CIB:M': 'bm',
    'B1:F': 'b1f',
    'CIB1:F': 'b1f',
    'B2:F': 'b2f',
    'CIB2:F': 'b2f',
  }[`${series}:${gender}`];
  if (!competition) throw new Error(`Categoria FIPAV non supportata: ${series}/${gender}`);
  return competition;
}

function normalizeTeamName(name) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function getMeaningfulTeamTokens(name) {
  const genericTokens = new Set(['asd', 'arl', 'srl', 'ssd', 'sport', 'volley']);
  return new Set(
    normalizeTeamName(name)
      .split(' ')
      .filter(token => token.length > 2 && !genericTokens.has(token))
  );
}

function findStandingsTeam(name, teams) {
  const normalizedName = normalizeTeamName(name);
  const exactMatches = teams.filter(team => normalizeTeamName(team.name) === normalizedName);
  if (exactMatches.length === 1) return exactMatches[0];
  if (exactMatches.length > 1) return undefined;

  const tokens = getMeaningfulTeamTokens(name);
  const candidates = teams.map(team => {
    const sharedTokens = [...tokens].filter(token => getMeaningfulTeamTokens(team.name).has(token));
    return { team, sharedTokens };
  }).sort((a, b) => b.sharedTokens.length - a.sharedTokens.length);
  const best = candidates[0];
  const second = candidates[1];
  if (!best || best.sharedTokens.length === 0 ||
      (best.sharedTokens.length === 1 && best.sharedTokens[0].length < 6) ||
      (second && second.sharedTokens.length === best.sharedTokens.length)) {
    return undefined;
  }
  return best.team;
}

async function parseLegaFemminileMatches(html, competition, {
  tournament,
  group = 'U',
  allowEmpty = false,
} = {}) {
  const tables = html.matchAll(/<table\b[^>]*class=["'][^"']*\brisultati\b[^"']*["'][^>]*>([\s\S]*?)<\/table>/gi);
  const matches = [];
  const today = new Date().toISOString().slice(0, 10);

  for (const [, table] of tables) {
    const headings = [...table.matchAll(/<th\b[^>]*>([\s\S]*?)<\/th>/gi)]
      .map(([, heading]) => textContent(heading));
    const id = headings[0]?.match(/#(\d+)/)?.[1];
    const dateMatch = headings[1]?.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
    const time = headings[2];
    const teams = [...table.matchAll(/<td\b[^>]*colspan=["']7["'][^>]*>([\s\S]*?)<\/td>/gi)]
      .map(([, team]) => textContent(team));
    if (!id || !dateMatch || !/^\d{2}:\d{2}$/.test(time ?? '') || teams.length < 2 || !teams[0] || !teams[1]) continue;

    const [, day, month, year] = dateMatch;
    const date = makeDate(Number(year), Number(month), Number(day));
    const parsedScore = parseFemaleScoreAndLink(table);
    let result = parsedScore.result;
    const { detailUrl } = parsedScore;
    if (date < today && detailUrl && !result) {
      try {
        const matchCenterHtml = await fetchText(detailUrl);
        const scoreTable = matchCenterHtml.match(/<table\b[^>]*class=["'][^"']*table-set[^"']*punteggio[^"']*["'][\s\S]*?<\/table>/i)?.[0];
        const scoreSpans = scoreTable?.match(/<span>(\d+)<\/span><span>(\d+)<\/span>/i);
        if (scoreSpans && Math.max(Number(scoreSpans[1]), Number(scoreSpans[2])) === 3 &&
            Math.min(Number(scoreSpans[1]), Number(scoreSpans[2])) <= 2) {
          result = {
            homeSets: Number(scoreSpans[2]),
            awaySets: Number(scoreSpans[1]),
          };
        }
      } catch (error) {
        console.warn(`Dettagli LVF non disponibili per ${id}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
    const broadcasterImages = [...table.matchAll(/<img\b[^>]*src=["'][^"']*\/img\/tv\/([^/"']+)["'][^>]*>/gi)]
      .map(([, filename]) => filename.replace(/\.png$/i, '').toLowerCase());
    const broadcasters = broadcasterImages.map(name => ({
      'rai-sport': 'Rai Sport',
      dazn: 'DAZN',
      aws: 'AWSN',
      awsn: 'AWSN',
      volitv: 'Volleyball World TV',
      'tv-start': 'TV Start',
      douyin: 'Douyin',
      'youtube-no-ita': 'YouTube',
      'youtube-worldwide': 'YouTube',
      'sportcast-taiwan': 'Sportcast',
    }[name] ?? name))
      .filter((name, index, list) => list.indexOf(name) === index);

    matches.push({
      id: `lvf-${competition}-${id}`,
      date,
      time,
      home: teams[0],
      away: teams[1],
      venue: headings[3] ?? '',
      competition,
      group,
      round: tournament ? 'Coppa Italia' : 'Giornata non disponibile',
      ...(tournament && { tournament }),
      ...(result && { result }),
      ...(detailUrl && { detailUrl }),
      ...(broadcasters.length > 0 && {
        tv: broadcasters[0],
        ...(broadcasters.length > 1 && { streaming: broadcasters.slice(1) }),
      }),
    });
  }
  if (matches.length === 0 && !allowEmpty) {
    throw new Error(`Nessuna partita leggibile nel calendario Lega Volley Femminile ${competition}`);
  }
  return matches;
}

async function fetchFipavGroup(series, gender, group, {
  tournament,
} = {}) {
  const url = `https://media.myvolley.net/public/json/${seasonStartYear}/${series}/${gender}/${group}/calendario.json`;
  const body = await fetchText(url);
  const payload = JSON.parse(body);
  const calendar = payload?.data;
  if (!Array.isArray(calendar?.matches) || calendar.matches.length === 0) {
    throw new Error(`Calendario FIPAV vuoto o non valido: ${url}`);
  }
  const competition = getCompetitionKey(series, gender);

  const firstDateByRound = new Map();
  for (const match of calendar.matches) {
    const team1 = match.team1?.name?.trim().toUpperCase();
    const team2 = match.team2?.name?.trim().toUpperCase();
    const [day, month, year] = String(match.date ?? '').split('/');
    if (!team1 || !team2 || team1 === 'RIPOSA' || team2 === 'RIPOSA' || !day || !month || !year) continue;
    const round = String(match.day ?? 'Calendario');
    const date = makeDate(Number(year), Number(month), Number(day));
    const firstDate = firstDateByRound.get(round);
    if (!firstDate || date < firstDate) firstDateByRound.set(round, date);
  }

  return calendar.matches
    .filter(match => !(
      match.team1?.name?.trim().toUpperCase() === 'RIPOSA' &&
      match.team2?.name?.trim().toUpperCase() === 'RIPOSA'
    ))
    .map(match => {
    const [day, month, year] = String(match.date ?? '').split('/');
    if (!day || !month || !year || !match.team1?.name || !match.team2?.name) {
      throw new Error(`Partita FIPAV incompleta nel calendario: ${url}`);
    }
    const team1IsResting = match.team1.name.trim().toUpperCase() === 'RIPOSA';
    const team2IsResting = match.team2.name.trim().toUpperCase() === 'RIPOSA';
    const restingTeam = team1IsResting
      ? match.team2.name
      : team2IsResting
        ? match.team1.name
        : undefined;
    const homeSets = Number(match['team1-setwin'] ?? 0);
    const awaySets = Number(match['team2-setwin'] ?? 0);
    const setPoints = Array.isArray(match.pt_a) && Array.isArray(match.pt_b)
      ? match.pt_a.slice(0, match.pt_b.length).map((home, index) => ({
          home: Number(home),
          away: Number(match.pt_b[index]),
        })).filter(set => Number.isFinite(set.home) && Number.isFinite(set.away))
      : undefined;
    const sourceDate = makeDate(Number(year), Number(month), Number(day));
    const round = String(match.day ?? 'Calendario');
    const roundStartDate = firstDateByRound.get(round) ?? sourceDate;
    return {
      id: `fipav-${series}-${gender}-${group}-${match.id}`,
      date: restingTeam ? roundStartDate : sourceDate,
      time: restingTeam ? '' : String(match.time ?? '').replace('.', ':'),
      home: restingTeam ?? match.team1.name,
      away: restingTeam ? '' : match.team2.name,
      homeTeamId: restingTeam
        ? String((team1IsResting ? match.team2 : match.team1).id ?? (team1IsResting ? match.team2 : match.team1).code ?? '')
        : String(match.team1.id ?? match.team1.code ?? ''),
      ...(!restingTeam && {
        awayTeamId: String(match.team2.id ?? match.team2.code ?? ''),
      }),
      venue: [match.stadium, match['stadium-city']].filter(Boolean).join(', '),
      competition,
      group: tournament ? 'Coppa Italia' : group,
      round: `${round} - Girone ${group}`,
      ...(tournament && { tournament }),
      ...(restingTeam && { restingTeam }),
      ...(match.played && (homeSets > 0 || awaySets > 0) && {
        result: {
          homeSets,
          awaySets,
          ...(setPoints?.length > 0 && { setPoints }),
        },
      }),
    };
    });
}

async function fetchFipavCupCalendar({ series, gender, group, tournament }) {
  try {
    return await fetchFipavGroup(series, gender, group, { tournament });
  } catch (error) {
    if (!(error instanceof Error) || error.status !== 404) throw error;
    console.warn(`Calendario ${tournament} ${seasonLabel(seasonStartYear)} non ancora pubblicato.`);
    return [];
  }
}

async function fetchFipavCupCalendars() {
  return (await Promise.all(fipavCupGroups.map(fetchFipavCupCalendar))).flat();
}

async function fetchFipavCalendars(groups, tracker, previous, guardedFetch) {
  const results = [];
  for (let index = 0; index < groups.length; index += 2) {
    const batch = groups.slice(index, index + 2);
    results.push(...await Promise.all(batch.map(([series, gender, group]) => {
      const competition = getCompetitionKey(series, gender);
      const fallback = previous?.matches.filter(match =>
        match.competition === competition && match.group === group && !match.tournament
      );
      return tracker.load(
        `calendar:${series}:${gender}:${group}`,
        `Calendario FIPAV ${series} ${gender}, girone ${group}`,
        async () => {
          const matches = await guardedFetch(() => fetchFipavGroup(series, gender, group));
          if (['B', 'B1', 'B2'].includes(series)) {
            const rounds = new Set(matches.map(match => Number(match.round.match(/Giornata (\d+)/)?.[1])).filter(Number.isFinite));
            if (rounds.size < 26) throw new Error(`Calendario ${series}/${gender}/${group} incompleto: ${rounds.size} giornate`);
          }
          return matches;
        },
        fallback?.length ? fallback : undefined,
      );
    })));
    if (index + 2 < groups.length) await new Promise(resolve => setTimeout(resolve, 300));
  }

  return results.flat();
}

async function fetchStandings(tracker, previous, guardedFetch) {
  const tables = [];
  for (let index = 0; index < standingsGroups.length; index += 2) {
    const batch = standingsGroups.slice(index, index + 2);
    const fetchedTables = await Promise.all(batch.map(async ([series, gender, group]) => tracker.load(
      `standings:${series}:${gender}:${group}`,
      `Classifica FIPAV ${series} ${gender}, girone ${group}`,
      async () => guardedFetch(async () => {
      const url = `https://media.myvolley.net/public/json/${seasonStartYear}/${series}/${gender}/${group}/classifica.json`;
      const payload = JSON.parse(await fetchText(url));
      const sourceTeams = payload?.data?.teams;
      if (!Array.isArray(sourceTeams) || sourceTeams.length === 0) {
        throw new Error(`Classifica FIPAV vuota o non valida: ${url}`);
      }
      const teams = sourceTeams
        .filter(row => row.team?.name?.trim().toUpperCase() !== 'RIPOSA')
        .map(row => {
          const id = String(row.team?.id ?? row.team?.code ?? '');
          const name = row.team?.name?.trim();
          const position = Number(row.position);
          if (!id || !name || !Number.isInteger(position) || position < 1) {
            throw new Error(`Squadra incompleta nella classifica FIPAV: ${url}`);
          }
          return {
            id,
            name,
            position,
            points: Number(row.points ?? 0),
            played: Number(row.played ?? 0),
            won: Number(row.won ?? 0),
            lost: Number(row.lost ?? 0),
            recent: [],
          };
        });
      if (teams.length === 0) throw new Error(`Classifica FIPAV senza squadre: ${url}`);
      const standingsUrl = series === 'A1' && gender === 'F'
        ? `https://www.legavolleyfemminile.it/classifica/?campionato=710339&stagione=${seasonStartYear}`
        : series === 'A2' && gender === 'F'
          ? `https://www.legavolleyfemminile.it/classifica/?campionato=710340&stagione=${seasonStartYear}`
          : `https://www.federvolley.it/campionati/serie-a-b#classifica/${seasonStartYear}/${series}/${gender}/${group}`;
      return {
        competition: getCompetitionKey(series, gender),
        series,
        gender,
        group,
        groupName: group === 'U' ? 'Unico' : group,
        title: payload.data.title ?? 'Classifica generale',
        url: standingsUrl,
        teams,
      };
      }),
      previous?.standings.find(table => table.series === series && table.gender === gender && table.group === group),
      null,
    )));
    tables.push(...fetchedTables.filter(Boolean));
    if (index + 2 < standingsGroups.length) await new Promise(resolve => setTimeout(resolve, 300));
  }

  return tables;
}

function updateRecentResults(tables, historyMatches) {
  const standingsByTeam = new Map();
  for (const table of tables) {
    for (const team of table.teams) {
      standingsByTeam.set(`${table.competition}:${table.group}:${team.id}`, team);
    }
  }

  const recentByTeam = new Map();
  for (const match of historyMatches) {
    if (!match.result || match.restingTeam || !match.homeTeamId || !match.awayTeamId) continue;
    const addResult = (teamId, opponent, teamSets, opponentSets, isHome) => {
      const key = `${match.competition}:${match.group}:${teamId}`;
      if (!standingsByTeam.has(key)) return;
      if (!recentByTeam.has(key)) recentByTeam.set(key, []);
      recentByTeam.get(key).push({
        date: match.date,
        time: match.time,
        opponent,
        teamSets,
        opponentSets,
        isHome,
      });
    };
    addResult(match.homeTeamId, match.away, match.result.homeSets, match.result.awaySets, true);
    addResult(match.awayTeamId, match.home, match.result.awaySets, match.result.homeSets, false);
  }

  for (const table of tables) {
    for (const team of table.teams) {
      const key = `${table.competition}:${table.group}:${team.id}`;
      team.recent = (recentByTeam.get(key) ?? [])
        .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time))
        .slice(0, 5);
    }
  }
}

function attachLeagueTeamIds(matches, standings) {
  return matches.map(match => {
    if (/^vincente gara\b/i.test(match.home) || /^vincente gara\b/i.test(match.away)) {
      return match;
    }
    const table = standings.find(entry =>
      entry.competition === match.competition && entry.group === 'U'
    );
    // A inizio stagione il calendario può uscire prima della classifica: le squadre si abbinano dopo.
    if (!table) return match;
    if (match.homeTeamId && match.awayTeamId &&
        table.teams.some(team => team.id === match.homeTeamId) &&
        table.teams.some(team => team.id === match.awayTeamId)) return match;
    const home = findStandingsTeam(match.home, table.teams);
    const away = findStandingsTeam(match.away, table.teams);
    if (!home || !away) {
      throw new Error(
        `Squadra Lega Volley Femminile non associata alla classifica FIPAV: ${match.home} - ${match.away}`
      );
    }
    return {
      ...match,
      homeTeamId: home.id,
      awayTeamId: away.id,
    };
  });
}

function parseLegaVolleyDateTime(value) {
  const normalized = textContent(value).toLowerCase();
  const dateMatch = normalized.match(/(?:lun|mar|mer|gio|ven|sab|dom)\.?\s*(\d{1,2})\s+([a-zà]+)/i);
  const time = normalized.match(/\bore\s*(\d{1,2}:\d{2})\b/i)?.[1] ?? '';
  if (!dateMatch) throw new Error(`Data non leggibile nel calendario Lega Volley: ${value}`);

  const months = {
    gen: 1, feb: 2, mar: 3, apr: 4, mag: 5, giu: 6,
    lug: 7, ago: 8, set: 9, ott: 10, nov: 11, dic: 12,
  };
  const day = Number(dateMatch[1]);
  const month = months[dateMatch[2].slice(0, 3)];
  if (!month || day < 1 || day > 31) {
    throw new Error(`Data non valida nel calendario Lega Volley: ${value}`);
  }
  const year = month >= 8 ? seasonStartYear : seasonStartYear + 1;
  return {
    date: makeDate(year, month, day),
    time,
  };
}

function getLegaVolleyRound(html) {
  const roundButtons = [...html.matchAll(
    /<button\b([^>]*\bdata-round="[^"]+"[^>]*)>([\s\S]*?)<\/button>/gi
  )];
  const selectedRound = roundButtons.find(([, attributes]) => /\bactive\b/i.test(attributes)) ??
    roundButtons[0];
  return textContent((selectedRound?.[2] ?? '').split(/<small\b/i)[0]) || 'Coppa Italia';
}

function parseLegaVolleyCupMatches(html, cup) {
  const round = getLegaVolleyRound(html);
  const cards = [...html.matchAll(
    /<article\b(?=[^>]*\bmatch-card\b)[^>]*>[\s\S]*?<\/article>/gi
  )].map(([card]) => card);

  return cards.map(card => {
    const id = card.match(/\bdata-match-id=["']([^"']+)["']/i)?.[1];
    const teamRows = [...card.matchAll(/<div\b[^>]*class=["'][^"']*\bmatch-team\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi)]
      .map(([, row]) => row);
    const teams = teamRows.map(row =>
      textContent(row.match(/<a\b[^>]*>([\s\S]*?)<\/a>/i)?.[1] ?? '')
    );
    const schedule = card.match(/<div\b[^>]*class=["'][^"']*\bmatch-foot\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1];
    const { date, time } = parseLegaVolleyDateTime(schedule ?? '');
    const setCounts = teamRows.map(row =>
      Number(row.match(/<strong\b[^>]*>(\d+)<\/strong>/i)?.[1] ?? 0)
    );
    const venue = textContent(card.match(/<i\b[^>]*>\s*IMPIANTO:\s*([\s\S]*?)<\/i>/i)?.[1] ?? '');
    const broadcasterMarkup = card.match(
      /<span\b[^>]*class=["'][^"']*\bmatch-broadcasters\b[^"']*["'][^>]*>([\s\S]*?)<\/span>/i
    )?.[1] ?? '';
    const broadcasters = [...broadcasterMarkup.matchAll(/<a\b[^>]*title=["']([^"']+)["']/gi)]
      .map(([, name]) => textContent(name))
      .filter((name, index, list) => name && list.indexOf(name) === index);

    if (!id || teams.length !== 2 || !teams[0] || !teams[1]) {
      throw new Error(`Partita incompleta nel calendario Lega Volley ${cup.name}`);
    }

    return {
      id: `legavolley-cup-${cup.id}-${id}`,
      date,
      time,
      home: teams[0],
      away: teams[1],
      venue,
      competition: cup.competition,
      group: 'Coppa Italia',
      round,
      tournament: cup.name,
      detailUrl: `https://www.legavolley.it/match/${encodeURIComponent(id)}/`,
      ...(setCounts.length === 2 && setCounts[0] + setCounts[1] >= 3 && {
        result: { homeSets: setCounts[0], awaySets: setCounts[1] },
      }),
      ...(broadcasters.length > 0 && {
        tv: broadcasters[0],
        ...(broadcasters.length > 1 && { streaming: broadcasters.slice(1) }),
      }),
    };
  });
}

async function fetchLegaVolleyCupMatches() {
  const cups = [
    { id: '1015', competition: 'superlega', name: 'Coppa Italia SuperLega' },
    { id: '1017', competition: 'a2m', name: 'Coppa Italia Serie A2' },
    { id: '1016', competition: 'a3m', name: 'Coppa Italia Serie A3' },
  ];

  const matches = [];
  for (const cup of cups) {
    const initialUrl = `https://www.legavolley.it/calendario/?stagione=${seasonStartYear}&campionato=${cup.id}`;
    const initialHtml = await fetchText(initialUrl);
    const roundUrls = [...initialHtml.matchAll(
      /<button\b([^>]*\bdata-round="[^"]+"[^>]*)>/gi
    )]
      .map(([, attributes]) => attributes.match(/\bdata-lvsa-url=["']([^"']+)["']/i)?.[1])
      .filter(Boolean)
      .map(url => new URL(decodeHtml(url), initialUrl).toString());
    const urls = [...new Set([initialUrl, ...roundUrls])];
    const pages = await Promise.all(urls.map(fetchText));
    const cupMatches = pages.flatMap(page => parseLegaVolleyCupMatches(page, cup));
    const uniqueMatches = [...new Map(cupMatches.map(match => [match.id, match])).values()];

    if (uniqueMatches.length === 0 && !/nessuna gara disponibile/i.test(initialHtml)) {
      throw new Error(`Calendario ufficiale della ${cup.name} non leggibile`);
    }
    matches.push(...uniqueMatches);
  }
  return matches;
}

async function fetchLegaVolleyRegularMatches(series, group, standings, previousMatches) {
  const leagueId = series === 'A1' ? '999' : series === 'A2' ? '1000' : group === 'A' ? '1001' : '1002';
  const competition = getCompetitionKey(series, 'M');
  const url = `https://www.legavolley.it/calendario/?stagione=${seasonStartYear}&campionato=${leagueId}`;
  const initialHtml = await fetchText(url);
  const roundUrls = [...initialHtml.matchAll(/<button\b([^>]*\bdata-round="[^"]+"[^>]*)>/gi)]
    .map(([, attributes]) => attributes.match(/\bdata-lvsa-url=["']([^"']+)["']/i)?.[1])
    .filter(Boolean)
    .map(roundUrl => new URL(decodeHtml(roundUrl), url).toString());
  if (roundUrls.length === 0) throw new Error(`Giornate Lega Volley non disponibili: ${url}`);
  const pages = await mapInBatches([...new Set(roundUrls)], 2, fetchText);
  const leagueMatches = [...new Map(pages.flatMap(page =>
    parseLegaVolleyCupMatches(page, { id: leagueId, competition, name: 'Campionato' })
  ).map(match => [match.id, match])).values()];
  const table = standings.find(entry => entry.competition === competition && entry.group === group);
  if (!table) throw new Error(`Classifica non disponibile per ${series}/M/${group}`);
  const regularMatches = previousMatches.filter(match => !match.restingTeam);
  const roundCount = Math.max(...regularMatches.map(match => Number(match.round.match(/Giornata (\d+)/)?.[1] ?? 0)));
  if (!roundCount || roundCount % 2 !== 0) throw new Error(`Giornate FIPAV non verificabili per ${series}/M/${group}`);
  const used = new Set();
  const findTeam = name => {
    const matched = findStandingsTeam(name, table.teams);
    if (matched) return matched;
    const tokens = getMeaningfulTeamTokens(name);
    const candidates = table.teams.filter(team =>
      [...getMeaningfulTeamTokens(team.name)].some(token => token.length >= 5 && tokens.has(token))
    );
    return candidates.length === 1 ? candidates[0] : undefined;
  };
  const matches = leagueMatches.map(match => {
    const home = findTeam(match.home);
    const away = findTeam(match.away);
    const candidates = regularMatches.filter(old =>
      old.homeTeamId === home?.id && old.awayTeamId === away?.id
    );
    if (!home || !away || candidates.length !== 1 || used.has(candidates[0].id)) {
      throw new Error(`Partita Lega non associabile con certezza: ${match.home} - ${match.away}`);
    }
    const old = candidates[0];
    const round = match.round.match(/^(\d+)\D+giornata\s+(andata|ritorno)/i);
    const roundNumber = round && Number(round[1]) + (round[2].toLowerCase() === 'ritorno' ? roundCount / 2 : 0);
    if (!roundNumber || roundNumber !== Number(old.round.match(/Giornata (\d+)/)?.[1])) {
      throw new Error(`Giornata Lega non associabile con certezza: ${match.home} - ${match.away}`);
    }
    if (old.result && !match.result) throw new Error(`Risultato Lega assente: ${match.home} - ${match.away}`);
    used.add(old.id);
    const { tournament, ...regularMatch } = match;
    return {
      ...regularMatch,
      id: old.id,
      homeTeamId: home.id,
      awayTeamId: away.id,
      group,
      round: old.round,
      ...(match.result && old.result?.setPoints &&
        match.result.homeSets === old.result.homeSets && match.result.awaySets === old.result.awaySets && {
          result: { ...match.result, setPoints: old.result.setPoints },
        }),
    };
  });
  if (matches.length !== regularMatches.length) {
    throw new Error(`Calendario Lega ${series}/M/${group} incompleto: ${matches.length}/${regularMatches.length}`);
  }
  return [...matches, ...previousMatches.filter(match => match.restingTeam)];
}

async function fetchLegaFemminileCupMatches(standings) {
  const cups = [
    {
      series: '1',
      competition: 'a1f',
      name: 'Coppa Italia Serie A1',
      eventUrl: 'https://www.legavolleyfemminile.it/eventi-coppa-italia-a1/',
    },
    {
      series: '2',
      competition: 'a2f',
      name: 'Coppa Italia Serie A2',
      eventUrl: 'https://www.legavolleyfemminile.it/eventi-coppa-italia-serie-a2/',
    },
  ];

  const matches = [];
  for (const cup of cups) {
    const seasonUrl = `https://www.legavolleyfemminile.it/calendario/?serie=${cup.series}&stagione=${seasonStartYear}`;
    const seasonHtml = await fetchText(seasonUrl);
    const cupLink = [...seasonHtml.matchAll(
      /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
    )]
      .find(([, href, label]) =>
        href.includes('/calendario/') && /coppa\s+italia/i.test(textContent(label))
      )?.[1];

    if (!cupLink) {
      const eventHtml = await fetchText(cup.eventUrl);
      const eventMatches = await parseLegaFemminileMatches(eventHtml, cup.competition, {
        tournament: cup.name,
        group: 'Coppa Italia',
        allowEmpty: true,
      });
      matches.push(...attachLeagueTeamIds(eventMatches, standings));
      continue;
    }

    const calendarUrl = new URL(decodeHtml(cupLink), seasonUrl);
    calendarUrl.searchParams.set('stagione', String(seasonStartYear));
    calendarUrl.searchParams.set('giornata', 'tutte');
    const resultsUrl = new URL(calendarUrl);
    resultsUrl.pathname = '/risultati/';

    const [calendarMatches, resultMatches] = await Promise.all([
      parseLegaFemminileMatches(await fetchText(calendarUrl), cup.competition, {
        tournament: cup.name,
        group: 'Coppa Italia',
        allowEmpty: true,
      }),
      parseLegaFemminileMatches(await fetchText(resultsUrl), cup.competition, {
        tournament: cup.name,
        group: 'Coppa Italia',
        allowEmpty: true,
      }),
    ]);
    matches.push(...attachLeagueTeamIds(mergeFemaleCalendarResults(calendarMatches, resultMatches), standings));
  }
  return matches;
}

function findStandingsEntry(name, standings, competition) {
  const eligibleTables = standings.filter(table => table.competition === competition);
  const aliases = new Map([
    ['lube j p myne civitanova', 'CUCINE LUBE CIVITAN.MC'],
  ]);
  const team = findStandingsTeam(
    aliases.get(normalizeTeamName(name)) ?? name,
    eligibleTables.flatMap(table => table.teams)
  );
  if (!team) return undefined;
  const table = eligibleTables.find(entry => entry.teams.some(candidate => candidate.id === team.id));
  return table ? { table, team } : undefined;
}

function attachDomesticCupTeamIds(matches, standings) {
  return matches.map(match => {
    const home = findStandingsEntry(match.home, standings, match.competition);
    const away = findStandingsEntry(match.away, standings, match.competition);
    if (!home || !away) {
      throw new Error(
        `Squadra Lega Volley non associata alla classifica FIPAV: ${match.home} - ${match.away}`
      );
    }
    return {
      ...match,
      homeTeamId: home.team.id,
      awayTeamId: away.team.id,
    };
  });
}

function parseCevSetPoints(value) {
  return [...String(value ?? '').matchAll(/(\d+)-(\d+)/g)]
    .map(([, home, away]) => ({ home: Number(home), away: Number(away) }));
}

function getRomeDateTime(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    throw new Error(`Data CEV non valida: ${value}`);
  }
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const part = key => parts.find(entry => entry.type === key)?.value;
  return {
    date: `${part('year')}-${part('month')}-${part('day')}`,
    time: `${part('hour')}:${part('minute')}`,
  };
}

function createCevMatch(match, {
  source,
  competitionName,
  gender,
  standings,
  dateTimeIsUtc = false,
}) {
  const home = match.HomeTeam?.Name?.trim();
  const away = match.AwayTeam?.Name?.trim();
  const homeIsItalian = match.HomeTeam?.NationId === 'ITA';
  const awayIsItalian = match.AwayTeam?.NationId === 'ITA';
  if (!home || !away || (!homeIsItalian && !awayIsItalian)) {
    throw new Error(`Partita CEV non valida o senza squadra italiana: ${match.MatchId}`);
  }

  const preferredCompetition = gender === 'M' ? 'superlega' : 'a1f';
  const homeEntry = homeIsItalian
    ? findStandingsEntry(home, standings, preferredCompetition)
    : undefined;
  const awayEntry = awayIsItalian
    ? findStandingsEntry(away, standings, preferredCompetition)
    : undefined;
  const competition = homeEntry?.table.competition ?? awayEntry?.table.competition ?? preferredCompetition;
  const dateAndTime = dateTimeIsUtc
    ? getRomeDateTime(match.MatchStartDateTimeUTC)
    : romeTimeFromLocal(match.MatchDateTime, match.HomeTeam.NationId);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateAndTime.date) || !/^\d{2}:\d{2}$/.test(dateAndTime.time)) {
    throw new Error(`Data o orario CEV non validi per la partita ${match.MatchId}`);
  }

  const homeSets = Number(match.HomeTeam.Score);
  const awaySets = Number(match.AwayTeam.Score);
  const result = homeSets + awaySets >= 3
    ? {
        homeSets,
        awaySets,
        ...(parseCevSetPoints(match.SetsFormatted).length > 0 && {
          setPoints: parseCevSetPoints(match.SetsFormatted),
        }),
      }
    : undefined;
  const round = [
    match.MatchName ?? match.MatchNumber,
    match.PhaseName,
    match.GroupPool ?? match.PoolName,
  ].filter(Boolean).join(' · ');
  const id = `cev-${source}-${match.MatchId}`;
  const venue = match.StadiumInformation ?? match.Stadium ?? match.Location ?? '';

  if (homeIsItalian && !homeEntry) {
    console.warn(`Squadra CEV non associata alla classifica ${competition}: ${home}`);
  }
  if (awayIsItalian && !awayEntry) {
    console.warn(`Squadra CEV non associata alla classifica ${competition}: ${away}`);
  }

  return {
    id,
    date: dateAndTime.date,
    time: dateAndTime.time,
    home,
    away,
    homeTeamId: homeEntry?.team.id ?? `cev-team-${normalizeTeamName(home)}`,
    awayTeamId: awayEntry?.team.id ?? `cev-team-${normalizeTeamName(away)}`,
    venue,
    competition,
    group: 'Coppe Europee',
    round: round || competitionName,
    tournament: match.Competition ?? competitionName,
    ...(result && { result }),
  };
}

async function fetchCevMatchDetail(url) {
  const html = await fetchText(url);
  const endpoint = html.match(/data-score-endpoint=["']([^"']+)["']/i)?.[1];
  if (!endpoint) throw new Error(`Endpoint risultati CEV non trovato: ${url}`);
  const payload = JSON.parse(await fetchText(new URL(decodeHtml(endpoint), url).toString()));
  if (!payload.MatchId || !payload.HomeTeam?.Name || !payload.AwayTeam?.Name) {
    throw new Error(`Dettaglio partita CEV incompleto: ${url}`);
  }
  return payload;
}

async function mapInBatches(items, batchSize, callback) {
  const results = [];
  for (let index = 0; index < items.length; index += batchSize) {
    results.push(...await Promise.all(items.slice(index, index + batchSize).map(callback)));
  }
  return results;
}

async function fetchCevChampionsLeagueMatches(standings) {
  const competitions = [
    { gender: 'M', page: 'men', key: 'champions-league-men', name: `CEV Champions League ${seasonStartYear + 1} | Men` },
    { gender: 'F', page: 'women', key: 'champions-league-women', name: `CEV Champions League ${seasonStartYear + 1} | Women` },
  ];
  const matches = [];

  for (const competition of competitions) {
    const html = await fetchText(`https://championsleague.cev.eu/en/${competition.page}`);
    const endpoints = [...new Set([...html.matchAll(/data-score-endpoint=["']([^"']+)["']/gi)]
      .map(([, endpoint]) => new URL(decodeHtml(endpoint), 'https://championsleague.cev.eu').toString()))];
    if (endpoints.length === 0) {
      throw new Error(`Calendario CEV Champions League ${competition.gender} senza endpoint risultati`);
    }

    const resultLists = await Promise.all(endpoints.map(async endpoint => {
      const payload = JSON.parse(await fetchText(endpoint));
      if (!Array.isArray(payload.Pools)) {
        throw new Error(`Risultati CEV Champions League ${competition.gender} non validi`);
      }
      return payload.Pools.flatMap(pool =>
        (pool.Results ?? []).map(match => ({ ...match, PoolName: pool.Name }))
      );
    }));
    const uniqueMatches = new Map(resultLists.flat().map(match => [match.MatchId, match]));
    for (const match of uniqueMatches.values()) {
      if (match.HomeTeam?.NationId !== 'ITA' && match.AwayTeam?.NationId !== 'ITA') continue;
      if (!isCevFixtureReady(match)) continue;
      matches.push(createCevMatch(match, {
        source: competition.key,
        competitionName: competition.name,
        gender: competition.gender,
        standings,
      }));
    }
  }
  return matches;
}

async function fetchCevClubCupMatches(standings) {
  const season = seasonStartYear + 1;
  const cups = [
    { slug: 'cev-volleyball-cup', name: `CEV Volleyball Cup ${season}` },
    { slug: 'cev-volleyball-challenge-cup', name: `CEV Challenge Cup ${season}` },
  ];
  const matchRecords = [];

  for (const cup of cups) {
    for (const gender of ['M', 'F']) {
      const genderSlug = gender === 'M' ? 'men' : 'women';
      const source = `${cup.slug}-${genderSlug}`;
      const competitionName = `${cup.name} | ${genderSlug === 'men' ? 'Men' : 'Women'}`;
      const listingUrl = `https://cev.eu/match-centres/${season}-european-cups/${cup.slug}-${season}-${genderSlug}/`;
      const listingHtml = await fetchText(listingUrl);
      const competition = gender === 'M' ? 'superlega' : 'a1f';
      const prefix = `https://cev.eu/match-centres/${season}-european-cups/${cup.slug}-${season}-${genderSlug}/`;
      const matchLinks = [...new Map([...listingHtml.matchAll(
        /<a\b[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi
      )]
        .map(([, href, content]) => {
          const titleMarkup = content.match(/<p\b[^>]*>([\s\S]*?)<\/p>/i)?.[1] ?? content;
          return {
            url: new URL(decodeHtml(href), listingUrl).toString(),
            title: textContent(titleMarkup),
          };
        })
        .filter(link => link.url.startsWith(prefix) && link.url !== listingUrl)
        .map(link => [link.url, link])).values()];
      const candidateLinks = matchLinks.filter(link => {
        const teams = link.title
          .replace(/^[A-Z]{2,4}\s+\d+,?\s*/i, '')
          .split(/\s+v\s+/i);
        return teams.length === 2 &&
          teams.some(team => findStandingsEntry(team, standings, competition));
      });
      const details = await mapInBatches(candidateLinks, 4, link => fetchCevMatchDetail(link.url));
      for (const match of details) {
        if (match.HomeTeam?.NationId !== 'ITA' && match.AwayTeam?.NationId !== 'ITA') continue;
        if (!isCevFixtureReady(match)) continue;
        matchRecords.push(createCevMatch(match, {
          source,
          competitionName,
          gender,
          standings,
          dateTimeIsUtc: true,
        }));
      }
    }
  }
  return [...new Map(matchRecords.map(match => [match.id, match])).values()];
}

async function main() {
  const outputDirectory = fileURLToPath(new URL('../public/', import.meta.url));
  let previous;
  let concluded;
  try {
    const content = await readFile(`${outputDirectory}matches.json`, 'utf8');
    previous = JSON.parse(content);
    if (!Array.isArray(previous.matches) || !Array.isArray(previous.standings)) {
      throw new Error('Il feed precedente non è valido');
    }
    if (previous.season !== seasonStartYear) {
      console.warn('Il feed precedente appartiene a un’altra stagione e non sarà usato come riserva.');
      concluded = { season: previous.season, content };
      previous = undefined;
    } else {
      previous.matches = matchesOfSeason(previous.matches, seasonStartYear);
    }
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    console.warn('Nessun feed precedente disponibile per gli aggiornamenti parziali.');
  }
  const seasonStarting = Boolean(previous || concluded);
  const tracker = createSourceTracker(previous, { allowMissing: seasonStarting });
  let fipavChallenge;
  const guardedFetch = async callback => {
    if (fipavChallenge) throw fipavChallenge;
    try {
      return await callback();
    } catch (error) {
      if (error.challenge) fipavChallenge = error;
      throw error;
    }
  };
  const femaleMatches = await Promise.all([
    ['1', 'a1f'],
    ['2', 'a2f'],
  ].map(async ([series, competition]) => tracker.load(
    `league:${competition}`,
    `Lega Volley Femminile ${competition.toUpperCase()}`,
    async () => {
    const [calendarUrl, resultsUrl] = [
      `https://www.legavolleyfemminile.it/calendario/?serie=${series}&stagione=${seasonStartYear}`,
      `https://www.legavolleyfemminile.it/risultati/?serie=${series}&stagione=${seasonStartYear}&giornata=tutte`,
    ];
    const [calendarMatches, resultMatches] = await Promise.all([
      parseLegaFemminileMatches(await fetchText(calendarUrl), competition, { allowEmpty: true }),
      parseLegaFemminileMatches(await fetchText(resultsUrl), competition, { allowEmpty: true }),
    ]);
    // Either page may legitimately be empty (e.g. no results yet or calendar fully played).
    if (calendarMatches.length === 0 && resultMatches.length === 0) {
      throw new Error(`Nessuna partita leggibile nel calendario Lega Volley Femminile ${competition}`);
    }
    return mergeFemaleCalendarResults(calendarMatches, resultMatches);
    },
    previous?.matches.filter(match => match.competition === competition && !match.tournament),
  )));

  let [fipavMatches, femaleFipavHistory] = await Promise.all([
    fetchFipavCalendars(fipavCalendarGroups, tracker, previous, guardedFetch),
    fetchFipavCalendars([['A1', 'F', 'U'], ['A2', 'F', 'U']], tracker, previous, guardedFetch),
  ]);
  const standings = await fetchStandings(tracker, previous, guardedFetch);
  const pallavolo = createLimitedFetch(fetchText);
  const pallavoloGroups = orderByTurn(
    fipavCalendarGroups.filter(([series]) => ['B', 'B1', 'B2'].includes(series)),
    group => `pallavolo-calendar:${group.join(':')}`, previous?.sourceStatus,
  );
  for (const [series, gender, group] of pallavoloGroups) {
    const competition = getCompetitionKey(series, gender);
    const url = `https://www.pallavolo.it/calendari-serie-b/?pcn_competition=${series}&pcn_gender=${gender}&pcn_group=${group}`;
    if (tracker.statuses[`calendar:${series}:${gender}:${group}`]?.stale) {
      const oldMatches = fipavMatches.filter(match => match.competition === competition && match.group === group);
      const answered = pallavolo.answered;
      const matches = await tracker.load(
        `pallavolo-calendar:${series}:${gender}:${group}`,
        `Pallavolo.it calendario ${series} ${gender}, girone ${group}`,
        async () => parsePallavoloCalendar(await pallavolo.fetch(`${url}&pcn_view=calendar`), oldMatches, seasonStartYear, normalizeTeamName, textContent),
        oldMatches,
      );
      // Anche una pagina non leggibile vale come turno, altrimenti bloccherebbe gli altri gironi.
      const turnKey = `pallavolo-calendar:${series}:${gender}:${group}`;
      const attemptedAt = pallavolo.answered > answered ? new Date().toISOString() : previous?.sourceStatus?.[turnKey]?.attemptedAt;
      if (attemptedAt) tracker.statuses[turnKey].attemptedAt = attemptedAt;
      fipavMatches = [
        ...fipavMatches.filter(match => match.competition !== competition || match.group !== group),
        ...matches,
      ];
    }
    if (tracker.statuses[`standings:${series}:${gender}:${group}`]?.stale) {
      const index = standings.findIndex(table => table.competition === competition && table.group === group);
      if (index < 0) continue;
      const oldTable = standings[index];
      const result = await tracker.load(
        `pallavolo-standings:${series}:${gender}:${group}`,
        `Pallavolo.it classifica ${series} ${gender}, girone ${group}`,
        async () => parsePallavoloStandings(await pallavolo.fetch(`${url}&pcn_view=standings`), oldTable, seasonStartYear, normalizeTeamName, textContent),
        { table: oldTable },
      );
      standings[index] = result.table;
      if (result.updatedAt) {
        const status = tracker.statuses[`pallavolo-standings:${series}:${gender}:${group}`];
        status.updatedAt = result.updatedAt;
        if (Date.now() - Date.parse(result.updatedAt) > 24 * 60 * 60 * 1000) status.stale = true;
      }
    }
  }
  for (const [series, gender, group] of fipavCalendarGroups) {
    if (gender !== 'M' || !['A1', 'A2', 'A3'].includes(series) ||
        !tracker.statuses[`calendar:${series}:${gender}:${group}`]?.stale) continue;
    const competition = getCompetitionKey(series, gender);
    const oldMatches = fipavMatches.filter(match => match.competition === competition && match.group === group);
    const matches = await tracker.load(
      `league:${series}:${gender}:${group}`,
      `Lega Volley ${series} ${gender}, girone ${group}`,
      () => fetchLegaVolleyRegularMatches(series, group, standings, oldMatches),
      oldMatches,
    );
    fipavMatches = [
      ...fipavMatches.filter(match => match.competition !== competition || match.group !== group),
      ...matches,
    ];
  }
  const legacyRegularGroups = [
    ['A1', 'U', '999'], ['A2', 'U', '1000'], ['A3', 'A', '1001'], ['A3', 'B', '1002'],
  ];
  const legacyRegular = await Promise.all(legacyRegularGroups.map(([series, group, id]) => {
    const competition = getCompetitionKey(series, 'M');
    const expected = fipavMatches.filter(match => match.competition === competition &&
      match.group === group && !match.restingTeam && match.id.startsWith('fipav-'))
      .map(match => match.id.match(/-(\d+)$/)?.[1]).filter(Boolean);
    return tracker.load(
      `league-legacy:${series}:M:${group}`,
      `Lega Volley ${series} M, girone ${group} (archivio ufficiale)`,
      async () => validateLegacyFixtures(await fetchLegacyLeague(id), expected),
      [],
    );
  }));
  const previousById = new Map((previous?.matches ?? []).map(match => [match.id, match]));
  for (const [index, [series, group]] of legacyRegularGroups.entries()) {
    const competition = getCompetitionKey(series, 'M');
    const legacyStatus = tracker.statuses[`league-legacy:${series}:M:${group}`];
    // Se la Lega non risponde, per due giorni vale ciò che aveva già indicato; poi subentra la FIPAV.
    const keepLeagueSchedule = legacyStatus?.stale === true &&
      Date.now() - Date.parse(legacyStatus.updatedAt) < 48 * 60 * 60 * 1000;
    const current = fipavMatches.filter(match => match.competition === competition && match.group === group)
      .map(match => {
        const old = previousById.get(match.id);
        return keepLeagueSchedule && old && !old.result && !match.result && !match.restingTeam &&
          old.homeTeamId === match.homeTeamId && old.awayTeamId === match.awayTeamId
          ? { ...match, venue: old.venue, date: old.date, time: old.time } : match;
      });
    const retained = current.map(match => {
      const old = previousById.get(match.id);
      if (!old || old.date !== match.date || old.homeTeamId !== match.homeTeamId ||
          old.awayTeamId !== match.awayTeamId) return match;
      return {
        ...match,
        ...(!match.result && old.result && !old.liveResultSource && { result: old.result }),
        ...(old.detailUrl && { detailUrl: old.detailUrl }),
      };
    });
    const teams = standings.find(table => table.competition === competition && table.group === group)?.teams ?? [];
    const merged = mergeLegacyLeagueMatches(retained, legacyRegular[index], name =>
      findStandingsTeam(name, teams) ?? findUniqueTeamPrefix(name, teams, getMeaningfulTeamTokens), {
      updateSchedule: true,
    });
    for (const [position, match] of merged.matches.entries()) {
      const before = retained[position];
      for (const field of ['venue', 'date', 'time']) {
        if (match[field] !== before[field]) console.log(`Spostamento Lega ${match.id} ${field}: ${before[field]} -> ${match[field]}`);
      }
    }
    if (merged.unmatched.length) console.warn(`Lega Volley ${series} ${group}: ${merged.unmatched.length} gare non associate con certezza: ${merged.unmatched.join('; ')}`);
    fipavMatches = [
      ...fipavMatches.filter(match => match.competition !== competition || match.group !== group),
      ...merged.matches,
    ];
  }
  const femaleRoundsByMatch = new Map(
    femaleFipavHistory
      .filter(match => !match.restingTeam && match.homeTeamId && match.awayTeamId)
      .map(match => [
        `${match.competition}:${match.homeTeamId}:${match.awayTeamId}`,
        match.round,
      ])
  );
  const legaMatches = attachLeagueTeamIds(femaleMatches.flat(), standings).map(match => {
    if (match.tournament) return match;
    const round = femaleRoundsByMatch.get(
      `${match.competition}:${match.homeTeamId}:${match.awayTeamId}`
    );
    return round ? { ...match, round } : match;
  });
  const femaleFixtureKey = match =>
    `${match.competition}:${match.date}:${[match.homeTeamId, match.awayTeamId].sort().join(':')}`;
  const femaleHistoryResults = femaleFipavHistory.filter(match =>
    !match.restingTeam && match.result && match.homeTeamId && match.awayTeamId
  );
  const femaleHistoryByFixture = new Map(
    femaleHistoryResults.map(match => [femaleFixtureKey(match), match])
  );
  const legaMatchesWithHistoryResults = legaMatches.map(match => {
    const historyMatch = femaleHistoryByFixture.get(femaleFixtureKey(match));
    const series = match.competition === 'a1f' ? 'A1' : 'A2';
    const historyIsStale = tracker.statuses[`calendar:${series}:F:U`]?.stale;
    if (!historyMatch?.result || (historyIsStale && match.result)) return match;

    const result = historyMatch.homeTeamId === match.homeTeamId
      ? historyMatch.result
      : {
          homeSets: historyMatch.result.awaySets,
          awaySets: historyMatch.result.homeSets,
          ...(historyMatch.result.setPoints && {
            setPoints: historyMatch.result.setPoints.map(({ home, away }) => ({
              home: away,
              away: home,
            })),
          }),
        };
    // Il risultato della Lega prevale; dalla FIPAV si prendono i parziali se il punteggio coincide.
    if (match.result && !match.liveResultSource &&
        (match.result.homeSets !== result.homeSets || match.result.awaySets !== result.awaySets)) return match;
    const { liveResultSource: _liveResultSource, ...withoutLiveResult } = match;
    return { ...withoutLiveResult, result };
  });
  const existingFemaleFixtures = new Set(
    legaMatchesWithHistoryResults.map(femaleFixtureKey).filter(Boolean)
  );
  const missingFemaleHistoryResults = femaleHistoryResults.filter(
    match => !existingFemaleFixtures.has(femaleFixtureKey(match))
  );
  updateRecentResults(standings, retainPreviousResults(
    [...fipavMatches, ...legaMatchesWithHistoryResults, ...missingFemaleHistoryResults], previous?.matches ?? [],
  ));
  const previousCupMatches = predicate => previous?.matches.filter(match => match.tournament && predicate(match));
  const [
    initialMaleCupMatches,
    femaleCupMatches,
    championsLeagueMatches,
    europeanClubCupMatches,
    fipavCups,
  ] = await Promise.all([
    tracker.load('cups:lega-m', 'Coppe Lega maschile',
      async () => attachDomesticCupTeamIds(await fetchLegaVolleyCupMatches(), standings),
      previousCupMatches(match => match.id.startsWith('legavolley-cup-'))),
    tracker.load('cups:lega-f', 'Coppe Lega femminile',
      () => fetchLegaFemminileCupMatches(standings),
      previousCupMatches(match => match.id.startsWith('lvf-'))),
    tracker.load('cups:cev-champions', 'CEV Champions League',
      () => fetchCevChampionsLeagueMatches(standings),
      previousCupMatches(match => match.id.startsWith('cev-champions-league-'))),
    tracker.load('cups:cev-other', 'CEV Cup e Challenge Cup',
      () => fetchCevClubCupMatches(standings),
      previousCupMatches(match => match.id.startsWith('cev-cev-volleyball-'))),
    tracker.load('cups:fipav', 'Coppe FIPAV Serie B',
      () => guardedFetch(fetchFipavCupCalendars),
      previousCupMatches(match => match.id.startsWith('fipav-CIB'))),
  ]);
  let maleCupMatches = initialMaleCupMatches;
  const legacyCupGroups = [
    ['1015', 'superlega', 'Coppa Italia SuperLega'],
    ['1017', 'a2m', 'Coppa Italia A2'],
    ['1016', 'a3m', 'Coppa Italia A3'],
  ];
  const legacyCups = await Promise.all(legacyCupGroups.map(([id, , tournament]) => tracker.load(
    `cups:lega-m-legacy:${id}`, `${tournament} (archivio ufficiale)`,
    () => fetchLegacyLeague(id, { cup: true }), [],
  )));
  for (const [index, [id, competition, tournament]] of legacyCupGroups.entries()) {
    const current = maleCupMatches.filter(match => match.competition === competition);
    const teams = standings.filter(table => table.competition === competition).flatMap(table => table.teams);
    const merged = mergeLegacyLeagueMatches(current, legacyCups[index], name =>
      findStandingsEntry(name, standings, competition)?.team ??
      findUniqueTeamPrefix(name, teams, getMeaningfulTeamTokens), {
      cup: true,
      createMatch: (entry, home, away) => ({
        id: `legavolley-cup-${id}-legacy-${entry.number}`,
        date: entry.date, time: entry.time, home: entry.home, away: entry.away,
        homeTeamId: home.id, awayTeamId: away.id, venue: entry.venue,
        competition, group: 'Coppa Italia', round: entry.round, tournament,
        ...(entry.result && { result: entry.result }),
        ...(entry.detailUrl && { detailUrl: entry.detailUrl }),
      }),
    });
    if (merged.unmatched.length) console.warn(`${tournament}: ${merged.unmatched.length} gare non associate con certezza: ${merged.unmatched.join('; ')}`);
    maleCupMatches = [...maleCupMatches.filter(match => match.competition !== competition), ...merged.matches];
  }
  const combinedMatches = matchesOfSeason([...legaMatchesWithHistoryResults, ...missingFemaleHistoryResults,
    ...fipavMatches, ...fipavCups, ...maleCupMatches,
    ...femaleCupMatches, ...championsLeagueMatches, ...europeanClubCupMatches], seasonStartYear);
  const uniqueMatches = [...new Map(combinedMatches.map(match => [match.id, match])).entries()]
    .map(([, match]) => match);
  for (const match of combinedMatches) {
    if (!match.tournament) continue;
    const cupIndex = uniqueMatches.findIndex(item => item.id === match.id);
    if (cupIndex >= 0) uniqueMatches[cupIndex] = match;
  }
  const matches = retainPreviousResults(applyVenueChanges(uniqueMatches)
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)), previous?.matches ?? []);
  if (concluded && !matches.some(match => !match.tournament)) {
    console.log(`Calendari ${seasonLabel(seasonStartYear)} non ancora pubblicati: resta la stagione ${seasonLabel(concluded.season)}.`);
    return;
  }
  if (matches.length === 0) throw new Error('Nessuna partita trovata nei calendari ufficiali');
  const missingCompetitions = ['superlega', 'a1f', 'a2m', 'a2f', 'a3m', 'a3f', 'bm', 'b1f', 'b2f']
    .filter(competition => !matches.some(match => match.competition === competition) &&
      (!seasonStarting || previous?.matches.some(match => match.competition === competition)));
  if (missingCompetitions.length > 0) {
    throw new Error(`Calendari senza partite: ${missingCompetitions.join(', ')}`);
  }
  const generatedAt = new Date();
  const leagueStandings = applyLeagueStandings(standings, matches, table =>
    tracker.statuses[`standings:${table.series}:${table.gender}:${table.group}`]?.stale === false);
  standings.splice(0, standings.length, ...leagueStandings);
  const freshStandings = standings.filter(table => {
    const key = `${table.series}:${table.gender}:${table.group}`;
    const league = table.gender === 'F' ? `league:${table.competition}` : `league-legacy:${key}`;
    if (tracker.statuses[league]?.stale === false) return true;
    return tracker.statuses[`standings:${key}`]?.stale === false ||
      tracker.statuses[`pallavolo-standings:${key}`]?.stale === false;
  });
  const matchesWithForecasts = saveForecastSnapshots(matches, previous?.matches ?? [], generatedAt, freshStandings);
  // La quota giornaliera di YouTube (10.000 unità) non basta per ripetere ogni ora le ricerche più costose.
  const youtubeDue = key => {
    const updatedAt = Date.parse(previous?.sourceStatus?.[key]?.updatedAt ?? '');
    return youtubeCheckDue(updatedAt, generatedAt.getTime());
  };
  const youtubeSources = [];
  const youtubeFailures = new Set();
  const failedSpikeHandles = new Set();
  let spikeChannels = [];
  if (!youtubeDue('youtube')) {
    youtubeFailures.add('league');
    tracker.statuses.youtube = previous.sourceStatus.youtube;
  } else try {
    const videos = await fetchYoutubeVideos(process.env.YOUTUBE_API_KEY);
    youtubeSources.push(...videos);
    tracker.statuses.youtube = { label: 'YouTube', updatedAt: generatedAt.toISOString(), stale: false };
  } catch (error) {
    console.warn(`YouTube: aggiornamento non riuscito: ${error instanceof Error ? error.message : String(error)}`);
    youtubeFailures.add('league');
    const previousStatus = previous?.sourceStatus?.youtube;
    tracker.statuses.youtube = previousStatus
      ? { ...previousStatus, stale: true }
      : { label: 'YouTube (mai verificato)', updatedAt: generatedAt.toISOString(), stale: true };
  }
  if (!youtubeDue('youtube:spike')) {
    youtubeFailures.add('spike');
    tracker.statuses['youtube:spike'] = previous.sourceStatus['youtube:spike'];
  } else try {
    const spike = await fetchSpikeVideos(process.env.YOUTUBE_API_KEY);
    spikeChannels = spike.channels;
    youtubeSources.push(...spike.videos);
    for (const failure of spike.failures) {
      failedSpikeHandles.add(failure.handle);
      console.warn(`YouTube ${failure.handle}: ${failure.message}`);
    }
    tracker.statuses['youtube:spike'] = {
      label: 'YouTube Spike Volley', updatedAt: generatedAt.toISOString(), stale: spike.failures.length > 0,
    };
  } catch (error) {
    console.warn(`YouTube Spike Volley: aggiornamento non riuscito: ${error instanceof Error ? error.message : String(error)}`);
    youtubeFailures.add('spike');
    const previousStatus = previous?.sourceStatus?.['youtube:spike'];
    tracker.statuses['youtube:spike'] = previousStatus
      ? { ...previousStatus, stale: true }
      : { label: 'YouTube Spike Volley (mai verificato)', updatedAt: generatedAt.toISOString(), stale: true };
  }
  const youtubeVideos = associateYoutubeVideos(matchesWithForecasts, youtubeSources, generatedAt.toISOString(), spikeChannels);
  const previousMatches = new Map((previous?.matches ?? []).map(match => [match.id, match]));
  const matchesPrevious = match => {
    const old = previousMatches.get(match.id);
    return old && old.date === match.date && old.time === match.time &&
      old.competition === match.competition && old.homeTeamId === match.homeTeamId &&
      old.awayTeamId === match.awayTeamId && old.tournament === match.tournament ? old : undefined;
  };
  for (const match of matchesWithForecasts) {
    const oldMatch = matchesPrevious(match);
    const oldVideos = [oldMatch?.youtube, ...(oldMatch?.youtubeAlternates ?? [])];
    for (const old of oldVideos) {
      const age = generatedAt.getTime() - Date.parse(old?.checkedAt);
      const failed = youtubeFailures.has(old?.source ?? 'league') ||
        (old?.source === 'spike' && (old.sourceHandle ? failedSpikeHandles.has(old.sourceHandle) : failedSpikeHandles.size > 0));
      if (!failed || !isYoutubeVideo(old) ||
          age < 0 || age > 24 * 60 * 60 * 1000) continue;
      if (!youtubeVideos.has(match.id)) youtubeVideos.set(match.id, []);
      if (!youtubeVideos.get(match.id).some(existing => existing.id === old.id)) youtubeVideos.get(match.id).push(old);
    }
  }
  let highlights = new Map();
  let failedHighlightSources = new Set();
  let allHighlightsFailed = false;
  if (!youtubeDue('youtube:highlights')) {
    allHighlightsFailed = true;
    tracker.statuses['youtube:highlights'] = previous.sourceStatus['youtube:highlights'];
  } else try {
    const found = await fetchYoutubeHighlights(process.env.YOUTUBE_API_KEY, matchesWithForecasts, seasonStartYear);
    highlights = associateYoutubeHighlights(matchesWithForecasts, found.videos, generatedAt.toISOString());
    failedHighlightSources = new Set(found.failures.map(failure => failure.url));
    for (const failure of found.failures) console.warn(`Highlights YouTube ${failure.url}: ${failure.message}`);
    tracker.statuses['youtube:highlights'] = {
      label: 'Highlights YouTube', updatedAt: generatedAt.toISOString(), stale: found.failures.length > 0,
    };
  } catch (error) {
    console.warn(`Highlights YouTube: aggiornamento non riuscito: ${error instanceof Error ? error.message : String(error)}`);
    allHighlightsFailed = true;
    const previousStatus = previous?.sourceStatus?.['youtube:highlights'];
    tracker.statuses['youtube:highlights'] = previousStatus
      ? { ...previousStatus, stale: true }
      : { label: 'Highlights YouTube (mai verificati)', updatedAt: generatedAt.toISOString(), stale: true };
  }
  for (const match of matchesWithForecasts) {
    for (const item of matchesPrevious(match)?.youtubeHighlights ?? []) {
      const age = generatedAt.getTime() - Date.parse(item.checkedAt);
      if (!match.result || (!allHighlightsFailed && !failedHighlightSources.has(item.sourceUrl)) ||
          !isYoutubeHighlight(item) || !Number.isFinite(age) ||
          age < 0 || age > HIGHLIGHT_MAX_AGE) continue;
      if (!highlights.has(match.id)) highlights.set(match.id, []);
      if (!highlights.get(match.id).some(existing => existing.id === item.id)) highlights.get(match.id).push(item);
    }
  }
  const matchesWithYoutube = matchesWithForecasts.map(match => {
    const { youtube: previousYoutube, youtubeAlternates: previousAlternates, youtubeHighlights: previousHighlights, ...fixture } = match;
    const videos = youtubeVideos.get(match.id) ?? [];
    const youtube = videos[0];
    const youtubeAlternates = videos.slice(1);
    const selectedHighlight = selectYoutubeHighlights(highlights.get(match.id) ?? [], match.competition);
    const youtubeHighlights = selectedHighlight ? [selectedHighlight] : [];
    return { ...fixture, ...(youtube && { youtube }), ...(youtubeAlternates.length && { youtubeAlternates }),
      ...(youtubeHighlights?.length && { youtubeHighlights }) };
  });
  const currentDate = getRomeDateTime(new Date()).date;
  const publishedMatches = saveTeamSnapshots(mergeCalendarFromDate(
    matchesWithYoutube, previous?.matches ?? [], currentDate,
  ), previous?.matches ?? [], generatedAt, freshStandings, { daysAhead: SNAPSHOT_DAYS_AHEAD });
  await mkdir(outputDirectory, { recursive: true });
  if (concluded) {
    await archiveSeason(outputDirectory, concluded.season, concluded.content);
    console.log(`Stagione ${seasonLabel(concluded.season)} archiviata.`);
  }
  await writeFile(
    `${outputDirectory}matches.json`,
    serializeFeed({ generatedAt: generatedAt.toISOString(), season: seasonStartYear, matches: publishedMatches, standings, sourceStatus: tracker.statuses }),
  );
  await writeFeedManifest(outputDirectory);
  try {
    await updateEuropeanCups(`${outputDirectory}european-cups.json`, publishedMatches, seasonStartYear);
  } catch (error) {
    console.warn(`Coppe europee non aggiornate: ${error instanceof Error ? error.message : String(error)}`);
  }
  await writeFile(`${outputDirectory}youtube-videos.json`, `${JSON.stringify({
    generatedAt: generatedAt.toISOString(),
    videos: publishedMatches.flatMap(match => [match.youtube, ...(match.youtubeAlternates ?? [])]
      .filter(Boolean).map(video => ({
        id: video.id, date: match.date, checkedAt: video.checkedAt,
        ...(video.channelId && { channelId: video.channelId }),
      }))),
  })}\n`);
  console.log(
    `Calendari aggiornati: ${publishedMatches.length} partite da 9 categorie e ${standings.length} classifiche ufficiali, incluse le coppe pubblicate.`,
  );
}

main().catch(error => {
  console.error('Aggiornamento calendari fallito:', error);
  process.exitCode = 1;
});
