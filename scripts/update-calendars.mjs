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

function parseLegaFemminileMatches(html, competition) {
  const tables = html.matchAll(/<table\b[^>]*class=["'][^"']*\brisultati\b[^"']*["'][^>]*>([\s\S]*?)<\/table>/gi);
  const matches = [];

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
      date: makeDate(Number(year), Number(month), Number(day)),
      time,
      home: teams[0],
      away: teams[1],
      venue: headings[4] ?? '',
      competition,
      round: headings[3] ?? 'Calendario ufficiale',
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

  return calendar.matches.map(match => {
    const [day, month, year] = String(match.date ?? '').split('/');
    if (!day || !month || !year || !match.team1?.name || !match.team2?.name) {
      throw new Error(`Partita FIPAV incompleta nel calendario: ${url}`);
    }
    return {
      id: `fipav-${series}-${gender}-${group}-${match.id}`,
      date: makeDate(Number(year), Number(month), Number(day)),
      time: String(match.time ?? '').replace('.', ':'),
      home: match.team1.name,
      away: match.team2.name,
      venue: [match.stadium, match['stadium-city']].filter(Boolean).join(', '),
      competition,
      round: `${match.day ?? 'Calendario'} - Girone ${group}`,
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
  return results.flat();
}

async function main() {
  const femaleMatches = await Promise.all([
    ['1', 'a1f'],
    ['2', 'a2f'],
  ].map(async ([series, competition]) => {
    const url = `https://www.legavolleyfemminile.it/calendario/?serie=${series}&stagione=${seasonStartYear}`;
    return parseLegaFemminileMatches(await fetchText(url), competition);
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
