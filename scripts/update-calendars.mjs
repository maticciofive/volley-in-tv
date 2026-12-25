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
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}: ${url}`);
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
    'B1:F': 'b1f',
    'B2:F': 'b2f',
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

async function parseLegaFemminileMatches(html, competition) {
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
      venue: headings[4] ?? '',
      competition,
      group: 'U',
      round: headings[3] ?? 'Calendario ufficiale',
      ...(result && { result }),
      ...(broadcasters.length > 0 && {
        tv: broadcasters[0],
        ...(broadcasters.length > 1 && { streaming: broadcasters.slice(1) }),
      }),
    });
  }
  if (matches.length === 0) {
    throw new Error(`Nessuna partita leggibile nel calendario Lega Volley Femminile ${competition}`);
  }
  return matches;
}

async function fetchFipavGroup(series, gender, group) {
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
      group,
      round: `${round} - Girone ${group}`,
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
      return {
        competition: getCompetitionKey(series, gender),
        series,
        gender,
        group,
        groupName: group === 'U' ? 'Unico' : group,
        title: payload.data.title ?? 'Classifica generale',
        url: `https://www.federvolley.it/campionati/serie-a-b#classifica/${seasonStartYear}/${series}/${gender}/${group}`,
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
    const addResult = (teamId, opponent, teamSets, opponentSets) => {
      const key = `${match.competition}:${match.group}:${teamId}`;
      if (!standingsByTeam.has(key)) return;
      if (!recentByTeam.has(key)) recentByTeam.set(key, []);
      recentByTeam.get(key).push({
        date: match.date,
        time: match.time,
        opponent,
        teamSets,
        opponentSets,
      });
    };
    addResult(match.homeTeamId, match.away, match.result.homeSets, match.result.awaySets);
    addResult(match.awayTeamId, match.home, match.result.awaySets, match.result.homeSets);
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
  const legaMatches = attachLeagueTeamIds(femaleMatches.flat(), standings);
  const matches = [...legaMatches, ...fipavMatches]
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
    `Calendari aggiornati: ${matches.length} partite da 9 categorie e ${standings.length} classifiche ufficiali.`,
  );
}

main().catch(error => {
  console.error('Aggiornamento calendari fallito:', error);
  process.exitCode = 1;
});
