import { matchDetailSource, parseMenBoxScore, sameTeam } from './match-detail-source.mjs';

/** Campionati con un tabellino ufficiale della Lega. L'A3 femminile, gestita dalla Federazione, non ne ha. */
export const BOX_SCORE_COMPETITIONS = ['superlega', 'a1f', 'a2f', 'a2m', 'a3m'];

const decode = value => value.replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(Number.parseInt(code, 16)))
  .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
  .replace(/&nbsp;/gi, ' ').replace(/&quot;/gi, '"').replace(/&(?:apos|rsquo);/gi, "'").replace(/&amp;/gi, '&');
const text = html => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

/** Pagina del tabellino: le due Leghe usano lo stesso modello, su siti diversi. */
export function boxScoreSource(match) {
  if (!BOX_SCORE_COMPETITIONS.includes(match.competition) || match.id.startsWith('cev-')) return undefined;
  const source = matchDetailSource(match);
  if (source?.kind === 'men') return { url: source.url, encoding: source.encoding };
  const id = source?.url.match(/\/match-center\/(\d+)\//)?.[1];
  return id && { url: `https://ww5.legavolleyfemminile.it/TabellinoGara_i.asp?IdGara=${id}`, encoding: 'windows-1252' };
}

function number(value) {
  if (value === '.' || value === '') return 0;
  const match = value.match(/^(-?\d{1,3})%?$/);
  if (!match) throw new Error(`Valore del tabellino non riconosciuto: ${value}`);
  return Number(match[1]);
}

/** Ultime celle di ogni riga: battuta, ricezione, attacco, (invasioni a muro, solo in A3) e muro. */
function readStats(cells, hasNetFaults) {
  const values = cells.slice(hasNetFaults ? -14 : -13).map(number);
  const [serves, serveErrors, aces, receptions, receptionErrors, receptionPct, perfectPct,
    attacks, attackErrors, attackBlocked, spikes, spikePct] = values;
  return { serves, serveErrors, aces, receptions, receptionErrors, receptionPct, perfectPct,
    attacks, attackErrors, attackBlocked, spikes, spikePct, blocks: values.at(-1) };
}

function parseTeam(rows) {
  const total = rows.findIndex(row => row[0] === 'Totali squadra');
  const header = rows.slice(0, total).findLastIndex(row => row.includes('Prf%'));
  if (total < 0 || header < 0) throw new Error('Tabella della squadra non riconosciuta');
  const hasNetFaults = rows[header].includes('Inv');
  const width = hasNetFaults ? 17 : 16;
  const players = rows.slice(header + 1, total).flatMap(cells => {
    if (cells.length < width + 7 || !/^\d{1,3}$/.test(cells[0]) || !cells[1]) throw new Error('Riga giocatore non riconosciuta');
    const values = cells.slice(-width);
    // Il segno nei set dice chi è entrato, anche senza toccare palla.
    if (!cells.slice(-width - 5, -width).some(Boolean) && values.every(value => number(value) === 0)) return [];
    const name = cells[1].replace(/\s*\((?:L|C|K)\)/gi, '').trim();
    return [{ number: Number(cells[0]), name, ...(/\(L\)/i.test(cells[1]) && { libero: true }),
      points: number(values[0]), balance: number(values[2]), ...readStats(values, hasNetFaults) }];
  }).sort((a, b) => b.points - a.points || a.number - b.number);
  const sets = [];
  for (const cells of rows.slice(total + 1)) {
    const index = cells[0]?.match(/^([1-5])° Set$/i)?.[1];
    if (!index) {
      if (sets.length) break;
      continue;
    }
    if (Number(index) !== sets.length + 1 || cells.length !== width + 2) throw new Error('Statistiche del set non riconosciute');
    sets.push({ opponentErrors: number(cells[4]), ...readStats(cells, hasNetFaults) });
  }
  return { rest: rows.slice(total + 1), players, sets, total: readStats(rows[total], hasNetFaults) };
}

const tableRows = html => [...html.matchAll(/<tr\b[^>]*>([\s\S]*?)(?=<tr\b|<\/table>)/gi)]
  .map(([, row]) => [...row.matchAll(/<t[dh]\b[^>]*>([\s\S]*?)(?=<t[dh]\b|<\/tr>|$)/gi)].map(([, cell]) => text(cell)));

/** Tabellino completo della gara indicata; niente se le statistiche non sono ancora pubblicate. */
export function parseLeagueBoxScore(html, match, url) {
  const summary = parseMenBoxScore(html);
  if (summary.date !== match.date || !sameTeam(summary.home, match.home) || !sameTeam(summary.away, match.away)) {
    throw new Error(`Tabellino di un'altra gara: ${summary.home} - ${summary.away}, ${summary.date}`);
  }
  if (summary.homeSets !== match.result.homeSets || summary.awaySets !== match.result.awaySets) return undefined;
  const rows = tableRows(html);
  if (!rows.some(row => row[0] === 'Totali squadra')) return undefined;
  const home = parseTeam(rows);
  const away = parseTeam(home.rest);
  const played = match.result.homeSets + match.result.awaySets;
  if (!home.players.length || !away.players.length || !home.total.attacks || !away.total.attacks ||
      summary.setPoints.length !== played || home.sets.length < played || away.sets.length < played) return undefined;
  const sets = summary.setPoints.map((_, index) => ({ home: home.sets[index], away: away.sets[index] }));
  const errors = side => sets.reduce((sum, set) => sum + set[side].opponentErrors, 0);
  const duration = html.match(/<th\b[^>]*>\s*TOT\s*<\/th>\s*<td\b[^>]*>\s*(\d{2}):(\d{2})/i);
  const minutes = duration ? Number(duration[1]) * 60 + Number(duration[2]) : 0;
  return {
    url, ...(minutes > 0 && { minutes }),
    total: { home: { opponentErrors: errors('home'), ...home.total }, away: { opponentErrors: errors('away'), ...away.total } },
    sets, players: { home: home.players, away: away.players },
  };
}
