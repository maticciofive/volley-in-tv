import { europeanCupOf } from './european-cup-codes.ts';

/** Campionato seguito: tutta la categoria (group «*») oppure un solo girone. */
export interface FollowedLeague {
  competition: string;
  group: string;
}

export const ALL_GROUPS = '*';
export const FOLLOWED_LEAGUES_KEY = 'volley-in-tv-leagues';
export const ONLY_LEAGUES_KEY = 'volley-in-tv-only-leagues';

export const leagueKey = ({ competition, group }: FollowedLeague) => `${competition}:${group}`;

const isLeague = (value: unknown): value is FollowedLeague => {
  const { competition, group } = (value ?? {}) as Partial<FollowedLeague>;
  return typeof competition === 'string' && /^[a-z0-9]{2,12}$/.test(competition) &&
    typeof group === 'string' && /^(?:\*|[A-Za-z0-9]{1,3})$/.test(group);
};

export function readFollowedLeagues(storage: Pick<Storage, 'getItem'>): FollowedLeague[] {
  try {
    const value: unknown = JSON.parse(storage.getItem(FOLLOWED_LEAGUES_KEY) ?? '[]');
    if (Array.isArray(value)) return [...new Map(value.filter(isLeague).map(item => [leagueKey(item), item])).values()];
  } catch {
    // Dato rovinato: si riparte da un elenco vuoto.
  }
  return [];
}

export function writeFollowedLeagues(storage: Pick<Storage, 'setItem'>, leagues: FollowedLeague[]): void {
  storage.setItem(FOLLOWED_LEAGUES_KEY, JSON.stringify(leagues.map(({ competition, group }) => ({ competition, group }))));
}

/** La categoria intera comprende già i suoi gironi. */
export function addLeague(leagues: FollowedLeague[], league: FollowedLeague): FollowedLeague[] {
  if (leagues.some(item => item.competition === league.competition && (item.group === ALL_GROUPS || item.group === league.group))) return leagues;
  return [...(league.group === ALL_GROUPS ? leagues.filter(item => item.competition !== league.competition) : leagues), league];
}

/** Una gara europea rientra sia nella sua coppa sia nella categoria della squadra italiana. */
export function isInLeagues(match: { id?: string; competition: string; group?: string }, leagues: FollowedLeague[]): boolean {
  const cup = europeanCupOf(match.id)?.code;
  return leagues.some(league => (cup !== undefined && league.competition === cup) || league.competition === match.competition && (league.group === ALL_GROUPS || league.group === match.group));
}

/** Nei link: «bm-F» per un girone, «bm» per tutta la categoria. */
export function readLeagueSlug(value: string | null | undefined): FollowedLeague | null {
  const match = /^([a-z0-9]{2,12})(?:-([A-Za-z0-9]{1,3}))?$/.exec(value ?? '');
  return match ? { competition: match[1], group: match[2] ?? ALL_GROUPS } : null;
}
