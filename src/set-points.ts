export interface SetPoints {
  home: number;
  away: number;
}

export function areCompletedSetPoints(value: unknown, homeSets: number, awaySets: number): value is SetPoints[] {
  if (!Array.isArray(value) || value.length !== homeSets + awaySets || value.length > 5) return false;
  let homeWins = 0;
  let awayWins = 0;
  for (const [index, set] of value.entries()) {
    if (!set || typeof set !== 'object' ||
        !Number.isInteger(set.home) || !Number.isInteger(set.away) ||
        set.home < 0 || set.away < 0 || set.home > 999 || set.away > 999) return false;
    const winner = Math.max(set.home, set.away);
    const loser = Math.min(set.home, set.away);
    const target = index === 4 ? 15 : 25;
    if (winner < target || winner - loser < 2 || (winner !== target && winner !== loser + 2)) return false;
    if (set.home > set.away) homeWins++;
    else awayWins++;
    if ((homeWins === 3 || awayWins === 3) && index < value.length - 1) return false;
  }
  return homeWins === homeSets && awayWins === awaySets;
}
