import { teamKey } from './team-search.ts';

export interface FavoriteTeam {
  competition: string;
  group?: string;
  id: string;
  name: string;
  selected: boolean;
}

export const FAVORITE_TEAMS_KEY = 'volley-in-tv-favorite-teams';

export function readFavoriteTeams(storage: Pick<Storage, 'getItem'>): FavoriteTeam[] {
  const raw = storage.getItem(FAVORITE_TEAMS_KEY);
  if (raw === null) return [];
  const value: unknown = JSON.parse(raw);
  if (!Array.isArray(value) || !value.every(item =>
    item && typeof item === 'object' &&
    typeof item.competition === 'string' && item.competition.length > 0 &&
    typeof item.id === 'string' && item.id.length > 0 &&
    typeof item.name === 'string' && item.name.length > 0 &&
    (item.group === undefined || typeof item.group === 'string') &&
    typeof item.selected === 'boolean'
  )) {
    throw new Error('Dati delle squadre preferite non validi');
  }
  const teams: FavoriteTeam[] = value;
  return [...new Map(teams.map(team => [teamKey(team), team])).values()];
}

export function writeFavoriteTeams(storage: Pick<Storage, 'setItem'>, teams: FavoriteTeam[]): void {
  storage.setItem(FAVORITE_TEAMS_KEY, JSON.stringify(teams));
}

interface FavoriteMatch {
  competition: string;
  date: string;
  time: string;
  homeTeamId?: string;
  awayTeamId?: string;
  restingTeam?: string;
  result?: unknown;
}

function getMatchesForSelectedTeams<T extends FavoriteMatch>(matches: T[], favorites: FavoriteTeam[]): T[] {
  const selected = new Set(favorites.filter(team => team.selected).map(teamKey));
  return matches.filter(match => !match.restingTeam && (
    (match.homeTeamId && selected.has(teamKey({ competition: match.competition, id: match.homeTeamId }))) ||
    (match.awayTeamId && selected.has(teamKey({ competition: match.competition, id: match.awayTeamId })))
  ));
}

export function getFavoriteUpcomingMatches<T extends FavoriteMatch>(matches: T[], favorites: FavoriteTeam[], today: string): T[] {
  return getMatchesForSelectedTeams(matches, favorites)
    .filter(match => !match.result && match.date >= today)
    .sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time));
}

export function getFavoritePlayedMatches<T extends FavoriteMatch>(matches: T[], favorites: FavoriteTeam[], today: string): T[] {
  return getMatchesForSelectedTeams(matches, favorites)
    .filter(match => Boolean(match.result) && match.date <= today)
    .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
}
