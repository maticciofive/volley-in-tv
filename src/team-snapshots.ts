import { getRomeDateTime } from './forecast.ts';

export interface TeamRecentResult {
  date: string;
  time: string;
  opponent: string;
  teamSets: number;
  opponentSets: number;
  isHome: boolean;
}

interface TeamConditions {
  position?: number;
  recent: TeamRecentResult[];
}

export interface TeamSnapshot {
  createdAt: string;
  scheduledAt: string;
  competition: string;
  group?: string;
  tournament?: string;
  homeTeamId: string;
  awayTeamId: string;
  origin: 'recorded' | 'reconstructed';
  rankingOrigin: 'official' | 'reconstructed';
  home: TeamConditions;
  away: TeamConditions;
}

interface SnapshotMatch {
  id: string;
  date: string;
  time: string;
  competition: string;
  group?: string;
  tournament?: string;
  restingTeam?: string;
  home: string;
  away: string;
  homeTeamId?: string;
  awayTeamId?: string;
  result?: { homeSets: number; awaySets: number };
  teamSnapshot?: TeamSnapshot;
}

interface SnapshotStandings {
  competition: string;
  group?: string;
  teams: { id: string; position: number }[];
}

const kickoffPattern = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export function isTeamSnapshot(value: unknown): value is TeamSnapshot {
  if (!value || typeof value !== 'object') return false;
  const snapshot = value as Partial<TeamSnapshot>;
  const validConditions = (team: TeamConditions | undefined) => Boolean(team &&
    (team.position === undefined || (Number.isInteger(team.position) && team.position > 0)) &&
    Array.isArray(team.recent) && team.recent.length <= 5 &&
    team.recent.every(result => result && datePattern.test(result.date) &&
      typeof result.time === 'string' && typeof result.opponent === 'string' &&
      Number.isInteger(result.teamSets) && result.teamSets >= 0 && result.teamSets <= 3 &&
      Number.isInteger(result.opponentSets) && result.opponentSets >= 0 && result.opponentSets <= 3 &&
      typeof result.isHome === 'boolean'));
  return typeof snapshot.createdAt === 'string' && Number.isFinite(Date.parse(snapshot.createdAt)) &&
    typeof snapshot.scheduledAt === 'string' &&
    (kickoffPattern.test(snapshot.scheduledAt) ||
      (snapshot.origin === 'reconstructed' && datePattern.test(snapshot.scheduledAt))) &&
    typeof snapshot.competition === 'string' &&
    (snapshot.group === undefined || typeof snapshot.group === 'string') &&
    (snapshot.tournament === undefined || typeof snapshot.tournament === 'string') &&
    typeof snapshot.homeTeamId === 'string' && typeof snapshot.awayTeamId === 'string' &&
    (snapshot.origin === 'recorded' || snapshot.origin === 'reconstructed') &&
    (snapshot.rankingOrigin === 'official' || snapshot.rankingOrigin === 'reconstructed') &&
    validConditions(snapshot.home) && validConditions(snapshot.away);
}

export function getTeamSnapshot(match: SnapshotMatch): TeamSnapshot | undefined {
  const snapshot = match.teamSnapshot;
  const kickoff = `${match.date}T${match.time}`;
  if (!isTeamSnapshot(snapshot) || snapshot.competition !== match.competition ||
      snapshot.group !== match.group || snapshot.tournament !== match.tournament ||
      snapshot.homeTeamId !== match.homeTeamId || snapshot.awayTeamId !== match.awayTeamId ||
      snapshot.scheduledAt !== (kickoffPattern.test(kickoff) ? kickoff : match.date)) return undefined;
  if (snapshot.origin === 'recorded' &&
      (!kickoffPattern.test(kickoff) || getRomeDateTime(new Date(snapshot.createdAt)) >= kickoff)) return undefined;
  const cutoff = snapshot.origin === 'recorded'
    ? getRomeDateTime(new Date(snapshot.createdAt)) : match.date;
  if ([...snapshot.home.recent, ...snapshot.away.recent]
    .some(result => `${result.date}T${result.time}` >= cutoff)) return undefined;
  return snapshot;
}

/** Oltre questo anticipo il feed non salva le condizioni: l'app mostra la classifica attuale. */
export const SNAPSHOT_DAYS_AHEAD = 10;

export function saveTeamSnapshots<T extends SnapshotMatch>(
  matches: T[], previousMatches: T[], now: Date, standings: SnapshotStandings[] = [],
  { daysAhead = Infinity }: { daysAhead?: number } = {},
): T[] {
  const horizon = Number.isFinite(daysAhead)
    ? getRomeDateTime(new Date(now.getTime() + daysAhead * 86400000)).slice(0, 10) : undefined;
  const currentTime = getRomeDateTime(now);
  const previous = new Map(previousMatches.map(match => [match.id, match]));
  const fixtureKey = (match: SnapshotMatch) => JSON.stringify([
    match.competition, match.group, match.tournament, match.date, match.time,
    match.homeTeamId, match.awayTeamId,
  ]);
  const previousByFixture = new Map<string, T[]>();
  for (const match of previousMatches) {
    const key = fixtureKey(match);
    previousByFixture.set(key, [...(previousByFixture.get(key) ?? []), match]);
  }
  const groups = new Map<string, T[]>();
  const cups = new Map<string, T[]>();
  const groupKey = (match: SnapshotMatch) => JSON.stringify([match.competition, match.group]);
  for (const match of matches) {
    const key = groupKey(match);
    const group = groups.get(key) ?? [];
    group.push(match);
    groups.set(key, group);
    if (match.tournament) {
      const competitionCups = cups.get(match.competition) ?? [];
      competitionCups.push(match);
      cups.set(match.competition, competitionCups);
    }
  }
  const cached = new Map<string, { positions: Map<string, number>; recent: Map<string, TeamRecentResult[]> }>();
  const buildData = (match: T, cutoff: string, table?: SnapshotStandings) => {
    const leagueKey = JSON.stringify([match.competition, table?.group ?? match.group]);
    const key = JSON.stringify([leagueKey, cutoff]);
    let data = cached.get(key);
    if (!data) {
      const group = (groups.get(leagueKey) ?? []).filter(game => !game.tournament);
      const recent = new Map<string, TeamRecentResult[]>();
      const stats = new Map<string, { points: number; wins: number; setsFor: number; setsAgainst: number }>();
      const addTeam = (id: string) => {
        if (!stats.has(id)) stats.set(id, { points: 0, wins: 0, setsFor: 0, setsAgainst: 0 });
      };
      for (const team of table?.teams ?? []) addTeam(team.id);
      for (const game of group) {
        if (!game.tournament && !game.restingTeam) {
          if (game.homeTeamId) addTeam(game.homeTeamId);
          if (game.awayTeamId) addTeam(game.awayTeamId);
        }
      }
      for (const game of [...group, ...(cups.get(match.competition) ?? [])]) {
        if (!game.result || game.restingTeam || !game.homeTeamId || !game.awayTeamId ||
            `${game.date}T${game.time}` >= cutoff) continue;
        const { homeSets, awaySets } = game.result;
        if (!((homeSets === 3 && awaySets >= 0 && awaySets < 3) ||
              (awaySets === 3 && homeSets >= 0 && homeSets < 3))) continue;
        for (const isHome of [true, false]) {
          const id = isHome ? game.homeTeamId : game.awayTeamId;
          const teamSets = isHome ? homeSets : awaySets;
          const opponentSets = isHome ? awaySets : homeSets;
          const results = recent.get(id) ?? [];
          results.push({
            date: game.date, time: game.time, opponent: isHome ? game.away : game.home,
            teamSets, opponentSets, isHome,
          });
          recent.set(id, results);
          if (!game.tournament) {
            const team = stats.get(id);
            if (team) {
              team.points += teamSets === 3 ? (opponentSets === 2 ? 2 : 3) : teamSets === 2 ? 1 : 0;
              team.wins += Number(teamSets === 3);
              team.setsFor += teamSets;
              team.setsAgainst += opponentSets;
            }
          }
        }
      }
      for (const [id, results] of recent) {
        recent.set(id, results.sort((a, b) =>
          b.date.localeCompare(a.date) || b.time.localeCompare(a.time)).slice(0, 5));
      }
      const ratio = (team: { setsFor: number; setsAgainst: number }) =>
        team.setsAgainst ? team.setsFor / team.setsAgainst : team.setsFor ? Infinity : 0;
      type RankedTeam = [string, { points: number; wins: number; setsFor: number; setsAgainst: number }];
      const compare = (a: RankedTeam, b: RankedTeam) =>
        b[1].points - a[1].points || b[1].wins - a[1].wins ||
        (ratio(a[1]) === ratio(b[1]) ? 0 : ratio(a[1]) > ratio(b[1]) ? -1 : 1);
      const ranked = [...stats.entries()].sort(compare);
      const positions = new Map<string, number>();
      let position = 1;
      ranked.forEach((entry, index) => {
        if (index > 0 && compare(ranked[index - 1], entry) !== 0) position = index + 1;
        positions.set(entry[0], position);
      });
      data = { positions, recent };
      cached.set(key, data);
    }
    return data;
  };
  return matches.map(match => {
    if (!match.homeTeamId || !match.awayTeamId || match.restingTeam) return match;
    const kickoff = `${match.date}T${match.time}`;
    const started = Boolean(match.result || match.date < currentTime.slice(0, 10) ||
      (kickoffPattern.test(kickoff) && kickoff <= currentTime));
    if (!started && !kickoffPattern.test(kickoff)) return match;
    if (!started && horizon !== undefined && match.date > horizon) {
      if (!match.teamSnapshot) return match;
      const { teamSnapshot: _distant, ...rest } = match;
      return rest as T;
    }
    const candidates = previousByFixture.get(fixtureKey(match)) ?? [];
    const old = previous.get(match.id) ?? (candidates.length === 1 ? candidates[0] : undefined);
    const oldSnapshot = old?.teamSnapshot ?? match.teamSnapshot;
    const saved = getTeamSnapshot({ ...match, teamSnapshot: oldSnapshot });
    if (oldSnapshot && !saved) {
      console.warn(`Dati pre-gara precedenti non validi per la gara ${match.id}; verranno ricostruiti o aggiornati.`);
    }
    if (started && saved) return { ...match, teamSnapshot: saved };
    const cutoff = started ? match.date : currentTime;
    const findTable = (id: string) => standings.find(table =>
      table.competition === match.competition && table.group === match.group &&
      table.teams.some(team => team.id === id)) ?? (match.tournament
        ? standings.find(table => table.competition === match.competition &&
          table.teams.some(team => team.id === id)) : undefined);
    const homeTable = findTable(match.homeTeamId);
    const awayTable = findTable(match.awayTeamId);
    const official = !started && homeTable !== undefined && awayTable !== undefined;
    const conditions = (id: string, table?: SnapshotStandings): TeamConditions => {
      const data = buildData(match, cutoff, table);
      return {
        position: official ? table?.teams.find(team => team.id === id)?.position : data.positions.get(id),
        recent: data.recent.get(id) ?? [],
      };
    };
    const home = conditions(match.homeTeamId, homeTable);
    const away = conditions(match.awayTeamId, awayTable);
    const rankingOrigin = official ? 'official' : 'reconstructed';
    if (!started && saved?.origin === 'recorded' && saved.rankingOrigin === rankingOrigin &&
        JSON.stringify(saved.home) === JSON.stringify(home) && JSON.stringify(saved.away) === JSON.stringify(away)) {
      return { ...match, teamSnapshot: saved };
    }
    return {
      ...match,
      teamSnapshot: {
        createdAt: now.toISOString(),
        scheduledAt: kickoffPattern.test(kickoff) ? kickoff : match.date,
        competition: match.competition, group: match.group, tournament: match.tournament,
        homeTeamId: match.homeTeamId, awayTeamId: match.awayTeamId,
        origin: started ? 'reconstructed' : 'recorded',
        rankingOrigin, home, away,
      },
    };
  });
}
