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
  const competition = {
    'A1:M': 'superlega',
    'A2:M': 'a2m',
    'A3:M': 'a3m',
    'A3:F': 'a3f',
    'B:M': 'bm',
    'B1:F': 'b1f',
    'B2:F': 'b2f',
  }[`${series}:${gender}`];
  if (!competition) throw new Error(`Categoria FIPAV non supportata: ${series}/${gender}`);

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
    const showFullRoundAtStart = series === 'B' && gender === 'M' && group === 'G';
    const displayDate = restingTeam || showFullRoundAtStart ? roundStartDate : sourceDate;
    return {
      id: `fipav-${series}-${gender}-${group}-${match.id}`,
      date: displayDate,
      ...(!restingTeam && displayDate !== sourceDate && { scheduledDate: sourceDate }),
      time: restingTeam ? '' : String(match.time ?? '').replace('.', ':'),
      home: restingTeam ?? match.team1.name,
      away: restingTeam ? '' : match.team2.name,
      venue: [match.stadium, match['stadium-city']].filter(Boolean).join(', '),
      competition,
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

async function fetchFipavCalendars() {
  const groups = [
    ['A1', 'M', 'U'],
    ['A2', 'M', 'U'],
    ...['A', 'B'].map(group => ['A3', 'M', group]),
    ...['A', 'B'].map(group => ['A3', 'F', group]),
    ...Array.from({ length: 8 }, (_, index) => ['B', 'M', String.fromCharCode(65 + index)]),
    ...Array.from({ length: 4 }, (_, index) => ['B1', 'F', String.fromCharCode(65 + index)]),
    ...['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'L'].map(group => ['B2', 'F', group]),
  ];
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

  const fipavMatches = await fetchFipavCalendars();
  const matches = [...femaleMatches.flat(), ...fipavMatches]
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
    `${JSON.stringify({ generatedAt: new Date().toISOString(), season: seasonStartYear, matches }, null, 2)}\n`,
  );
  console.log(`Calendari aggiornati: ${matches.length} partite dell'intera stagione da 9 categorie.`);
}

main().catch(error => {
  console.error('Aggiornamento calendari fallito:', error);
  process.exitCode = 1;
});
