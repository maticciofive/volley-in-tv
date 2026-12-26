interface Team {
  id: string;
  name: string;
}

interface TeamMatch<Competition extends string> {
  competition: Competition;
  home: string;
  away: string;
  homeTeamId?: string;
  awayTeamId?: string;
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
