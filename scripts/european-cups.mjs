import { readFile, writeFile } from 'node:fs/promises';
import { serializeFeed } from './feed-file.mjs';
import { fetchText } from './fetch-text.mjs';

const MAX_BOX_SCORES = 12;
/** Dopo questi giorni la CEV non aggiunge più statistiche a una gara che ne è priva. */
const BOX_SCORE_DAYS = 120;

const NATION_ZONES = {
  TUR: 'Europe/Istanbul', GRE: 'Europe/Athens', CYP: 'Asia/Nicosia', ROU: 'Europe/Bucharest', BUL: 'Europe/Sofia',
  FIN: 'Europe/Helsinki', EST: 'Europe/Tallinn', LAT: 'Europe/Riga', LTU: 'Europe/Vilnius', UKR: 'Europe/Kyiv',
  MDA: 'Europe/Chisinau', AZE: 'Asia/Baku', GEO: 'Asia/Tbilisi', ARM: 'Asia/Yerevan', ISR: 'Asia/Jerusalem',
  POR: 'Europe/Lisbon', GBR: 'Europe/London', ENG: 'Europe/London', SCO: 'Europe/London', IRL: 'Europe/Dublin',
  ISL: 'Atlantic/Reykjavik', FAR: 'Atlantic/Faroe',
};

function wallClock(instant, timeZone) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(instant).map(({ type, value }) => [type, value]));
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` };
}

/** La Champions indica l'ora del luogo della gara: qui diventa quella italiana. */
export function romeTimeFromLocal(value, nation) {
  const local = { date: String(value ?? '').slice(0, 10), time: String(value ?? '').slice(11, 16) };
  const zone = NATION_ZONES[nation];
  const guess = Date.parse(`${local.date}T${local.time}:00Z`);
  if (!zone || !Number.isFinite(guess)) return local;
  const seen = wallClock(new Date(guess), zone);
  const offset = Date.parse(`${seen.date}T${seen.time}:00Z`) - guess;
  return wallClock(new Date(guess - offset), 'Europe/Rome');
}

/** Turni ancora da sorteggiare: avversaria assente, "Bye" o data fittizia del 1900. */
export function isCevFixtureReady(match) {
  const names = [match.HomeTeam?.Name, match.AwayTeam?.Name].map(name => String(name ?? '').trim());
  return names.every(name => name && !/^(?:bye|tbd|tbc)$/i.test(name)) &&
    !/^1900/.test(match.MatchDateTime ?? match.MatchStartDateTimeUTC ?? '');
}

const decode = value => value.replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
  .replace(/&nbsp;/g, ' ').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const text = html => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

function endpoints(html, base) {
  return [...new Set([...html.matchAll(/\bdata-(?:score-)?endpoint=["']([^"']+)["']/gi)].map(([, url]) => decode(url)))]
    .flatMap(url => {
      if (!URL.canParse(url, base)) return [];
      const parsed = new URL(url, base);
      return parsed.protocol === 'https:' && /(?:^|\.)cev\.eu$/.test(parsed.hostname) ? [parsed.href] : [];
    });
}

/** Alcuni servizi CEV rispondono con un testo JSON dentro al JSON. */
async function readJson(load, url) {
  const value = JSON.parse(await load(url));
  return typeof value === 'string' ? JSON.parse(value) : value;
}

/** Classifiche dei gironi pubblicate nella pagina della Champions. */
export function parsePoolStandings(html) {
  const tabs = new Map([...html.matchAll(/<a\b[^>]*\bdata-tabid=["']([^"']+)["'][^>]*\bclass=["'][^"']*\bpool-tab\b[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi)]
    .map(([, id, name]) => [id, text(name)]));
  const pools = [];
  for (const [, id, body] of html.matchAll(/<tbody\b[^>]*\bdata-tabcontent=["']([^"']+)["'][^>]*>([\s\S]*?)<\/tbody>/gi)) {
    const name = tabs.get(id);
    if (!name || !/^Pool\b/i.test(name)) continue;
    const teams = [...body.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map(([, row]) => {
      const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(([, cell]) => text(cell));
      const [position, , played, won, lost] = cells.map(Number);
      const [points, setsWon, setsLost] = cells.slice(11, 14).map(Number);
      if (cells.length !== 18 || !cells[1] ||
          ![position, played, won, lost, points, setsWon, setsLost].every(value => Number.isInteger(value) && value >= 0) ||
          played !== won + lost) throw new Error(`Classifica ${name} non riconosciuta`);
      return { position, name: cells[1], played, won, lost, points, setsWon, setsLost };
    });
    if (teams.length) pools.push({ name, teams });
  }
  return pools;
}

const ROLES = { setter: 'P', 'outside spiker': 'S', 'middle blocker': 'C', opposite: 'O', libero: 'L' };
const TEAM_STATS = { 'winning spikes': 'spikes', 'kill blocks': 'blocks', aces: 'aces', 'opponent errors': 'opponentErrors' };
const count = value => Number.isInteger(value) && value >= 0 && value < 1000 ? value : undefined;

export function parseTeamStats(value) {
  const tabs = (value?.Tabs ?? []).map(tab => {
    const stats = { home: {}, away: {} };
    for (const item of tab.Statistics ?? []) {
      const key = TEAM_STATS[String(item.Name).toLowerCase()];
      if (!key) continue;
      stats.home[key] = count(item.HomeTeamValue);
      stats.away[key] = count(item.AwayTeamValue);
    }
    for (const side of ['home', 'away']) {
      if (!Object.values(TEAM_STATS).every(key => stats[side][key] !== undefined)) throw new Error('Statistiche di squadra CEV non riconosciute');
    }
    return { name: String(tab.Name), ...stats };
  });
  const total = tabs.find(tab => /^match$/i.test(tab.name));
  const sets = tabs.filter(tab => /^set \d$/i.test(tab.name)).map(({ home, away }) => ({ home, away }));
  if (!total || !sets.length) return undefined;
  return { total: { home: total.home, away: total.away }, sets };
}

export function parsePlayerStats(value, home, away) {
  const read = name => {
    const players = (value?.Teams ?? []).flatMap(team => team.Players ?? []).filter(player => player.Team === name);
    return players.map(player => {
      const numbers = ['Points', 'Spikes', 'Blocks', 'Serves', 'Reception'].map(key => count(player[key]));
      const [spikePct, receptionPct] = [player.SpikePerc, player.PositiveReceptionPerc]
        .map(text => /^\d{1,3}%$/.test(text ?? '') ? Number.parseInt(text, 10) : undefined);
      if (!player.Name || [...numbers, spikePct, receptionPct].includes(undefined)) throw new Error('Tabellino CEV non riconosciuto');
      const [points, spikes, blocks, aces, errors] = numbers;
      return { number: count(player.PlayerNumber) ?? 0, name: String(player.Name).trim(),
        role: ROLES[String(player.Position).toLowerCase()] ?? '', points, spikes, spikePct, blocks, aces, errors, receptionPct };
    // Chi ha tutti zeri non è distinguibile da chi non è entrato.
    }).filter(player => [player.points, player.errors, player.spikePct, player.receptionPct].some(Boolean))
      .sort((a, b) => b.points - a.points || a.number - b.number);
  };
  const players = { home: read(home), away: read(away) };
  return players.home.length && players.away.length ? players : undefined;
}

export async function fetchBoxScore(url, match, load = fetchText) {
  const list = endpoints(await load(url), url);
  const find = name => list.find(item => item.toLowerCase().includes(name.toLowerCase()));
  const [heroUrl, teamUrl, playerUrl] = ['getlivescorehero', 'GetTeamStatsComponentMC', 'GetPlayerStatsComponentMC'].map(find);
  if (!heroUrl || !teamUrl || !playerUrl) return undefined;
  const hero = await readJson(load, heroUrl);
  if (!match.id.endsWith(`-${hero.MatchId}`) || Number(hero.HomeTeam?.Score) !== match.result.homeSets ||
      Number(hero.AwayTeam?.Score) !== match.result.awaySets) throw new Error(`La pagina CEV è di un'altra gara o ha un altro risultato: ${url}`);
  const team = parseTeamStats(await readJson(load, teamUrl));
  if (!team || team.sets.length !== match.result.homeSets + match.result.awaySets) return undefined;
  const players = parsePlayerStats(await readJson(load, playerUrl), hero.HomeTeam.Name, hero.AwayTeam.Name);
  const minutes = /^(\d{1,3}) mins?$/i.exec(hero.Duration ?? '')?.[1];
  return { url, ...(Number(minutes) > 0 && { minutes: Number(minutes) }), ...team, ...(players && { players }) };
}

function competitionPages(season) {
  return [
    { url: 'https://championsleague.cev.eu/en/men/', source: 'cev-champions-league-men' },
    { url: 'https://championsleague.cev.eu/en/women/', source: 'cev-champions-league-women' },
    ...['men', 'women'].flatMap(gender => [
      { url: `https://cev.eu/club/cev-volleyball-cup/${season}/${gender}/`, source: `cev-cev-volleyball-cup-${gender}` },
      { url: `https://cev.eu/club/volleyball-challenge-cup/${season}/${gender}/`, source: `cev-cev-volleyball-challenge-cup-${gender}` },
    ]),
  ];
}

/**
 * Classifiche dei gironi e tabellini delle coppe europee, in un file a parte scaricato solo quando serve.
 * I tabellini già letti restano; se una fonte non risponde, resta ciò che c'era.
 */
export async function collectEuropeanCups(matches, previous, seasonStartYear, { load = fetchText, now = new Date() } = {}) {
  const warn = (label, error) => console.warn(`Coppe europee, ${label}: ${error instanceof Error ? error.message : String(error)}`);
  const current = previous?.season === seasonStartYear ? previous : undefined;
  const pools = [];
  const links = new Map();
  for (const { url, source } of competitionPages(seasonStartYear + 1)) {
    const own = matches.filter(match => match.id.startsWith(`${source}-`) && /-\d+$/.test(match.id.slice(source.length)));
    if (!own.length) continue;
    const kept = (current?.pools ?? []).filter(pool => pool.source === source);
    try {
      const html = await load(url);
      if (/pool-standings/.test(html)) {
        const ids = new Map(own.flatMap(match => [[match.home, match.homeTeamId], [match.away, match.awayTeamId]])
          .filter(([, id]) => id && !id.startsWith('cev-team-')));
        const found = parsePoolStandings(html).filter(pool => pool.teams.some(team => ids.has(team.name)));
        if (!found.length) throw new Error('classifica dei gironi non trovata');
        pools.push(...found.map(pool => ({ source, tournament: own[0].tournament, competition: own[0].competition, url, ...pool,
          teams: pool.teams.map(team => ({ ...team, ...(ids.has(team.name) && { id: ids.get(team.name) }) })) })));
      }
      for (const endpoint of endpoints(html, url).filter(item => /GetResultList/i.test(item))) {
        for (const pool of (await readJson(load, endpoint)).Pools ?? []) {
          for (const match of pool.Results ?? []) {
            if (/^https:\/\/cev\.eu\/match-centres\/[\w/-]+$/.test(match.MatchCentreUrl ?? '')) links.set(`${source}-${match.MatchId}`, match.MatchCentreUrl);
          }
        }
      }
    } catch (error) {
      warn(source, error);
      if (!pools.some(pool => pool.source === source)) pools.push(...kept);
    }
  }
  const boxScores = { ...current?.boxScores };
  const oldest = new Date(now.getTime() - BOX_SCORE_DAYS * 86400000).toISOString().slice(0, 10);
  const missing = matches.filter(match => match.result && links.has(match.id) && !boxScores[match.id] && match.date >= oldest)
    .sort((a, b) => b.date.localeCompare(a.date)).slice(0, MAX_BOX_SCORES);
  for (const match of missing) {
    try {
      const box = await fetchBoxScore(links.get(match.id), match, load);
      if (box) boxScores[match.id] = box;
      else console.warn(`Coppe europee: statistiche non ancora pubblicate per ${match.home} - ${match.away}`);
    } catch (error) {
      warn(`${match.home} - ${match.away}`, error);
    }
  }
  return { season: seasonStartYear, pools, boxScores };
}

export async function updateEuropeanCups(path, matches, seasonStartYear, options) {
  const previous = await readFile(path, 'utf8').then(JSON.parse).catch(() => undefined);
  const cups = await collectEuropeanCups(matches, previous, seasonStartYear, options);
  // Senza novità il file non cambia: niente commit inutili.
  const content = serializeFeed(cups);
  if (previous && content === serializeFeed(previous)) return false;
  await writeFile(path, content);
  console.log(`Coppe europee: ${cups.pools.length} gironi, ${Object.keys(cups.boxScores).length} tabellini.`);
  return true;
}
