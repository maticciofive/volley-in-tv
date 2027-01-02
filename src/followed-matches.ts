export interface FollowedMatch {
  id: string;
  competition: string;
  date: string;
  home: string;
  away: string;
}

export const FOLLOWED_MATCHES_KEY = 'volley-in-tv-followed-matches';

export function followedMatchKey(match: Pick<FollowedMatch, 'id' | 'competition' | 'date'>): string {
  const year = Number(match.date.slice(0, 4));
  const month = Number(match.date.slice(5, 7));
  const season = month >= 8 ? year : year - 1;
  return JSON.stringify([match.competition, match.id, season]);
}

export function readFollowedMatches(storage: Pick<Storage, 'getItem'>): FollowedMatch[] {
  const raw = storage.getItem(FOLLOWED_MATCHES_KEY);
  if (raw === null) return [];
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value) || !value.every(item =>
    item && typeof item === 'object' &&
    typeof item.id === 'string' && item.id.length > 0 &&
    typeof item.competition === 'string' && item.competition.length > 0 &&
    typeof item.home === 'string' && typeof item.away === 'string' &&
    typeof item.date === 'string' && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(item.date)
  )) {
    throw new Error('Dati delle gare seguite non validi');
  }
  const matches: FollowedMatch[] = value;
  return [...new Map(matches.map(match => [followedMatchKey(match), match])).values()];
}

export function writeFollowedMatches(storage: Pick<Storage, 'setItem'>, matches: FollowedMatch[]): void {
  storage.setItem(FOLLOWED_MATCHES_KEY, JSON.stringify(matches));
}
