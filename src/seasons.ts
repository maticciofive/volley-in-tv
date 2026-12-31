/** Un anno sportivo va dal 1° agosto al 31 luglio e si indica con l'anno di inizio. */
export function seasonOf(date: string): number {
  const year = Number(date.slice(0, 4));
  return Number(date.slice(5, 7)) >= 8 ? year : year - 1;
}

export function seasonLabel(season: number): string {
  return `${season}/${String(season + 1).slice(-2)}`;
}

/** Tiene solo le gare dell'anno sportivo: alcune fonti restituiscono ancora quelle dell'anno prima. */
export function matchesOfSeason<T extends { date: string }>(matches: T[], season: number | undefined): T[] {
  return season === undefined ? matches : matches.filter(match => seasonOf(match.date) === season);
}

/** Anni sportivi consultabili, dal più recente. */
export function readSeasons(value: unknown, current: number | undefined): number[] {
  const seasons = Array.isArray(value)
    ? value.filter((item): item is number => Number.isInteger(item) && item >= 2000 && item < 2200) : [];
  return [...new Set(current === undefined ? seasons : [current, ...seasons])].sort((a, b) => b - a);
}
