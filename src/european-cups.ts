export interface CupPoolTeam {
  position: number; name: string; id?: string;
  played: number; won: number; lost: number; points: number; setsWon: number; setsLost: number;
}

export interface CupPool { tournament: string; competition: string; url: string; name: string; teams: CupPoolTeam[] }

export interface TeamStats { spikes: number; blocks: number; aces: number; opponentErrors: number }

export interface PlayerStats {
  number: number; name: string; role: string; points: number; spikes: number; spikePct: number;
  blocks: number; aces: number; errors: number; receptionPct: number;
}

export interface BoxScore {
  url: string;
  minutes?: number;
  total: { home: TeamStats; away: TeamStats };
  sets: { home: TeamStats; away: TeamStats }[];
  players?: { home: PlayerStats[]; away: PlayerStats[] };
}

export interface EuropeanCups { season: number; pools: CupPool[]; boxScores: Record<string, BoxScore> }

interface CupMatch {
  id: string; date: string; time: string; home: string; away: string; homeTeamId?: string; awayTeamId?: string;
  competition: string; tournament?: string; round: string;
  result?: { homeSets: number; awaySets: number };
}

export const isEuropeanMatch = (match: { id: string }) => match.id.startsWith('cev-');

const isObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const hasNumbers = (value: unknown, keys: string[]) => isObject(value) && keys.every(key => Number.isFinite(value[key]));
const isTeamStats = (value: unknown) => hasNumbers(value, ['spikes', 'blocks', 'aces', 'opponentErrors']);
const isPair = (value: unknown, check: (side: unknown) => boolean) => isObject(value) && check(value.home) && check(value.away);

function isBoxScore(value: unknown): value is BoxScore {
  return isObject(value) && typeof value.url === 'string' && /^https:\/\/cev\.eu\//.test(value.url) &&
    isPair(value.total, isTeamStats) && Array.isArray(value.sets) && value.sets.every(set => isPair(set, isTeamStats)) &&
    (value.players === undefined || isPair(value.players, side => Array.isArray(side) && side.every(player =>
      hasNumbers(player, ['number', 'points', 'spikes', 'spikePct', 'blocks', 'aces', 'errors', 'receptionPct']) && typeof player.name === 'string')));
}

function isPool(value: unknown): value is CupPool {
  return isObject(value) && ['tournament', 'competition', 'url', 'name'].every(key => typeof value[key] === 'string') &&
    Array.isArray(value.teams) && value.teams.every(team =>
    hasNumbers(team, ['position', 'played', 'won', 'lost', 'points', 'setsWon', 'setsLost']) && typeof team.name === 'string');
}

/** Le voci non riconosciute si scartano: le altre restano utilizzabili. */
export function readEuropeanCups(value: unknown): EuropeanCups {
  if (!isObject(value) || !Number.isInteger(value.season)) throw new Error('Dati delle coppe europee non validi');
  return {
    season: value.season as number,
    pools: Array.isArray(value.pools) ? value.pools.filter(isPool) : [],
    boxScores: Object.fromEntries(Object.entries(isObject(value.boxScores) ? value.boxScores : {})
      .filter((entry): entry is [string, BoxScore] => isBoxScore(entry[1]))),
  };
}

const ROUNDS: [RegExp, string][] = [
  [/32nd Finals/i, 'Trentaduesimi'], [/16th Finals/i, 'Sedicesimi'], [/8th Finals/i, 'Ottavi'],
  [/Play ?-?Offs?/i, 'Play-off'], [/4th Finals|Quarter ?finals/i, 'Quarti'], [/Semi ?-?finals/i, 'Semifinale'],
  [/Finals?(?: Match)?$/i, 'Finale'],
];

export interface CupTie { round: string; opponent: string; games: CupMatch[]; outcome?: 'avanti' | 'fuori' }

/** Punti della gara nel doppio confronto: 3 per 3-0 e 3-1, 2 per 3-2, 1 per 2-3. */
function tiePoints(match: CupMatch, teamId: string): number {
  const { homeSets, awaySets } = match.result!;
  const [own, other] = match.homeTeamId === teamId ? [homeSets, awaySets] : [awaySets, homeSets];
  return own > other ? (other === 2 ? 2 : 3) : own === 2 ? 1 : 0;
}

/** Turni a eliminazione di una squadra, coppa per coppa. Le gare dei gironi stanno nella classifica. */
export function getCupPath(matches: CupMatch[], teamId: string, competition: string): { tournament: string; ties: CupTie[] }[] {
  const cups = new Map<string, Map<string, CupTie>>();
  const own = matches.filter(match => isEuropeanMatch(match) && match.tournament && match.competition === competition &&
    (match.homeTeamId === teamId || match.awayTeamId === teamId) && !/\bPool\b/i.test(match.round))
    .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  for (const match of own) {
    const stage = match.round.split(' · ').slice(1).join(' · ') || match.round;
    const round = ROUNDS.find(([pattern]) => pattern.test(stage))?.[1] ?? stage;
    const opponent = match.homeTeamId === teamId ? match.away : match.home;
    const ties = cups.get(match.tournament!) ?? new Map<string, CupTie>();
    cups.set(match.tournament!, ties);
    const tie = ties.get(`${round}:${opponent}`) ?? { round, opponent, games: [] };
    tie.games.push(match);
    ties.set(`${round}:${opponent}`, tie);
  }
  return [...cups].map(([tournament, entries]) => {
    const ties = [...entries.values()];
    return { tournament, ties: ties.map((tie, index) => {
      if (index < ties.length - 1) return { ...tie, outcome: 'avanti' as const };
      if (tie.games.length !== 2 || !tie.games.every(game => game.result)) return tie;
      const points = tie.games.reduce((total, game) => total + tiePoints(game, teamId), 0);
      // Con 3 punti a testa decide il golden set, che qui non si conosce.
      return points === 3 ? tie : { ...tie, outcome: points > 3 ? 'avanti' as const : 'fuori' as const };
    }) };
  });
}

let pending: { key: string; data: Promise<EuropeanCups> } | undefined;

/** File a parte, scaricato solo aprendo una squadra o una gara di coppa; si rilegge ogni 10 minuti. */
export function loadEuropeanCups(baseUrl: string, now = Date.now()): Promise<EuropeanCups> {
  const key = String(Math.floor(now / 600000));
  if (pending?.key === key) return pending.data;
  const data = fetch(new URL(`european-cups.json?t=${key}`, new URL(baseUrl, window.location.href)), { credentials: 'omit', signal: AbortSignal.timeout(20000) })
    .then(response => {
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      return response.json();
    }).then(readEuropeanCups);
  pending = { key, data };
  // Dopo un errore si riprova alla prossima apertura.
  data.catch(() => { if (pending?.data === data) pending = undefined; });
  return data;
}
