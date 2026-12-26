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
  return getMatchDates(matches, competitions, today, false);
}

export function getUpcomingMatchDates(
  matches: CalendarEntry[],
  competitions: string[],
  today: string,
): string[] {
  return getMatchDates(matches, competitions, today, true);
}

function getMatchDates(matches: CalendarEntry[], competitions: string[], today: string, upcoming: boolean): string[] {
  return [...new Set(matches
    .filter(match => !match.restingTeam && competitions.includes(match.competition) &&
      (upcoming ? match.date > today : match.date < today))
    .map(match => match.date))]
    .sort((a, b) => upcoming ? a.localeCompare(b) : b.localeCompare(a))
    .slice(0, 5);
}
