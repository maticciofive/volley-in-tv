import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const seasonStartYear = new Date().getUTCMonth() >= 7
  ? new Date().getUTCFullYear()
  : new Date().getUTCFullYear() - 1;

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

async function fetchText(url) {
  const response = await fetch(url, {
    headers: {
      accept: 'text/html,application/json,*/*',
      'accept-language': 'it-IT,it;q=0.9',
      'user-agent':
        'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
        '(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
      referer: 'https://www.myvolley.net/',
      origin: 'https://www.myvolley.net',
    },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    const error = new Error(`${response.status} ${response.statusText}: ${url}`);
    error.status = response.status;
    throw error;
  }
  return response.text();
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
    let result;
    const setWins = [...table.matchAll(/<th\b[^>]*class=["'][^"']*\bnum\b[^"']*["'][^>]*>([\s\S]*?)<\/th>/gi)]
      .map(([, value]) => Number(textContent(value)))
      .filter(value => Number.isInteger(value));
    if (setWins.length >= 2) {
      result = { homeSets: setWins[0], awaySets: setWins[1] };
    }
    if (date < today) {
      const matchCenterLink = table.match(/<a\b[^>]*href=["']([^"']*\/match-center\/[^"']+)["'][^>]*>/i)?.[1];
      if (matchCenterLink) {
        try {
          const matchCenterUrl = new URL(matchCenterLink, 'https://www.legavolleyfemminile.it').toString();
          const matchCenterHtml = await fetchText(matchCenterUrl);
          const scoreTable = matchCenterHtml.match(/<table\b[^>]*class=["'][^"']*table-set[^"']*punteggio[^"']*["'][\s\S]*?<\/table>/i)?.[0];
          const scoreSpans = scoreTable?.match(/<span>(\d+)<\/span><span>(\d+)<\/span>/i);
          if (scoreSpans) {
            result = {
              homeSets: Number(scoreSpans[2]),
              awaySets: Number(scoreSpans[1]),
            };
          }
        } catch {
          // Keep the calendar entry when a match-center page is temporarily unavailable.
        }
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
  seasonYear = seasonStartYear,
  tournament,
} = {}) {
  const url = `https://media.myvolley.net/public/json/${seasonYear}/${series}/${gender}/${group}/calendario.json`;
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

    const previousSeasonYear = seasonStartYear - 1;
    console.warn(
      `Calendario ${tournament} ${seasonStartYear} non pubblicato; ` +
      `uso l'ultimo feed ufficiale disponibile (${previousSeasonYear}).`
    );
    return fetchFipavGroup(series, gender, group, {
      seasonYear: previousSeasonYear,
      tournament,
    });
  }
}

async function fetchFipavCupCalendars() {
  return (await Promise.all(fipavCupGroups.map(fetchFipavCupCalendar))).flat();
}

async function fetchFipavCalendars(groups) {
  const results = [];
  for (let index = 0; index < groups.length; index += 2) {
    const batch = groups.slice(index, index + 2);
    results.push(...await Promise.all(batch.map(([series, gender, group]) =>
      fetchFipavGroup(series, gender, group)
    )));
    if (index + 2 < groups.length) await new Promise(resolve => setTimeout(resolve, 300));
  }

  const flatResults = results.flat();
  for (const [series, gender, group] of groups) {
    if (series !== 'B' && series !== 'B1' && series !== 'B2') continue;
    const groupMatches = flatResults.filter(match =>
      match.id?.startsWith(`fipav-${series}-${gender}-${group}-`)
    );
    const roundNumbers = new Set(
      groupMatches
        .map(match => Number(match.round.match(/Giornata (\d+)/)?.[1]))
        .filter(Number.isFinite)
    );
    if (roundNumbers.size < 26) {
      throw new Error(
        `Calendario ${series}/${gender} girone ${group} incompleto: trovate ${roundNumbers.size} giornate su 26`
      );
    }
  }
  return results.flat();
}

async function fetchStandings(historyMatches) {
  const tables = [];
  for (let index = 0; index < standingsGroups.length; index += 2) {
    const batch = standingsGroups.slice(index, index + 2);
    const fetchedTables = await Promise.all(batch.map(async ([series, gender, group]) => {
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
    }));
    tables.push(...fetchedTables);
    if (index + 2 < standingsGroups.length) await new Promise(resolve => setTimeout(resolve, 300));
  }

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
  return tables;
}

function attachLeagueTeamIds(matches, standings) {
  return matches.map(match => {
    const table = standings.find(entry =>
      entry.competition === match.competition && entry.group === 'U'
    );
    if (!table) throw new Error(`Classifica ufficiale non trovata per ${match.competition}`);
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
    const resultsById = new Map(resultMatches.map(match => [match.id, match]));
    const mergedCalendar = calendarMatches.map(match => resultsById.get(match.id)?.result
      ? { ...match, result: resultsById.get(match.id).result }
      : match);
    const calendarIds = new Set(calendarMatches.map(match => match.id));
    matches.push(...attachLeagueTeamIds([
      ...mergedCalendar,
      ...resultMatches.filter(match => !calendarIds.has(match.id)),
    ], standings));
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
    : {
        date: String(match.MatchDateTime ?? '').slice(0, 10),
        time: String(match.MatchDateTime ?? '').slice(11, 16),
      };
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
  const femaleMatches = await Promise.all([
    ['1', 'a1f'],
    ['2', 'a2f'],
  ].map(async ([series, competition]) => {
    const [calendarUrl, resultsUrl] = [
      `https://www.legavolleyfemminile.it/calendario/?serie=${series}&stagione=${seasonStartYear}`,
      `https://www.legavolleyfemminile.it/risultati/?serie=${series}&stagione=${seasonStartYear}`,
    ];
    const [calendarMatches, resultMatches] = await Promise.all([
      parseLegaFemminileMatches(await fetchText(calendarUrl), competition),
      parseLegaFemminileMatches(await fetchText(resultsUrl), competition),
    ]);
    const resultsById = new Map(resultMatches.map(match => [match.id, match]));
    const mergedCalendar = calendarMatches.map(match => resultsById.get(match.id)?.result
      ? { ...match, result: resultsById.get(match.id).result }
      : match);
    const calendarIds = new Set(calendarMatches.map(match => match.id));
    return [
      ...mergedCalendar,
      ...resultMatches.filter(match => !calendarIds.has(match.id)),
    ];
  }));

  const [fipavMatches, femaleFipavHistory] = await Promise.all([
    fetchFipavCalendars(fipavCalendarGroups),
    fetchFipavCalendars([['A1', 'F', 'U'], ['A2', 'F', 'U']]),
  ]);
  const historyMatches = [...fipavMatches, ...femaleFipavHistory];
  const standings = await fetchStandings(historyMatches);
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
    if (!historyMatch?.result || match.result) return match;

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
    return { ...match, result };
  });
  const existingFemaleFixtures = new Set(
    legaMatchesWithHistoryResults.map(femaleFixtureKey).filter(Boolean)
  );
  const missingFemaleHistoryResults = femaleHistoryResults.filter(
    match => !existingFemaleFixtures.has(femaleFixtureKey(match))
  );
  const [
    maleCupMatches,
    femaleCupMatches,
    championsLeagueMatches,
    europeanClubCupMatches,
    fipavCupMatches,
  ] = await Promise.all([
    fetchLegaVolleyCupMatches(),
    fetchLegaFemminileCupMatches(standings),
    fetchCevChampionsLeagueMatches(standings),
    fetchCevClubCupMatches(standings),
    fetchFipavCupCalendars(),
  ]);
  const domesticCupMatches = attachDomesticCupTeamIds(maleCupMatches, standings);
  const matches = [...legaMatchesWithHistoryResults, ...missingFemaleHistoryResults,
    ...fipavMatches, ...fipavCupMatches, ...domesticCupMatches,
    ...femaleCupMatches, ...championsLeagueMatches, ...europeanClubCupMatches]
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
  if (matches.length === 0) throw new Error('Nessuna partita trovata nei calendari ufficiali');
  const missingCompetitions = ['superlega', 'a1f', 'a2m', 'a2f', 'a3m', 'a3f', 'bm', 'b1f', 'b2f']
    .filter(competition => !matches.some(match => match.competition === competition));
  if (missingCompetitions.length > 0) {
    throw new Error(`Calendari senza partite: ${missingCompetitions.join(', ')}`);
  }
  const outputDirectory = fileURLToPath(new URL('../public/', import.meta.url));

  await mkdir(outputDirectory, { recursive: true });
  await writeFile(
    `${outputDirectory}matches.json`,
    `${JSON.stringify({ generatedAt: new Date().toISOString(), season: seasonStartYear, matches, standings }, null, 2)}\n`,
  );
  console.log(
    `Calendari aggiornati: ${matches.length} partite da 9 categorie e ${standings.length} classifiche ufficiali, incluse le coppe pubblicate.`,
  );
}

main().catch(error => {
  console.error('Aggiornamento calendari fallito:', error);
  process.exitCode = 1;
});
