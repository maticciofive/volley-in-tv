import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const seasonStartYear = new Date().getUTCMonth() >= 7
  ? new Date().getUTCFullYear()
  : new Date().getUTCFullYear() - 1;
const monthNumbers = {
  gen: 1, feb: 2, mar: 3, apr: 4, mag: 5, giu: 6,
  lug: 7, ago: 8, set: 9, ott: 10, nov: 11, dic: 12,
};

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
      accept: 'text/html,application/json',
      'user-agent': 'VolleyInTV calendar updater (+https://github.com/maticciofive/volley-in-tv)',
    },
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`${response.status} ${response.statusText}: ${url}`);
  return response.text();
}

function makeDate(year, month, day) {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function parseLegaDate(value) {
  const match = value.match(/\b(\d{1,2})\s+([a-z]{3})\s*\|\s*ore\s*(\d{1,2}:\d{2})/i);
  if (!match) return null;
  const month = monthNumbers[match[2].toLowerCase()];
  if (!month) return null;
  const year = month >= 8 ? seasonStartYear : seasonStartYear + 1;
  return { date: makeDate(year, month, Number(match[1])), time: match[3] };
}

function parseLegaMatches(html, championship, competition) {
  const articles = html.matchAll(/<article\b[^>]*class=["'][^"']*\bmatch-card\b[^"']*["'][^>]*>[\s\S]*?<\/article>/gi);
  const matches = [];

  for (const [article] of articles) {
    const id = article.match(/\bdata-match-id=["']([^"']+)["']/i)?.[1];
    const teams = [...article.matchAll(/<div\b[^>]*class=["'][^"']*\bmatch-team\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/gi)]
      .map(([, team]) => textContent(team.match(/<a\b[^>]*>([\s\S]*?)<\/a>/i)?.[1] ?? ''));
    const foot = article.match(/<div\b[^>]*class=["'][^"']*\bmatch-foot\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1] ?? '';
    const kickoff = parseLegaDate(textContent(foot));
    if (!id || teams.length < 2 || !teams[0] || !teams[1] || !kickoff) continue;

    const meta = article.match(/<div\b[^>]*class=["'][^"']*\bmatch-meta\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1] ?? '';
    const venue = textContent(meta.match(/IMPIANTO:\s*([^<]+)/i)?.[1] ?? '');
    const broadcasters = [...foot.matchAll(/<a\b[^>]*title=["']([^"']+)["'][^>]*>/gi)]
      .map(([, name]) => decodeHtml(name).trim())
      .filter((name, index, list) => name && list.indexOf(name) === index);

    matches.push({
      id: `lvsa-${championship}-${id}`,
      date: kickoff.date,
      time: kickoff.time,
      home: teams[0],
      away: teams[1],
      venue: venue.replace(/^IMPIANTO:\s*/i, ''),
      competition,
      round: 'Calendario ufficiale',
      ...(broadcasters.length > 0 && {
        tv: broadcasters[0],
        ...(broadcasters.length > 1 && { streaming: broadcasters.slice(1) }),
      }),
    });
  }
  if (matches.length === 0) {
    throw new Error(`Nessuna partita leggibile nel calendario Lega Volley ${championship}`);
  }
  return matches;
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
      competition: series === 'B' ? 'bm' : series === 'B1' ? 'b1f' : series === 'B2' ? 'b2f' : 'a3f',
      round: `${match.day ?? 'Calendario'} - Girone ${group}`,
    };
  });
}

async function fetchFipavCalendars() {
  const groups = [
    ...Array.from({ length: 8 }, (_, index) => ['B', 'M', String.fromCharCode(65 + index)]),
    ...Array.from({ length: 8 }, (_, index) => ['B1', 'F', String.fromCharCode(65 + index)]),
    ...Array.from({ length: 12 }, (_, index) => ['B2', 'F', String.fromCharCode(65 + index)]),
    ...['A', 'B'].map(group => ['A3', 'F', group]),
  ];
  const results = [];
  for (let index = 0; index < groups.length; index += 8) {
    const batch = groups.slice(index, index + 8);
    results.push(...await Promise.all(batch.map(([series, gender, group]) =>
      fetchFipavGroup(series, gender, group)
    )));
  }
  return results.flat();
}

async function main() {
  const legaCalendars = [
    ['999', 'superlega'],
    ['1000', 'a2m'],
    ['1001', 'a3m'],
    ['1002', 'a3m'],
  ];
  const legaMatches = [];
  for (const [index, [championship, competition]] of legaCalendars.entries()) {
    if (index > 0) await new Promise(resolve => setTimeout(resolve, 1000));
    const url = `https://www.legavolley.it/calendario/?stagione=${seasonStartYear}&campionato=${championship}`;
    legaMatches.push(parseLegaMatches(await fetchText(url), championship, competition));
  }

  const femaleMatches = await Promise.all([
    ['1', 'a1f'],
    ['2', 'a2f'],
  ].map(async ([series, competition]) => {
    const url = `https://www.legavolleyfemminile.it/calendario/?serie=${series}&stagione=${seasonStartYear}`;
    return parseLegaFemminileMatches(await fetchText(url), competition);
  }));

  const fipavMatches = await fetchFipavCalendars();
  const matches = [...legaMatches.flat(), ...femaleMatches.flat(), ...fipavMatches]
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
