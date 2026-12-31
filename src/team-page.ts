import { getMatchUpdate, type SourceStatus } from './match-update.ts';

export interface TeamRef {
  competition: string;
  id: string;
}

interface TeamPageMatch {
  id: string;
  date: string;
  time: string;
  home: string;
  away: string;
  homeTeamId?: string;
  awayTeamId?: string;
  competition: string;
  group?: string;
  tournament?: string;
  detailUrl?: string;
  restingTeam?: string;
  result?: { homeSets: number; awaySets: number };
}

/** Identificativo usato nei link: campionato e codice ufficiale, per esempio bm-8387. */
export function teamSlug({ competition, id }: TeamRef): string {
  return `${competition}-${id}`;
}

export function readTeamSlug(value: string | null | undefined): TeamRef | null {
  const match = /^([a-z0-9]{2,12})-([\w-]{1,40})$/.exec(value ?? '');
  return match ? { competition: match[1], id: match[2] } : null;
}

export function teamFromSearch(search: string): TeamRef | null {
  return readTeamSlug(new URLSearchParams(search).get('squadra'));
}

/** Pagina da condividere: ha titolo e immagine propri nell'anteprima di WhatsApp, poi apre l'app sulla squadra. */
export function teamShareUrl(team: TeamRef, app: string): string {
  return new URL(`squadra/${teamSlug(team)}.html`, app).href;
}

export function getTeamGames<T extends TeamPageMatch>(matches: T[], team: TeamRef, today: string) {
  const games = matches.filter(match => !match.restingTeam && match.competition === team.competition &&
    (match.homeTeamId === team.id || match.awayTeamId === team.id))
    .sort((a, b) => `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`));
  return {
    upcoming: games.filter(match => !match.result && match.date >= today),
    // Anche le gare passate senza risultato: si vede che il dato manca.
    played: games.filter(match => match.result || match.date < today).reverse(),
  };
}

/** Vittoria o sconfitta dal punto di vista della squadra. */
export function isTeamWin(match: TeamPageMatch, teamId: string): boolean | undefined {
  if (!match.result) return undefined;
  const homeWins = match.result.homeSets > match.result.awaySets;
  return match.homeTeamId === teamId ? homeWins : !homeWins;
}

/** Aggiornamento più recente tra le fonti della squadra. */
export function getTeamUpdate(matches: TeamPageMatch[], statuses: SourceStatus): string | undefined {
  return matches.filter(match => !match.tournament).map(match => getMatchUpdate(match, statuses))
    .filter((value): value is string => Boolean(value)).sort((a, b) => Date.parse(b) - Date.parse(a))[0];
}
