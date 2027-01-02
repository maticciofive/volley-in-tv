/**
 * Classifiche di Serie A calcolate dai risultati, che per SuperLega, A1, A2 e A3 maschile vengono
 * dalle Leghe. Ordine: punti, vittorie, quoziente set, quoziente punti.
 * La tabella FIPAV resta di riserva: vale se ha più gare dei risultati raccolti e fornisce le
 * eventuali penalizzazioni (`adjustment`), conservate anche quando non è raggiungibile.
 */
const SERIE_A = new Set(['superlega', 'a1f', 'a2f', 'a2m', 'a3m', 'a3f']);

function tally(table, matches) {
  const rows = new Map(table.teams.map(team => [team.id, {
    played: 0, won: 0, lost: 0, points: 0, sets: [0, 0], rallies: [0, 0],
  }]));
  const add = (id, own, other, points, side) => {
    const row = rows.get(id);
    row.played++;
    row[own > other ? 'won' : 'lost']++;
    row.points += own > other ? (other === 2 ? 2 : 3) : own === 2 ? 1 : 0;
    row.sets[0] += own;
    row.sets[1] += other;
    for (const set of points) {
      row.rallies[0] += set[side];
      row.rallies[1] += set[side === 'home' ? 'away' : 'home'];
    }
  };
  for (const match of matches) {
    if (match.tournament || match.restingTeam || !match.result || match.competition !== table.competition ||
        match.group !== table.group || !rows.has(match.homeTeamId) || !rows.has(match.awayTeamId)) continue;
    const { homeSets, awaySets, setPoints = [] } = match.result;
    add(match.homeTeamId, homeSets, awaySets, setPoints, 'home');
    add(match.awayTeamId, awaySets, homeSets, setPoints, 'away');
  }
  return rows;
}

const ratio = ([own, other]) => other ? own / other : own ? Infinity : 0;
const compare = (a, b) => a === b ? 0 : b > a ? 1 : -1;

/** `isOfficial(table)` dice se la tabella è appena arrivata dalla FIPAV. */
export function applyLeagueStandings(standings, matches, isOfficial = () => false) {
  return standings.map(table => {
    if (!SERIE_A.has(table.competition)) return table;
    const rows = tally(table, matches);
    // Mancano risultati rispetto alla tabella esistente: meglio non far tornare indietro la classifica.
    if (table.teams.some(team => rows.get(team.id).played < team.played)) return table;
    const official = isOfficial(table);
    const teams = table.teams.map(team => {
      const row = rows.get(team.id);
      const adjustment = official && row.played === team.played ? team.points - row.points : team.adjustment ?? 0;
      const { adjustment: _old, ...rest } = team;
      return {
        row, previous: team.position,
        team: {
          ...rest, points: row.points + adjustment, played: row.played, won: row.won, lost: row.lost,
          ...(adjustment !== 0 && { adjustment }),
        },
      };
    }).sort((a, b) => compare(a.team.points, b.team.points) || compare(a.row.won, b.row.won) ||
      compare(ratio(a.row.sets), ratio(b.row.sets)) || compare(ratio(a.row.rallies), ratio(b.row.rallies)) ||
      a.previous - b.previous);
    return { ...table, teams: teams.map(({ team }, index) => ({ ...team, position: index + 1 })) };
  });
}
