interface CalendarEntry {
  date: string;
  competition: string;
  restingTeam?: string;
}

export function getRecentMatchDates(
  matches: CalendarEntry[],
  competitions: string[],
  today: string,
): string[] {
  return [...new Set(matches
    .filter(match => !match.restingTeam && match.date < today && competitions.includes(match.competition))
    .map(match => match.date))]
    .sort((a, b) => b.localeCompare(a))
    .slice(0, 5);
}
