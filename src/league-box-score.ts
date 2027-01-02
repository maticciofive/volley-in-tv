import { getOfficialMatchDetailUrl } from './match-details.ts';
import { seasonOf } from './seasons.ts';

export interface LeagueStats {
  serves: number; serveErrors: number; aces: number;
  receptions: number; receptionErrors: number; receptionPct: number; perfectPct: number;
  attacks: number; attackErrors: number; attackBlocked: number; spikes: number; spikePct: number; blocks: number;
}
export interface LeagueTeamStats extends LeagueStats { opponentErrors: number }
export interface LeaguePlayerStats extends LeagueStats { number: number; name: string; libero?: boolean; points: number; balance: number }
export interface LeagueBoxScore {
  url: string;
  minutes?: number;
  total: { home: LeagueTeamStats; away: LeagueTeamStats };
  sets: { home: LeagueTeamStats; away: LeagueTeamStats }[];
  players: { home: LeaguePlayerStats[]; away: LeaguePlayerStats[] };
}

export interface LeagueMatch { id: string; date: string; competition: string; home: string; away: string; detailUrl?: string }

const COMPETITIONS = ['superlega', 'a1f', 'a2f', 'a2m', 'a3m'];

/** L'A3 femminile è gestita dalla Federazione, che non pubblica il tabellino. */
export function hasLeagueBoxScore(match: LeagueMatch): boolean {
  return COMPETITIONS.includes(match.competition) && !match.id.startsWith('cev-') &&
    (getOfficialMatchDetailUrl(match.detailUrl) !== undefined || match.id.startsWith('legavolley-cup-'));
}

/** Efficienza in attacco: (vincenti - errori - murate) / attacchi. */
export function attackEfficiency(stats: LeagueStats): number | undefined {
  return stats.attacks ? Math.round((stats.spikes - stats.attackErrors - stats.attackBlocked) / stats.attacks * 100) : undefined;
}

const STATS: (keyof LeagueStats)[] = ['serves', 'serveErrors', 'aces', 'receptions', 'receptionErrors', 'receptionPct', 'perfectPct',
  'attacks', 'attackErrors', 'attackBlocked', 'spikes', 'spikePct', 'blocks'];
const isObject = (value: unknown): value is Record<string, unknown> => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
const hasNumbers = (value: unknown, keys: string[]) => isObject(value) && keys.every(key => Number.isFinite(value[key]));
const isPair = (value: unknown, check: (side: unknown) => boolean) => isObject(value) && check(value.home) && check(value.away);
const isTeam = (value: unknown) => hasNumbers(value, [...STATS, 'opponentErrors']);
const isPlayers = (value: unknown) => Array.isArray(value) && value.every(player =>
  hasNumbers(player, [...STATS, 'number', 'points', 'balance']) && typeof player.name === 'string');

export function readLeagueBoxScore(value: unknown): LeagueBoxScore {
  if (!isObject(value) || typeof value.url !== 'string' ||
      !/^https:\/\/(?:ww2\.legavolley|ww5\.legavolleyfemminile)\.it\//.test(value.url) ||
      !isPair(value.total, isTeam) || !Array.isArray(value.sets) || !value.sets.every(set => isPair(set, isTeam)) ||
      !isPair(value.players, isPlayers)) throw new Error('Tabellino non valido');
  return value as unknown as LeagueBoxScore;
}

/** Un file per gara, scaricato solo aprendo la voce. `null` se la Lega non l'ha ancora pubblicato. */
export async function loadLeagueBoxScore(baseUrl: string, match: LeagueMatch): Promise<LeagueBoxScore | null> {
  const url = new URL(`box-scores/${seasonOf(match.date)}/${encodeURIComponent(match.id)}.json`, new URL(baseUrl, window.location.href));
  const response = await fetch(url, { credentials: 'omit', signal: AbortSignal.timeout(20000) });
  // La copia su Cloudflare risponde con la pagina dell'app quando il file non c'è.
  if (response.status === 404 || response.headers.get('content-type')?.includes('text/html')) return null;
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return readLeagueBoxScore(await response.json());
}
