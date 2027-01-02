import { areCompletedSetPoints } from '../src/set-points.ts';
import { womenMatchScore } from '../workers/live-source/worker.js';
import { completedWomenResult } from './live-results.mjs';

const text = html => html.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
  .replace(/&(?:rsquo|#0*39|#0*8217);/gi, "'").replace(/\s+/g, ' ').trim();
const normalize = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Pagina ufficiale da cui leggere i parziali: tabellino della Lega maschile o match center femminile. */
export function detailSource(detailUrl) {
  if (typeof detailUrl !== 'string' || !URL.canParse(detailUrl)) return undefined;
  const url = new URL(detailUrl);
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return undefined;
  const men = url.hostname === 'ww2.legavolley.it' && /^\/Tabellino(?:Gara)?\.asp$/i.test(url.pathname) &&
    url.searchParams.get('IdGara');
  if (men && /^\d+$/.test(men)) {
    return { kind: 'men', url: `https://ww2.legavolley.it/TabellinoGara.asp?IdGara=${men}`, encoding: 'windows-1252' };
  }
  const women = url.hostname === 'www.legavolleyfemminile.it' && url.pathname.match(/^\/match-center\/(\d+)\/?$/)?.[1];
  if (women) return { kind: 'women', url: `https://www.legavolleyfemminile.it/match-center/${women}/?no_cache_sa=1` };
  return undefined;
}

/** Le coppe maschili hanno il numero della gara nell'identificativo: serve finché manca il link al tabellino. */
export function matchDetailSource(match) {
  const cup = match.id?.match(/^legavolley-cup-\d+-(\d+)$/)?.[1];
  return detailSource(match.detailUrl ?? (cup && `https://ww2.legavolley.it/Tabellino.asp?IdGara=${cup}`));
}

export function parseMenBoxScore(html) {
  // Le stesse celle ricorrono più sotto per i giocatori: valgono solo quelle prima della data.
  const names = [...html.split(/<th>\s*Data\s*<\/th>/i)[0].matchAll(
    /<td\b[^>]*\bclass=["']DettaglioA["'][^>]*>([\s\S]*?)<\/td>\s*<td\b[^>]*\b(?:id|class)=["']HighCol["'][^>]*>([\s\S]*?)<\/td>/gi)]
    .map(([, name, sets]) => ({ name: text(name), sets: text(sets) }));
  const date = html.match(/<th>\s*Data\s*<\/th>[\s\S]*?<td\b[^>]*>\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/i);
  const table = html.match(/<th\b[^>]*>\s*Set\.*\s*<\/th>\s*<th\b[^>]*>\s*Durata\s*<\/th>([\s\S]*?)<th\b[^>]*>\s*TOT\s*<\/th>/i)?.[1];
  if (names.length !== 2 || !names.every(team => team.name && /^[0-3]$/.test(team.sets)) || !date || !table) {
    throw new Error('Tabellino maschile non riconosciuto');
  }
  const setPoints = [];
  for (const [row] of table.matchAll(/<tr\b[^>]*>\s*<td\b[\s\S]*?<\/tr>/gi)) {
    const cells = [...row.matchAll(/<td\b[^>]*>([\s\S]*?)<\/td>/gi)].map(([, cell]) => text(cell));
    const points = cells.at(-1)?.match(/^(\d{1,3})\s*-\s*(\d{1,3})$/);
    if (Number(cells[0]) !== setPoints.length + 1 || !points) throw new Error('Parziali del tabellino non riconosciuti');
    // I set non giocati compaiono come 0-0.
    if (Number(points[1]) + Number(points[2]) === 0) break;
    setPoints.push({ home: Number(points[1]), away: Number(points[2]) });
  }
  return {
    home: names[0].name, away: names[1].name, date: `${date[3]}-${date[2].padStart(2, '0')}-${date[1].padStart(2, '0')}`,
    homeSets: Number(names[0].sets), awaySets: Number(names[1].sets), setPoints,
  };
}

export function sameTeam(first, second) {
  const [a, b] = [normalize(first), normalize(second)];
  return a === b || a.split(' ').some(word => word.length >= 5 && word !== 'volley' && b.split(' ').includes(word));
}

/** Parziali della gara indicata, solo se squadre, data e risultato coincidono; altrimenti niente. */
export function readSetPoints(html, match, kind) {
  let score;
  if (kind === 'women') {
    score = completedWomenResult(womenMatchScore(html, { home: match.home, away: match.away }, match.date));
  } else {
    const box = parseMenBoxScore(html);
    const same = ['home', 'away'].every(side => sameTeam(box[side], match[side]));
    if (box.date !== match.date || !same) throw new Error(`Tabellino di un'altra gara: ${box.home} - ${box.away}, ${box.date}`);
    score = box;
  }
  if (!score || score.homeSets !== match.result.homeSets || score.awaySets !== match.result.awaySets ||
      !areCompletedSetPoints(score.setPoints, score.homeSets, score.awaySets)) return undefined;
  return score.setPoints;
}
