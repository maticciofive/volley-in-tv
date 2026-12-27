interface Team {
  id: string;
  name: string;
}

interface TeamMatch<Competition extends string> {
  competition: Competition;
  group?: string;
  home: string;
  away: string;
  homeTeamId?: string;
  awayTeamId?: string;
}

export interface SearchTeam<Competition extends string> {
  competition: Competition;
  group?: string;
  id: string;
  name: string;
  searchNames: string[];
}

export function teamKey(team: { competition: string; id: string }): string {
  return JSON.stringify([team.competition, team.id]);
}

export function buildTeamCatalog<Competition extends string>(
  standings: { competition: Competition; group: string; teams: Team[] }[],
  matches: TeamMatch<Competition>[],
  normalize: (name: string) => string,
): SearchTeam<Competition>[] {
  const teams = new Map<string, SearchTeam<Competition>>();
  const addTeam = (competition: Competition, group: string | undefined, id: string | undefined, name: string) => {
    if (!id || !name.trim()) return;
    const key = teamKey({ competition, id });
    const existing = teams.get(key);
    const normalized = normalize(name);
    if (existing) {
      if (normalized && !existing.searchNames.includes(normalized)) existing.searchNames.push(normalized);
    } else {
      teams.set(key, { competition, group, id, name, searchNames: normalized ? [normalized] : [] });
    }
  };
  for (const table of standings) {
    for (const team of table.teams) addTeam(table.competition, table.group, team.id, team.name);
  }
  for (const match of matches) {
    addTeam(match.competition, match.group, match.homeTeamId, match.home);
    addTeam(match.competition, match.group, match.awayTeamId, match.away);
  }
  return [...teams.values()].sort((a, b) =>
    a.name.localeCompare(b.name, 'it') || a.competition.localeCompare(b.competition) ||
    (a.group ?? '').localeCompare(b.group ?? '')
  );
}

export function searchTeamCatalog<Competition extends string>(
  teams: SearchTeam<Competition>[],
  searchTerm: string,
  normalize: (name: string) => string,
): SearchTeam<Competition>[] {
  const query = normalize(searchTerm);
  if (query.length < 2) return [];
  return teams.filter(team => team.searchNames.some(name => name.includes(query) || query.includes(name)));
}

export function findSelectedTeam<Competition extends string, T extends Team>(
  standings: { competition: Competition; group: string; teams: T[] }[],
  matches: TeamMatch<Competition>[],
  searchTerm: string,
  normalize: (name: string) => string,
) {
  const query = normalize(searchTerm);
  if (query.length < 3) return undefined;

  const matchedTeamIds = new Set<string>();
  for (const match of matches) {
    for (const [name, id] of [[match.home, match.homeTeamId], [match.away, match.awayTeamId]] as const) {
      const normalizedName = normalize(name);
      if (id && normalizedName && (normalizedName.includes(query) || query.includes(normalizedName))) {
        matchedTeamIds.add(`${match.competition}:${id}`);
      }
    }
  }
  const candidates = standings.flatMap(table =>
    table.teams
      .filter(team => {
        const name = normalize(team.name);
        return (name && (name.includes(query) || query.includes(name))) ||
          matchedTeamIds.has(`${table.competition}:${team.id}`);
      })
      .map(team => ({ competition: table.competition, group: table.group, team }))
  );
  const unique = new Map(candidates.map(candidate => [
    `${candidate.competition}:${candidate.group}:${candidate.team.id}`, candidate,
  ]));
  return unique.size === 1 ? [...unique.values()][0] : undefined;
}
