export function formatDateKey(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00`);
  return Number.isFinite(date.getTime()) && date.getFullYear() >= 1 && formatDateKey(date) === value;
}

export function generateDateRange(startDate: string, days: number): string[] {
  const start = new Date(`${startDate}T00:00:00`);
  const dates: string[] = [];
  for (let index = 0; index < days; index++) {
    const date = new Date(start);
    date.setDate(date.getDate() + index);
    if (date.getFullYear() > 9999) break;
    dates.push(formatDateKey(date));
  }
  return dates;
}

export function getWeekStartForDate(dateString: string): string {
  const date = new Date(`${dateString}T00:00:00`);
  date.setDate(date.getDate() - (date.getDay() + 6) % 7);
  return formatDateKey(date);
}

function shiftWeek(week: string, count: number): string {
  const date = new Date(`${week}T00:00:00`);
  date.setDate(date.getDate() + count * 7);
  if (date.getFullYear() < 1) return '0001-01-01';
  if (date.getFullYear() > 9999) return '9999-12-27';
  return formatDateKey(date);
}

export function getCalendarWeekStarts(currentWeek: string, dates: string[]): string[] {
  if (!isCalendarDate(currentWeek) || dates.some(date => !isCalendarDate(date))) {
    throw new Error('Date del calendario non valide');
  }
  const validDates = [...dates].sort();
  const earliest = validDates.length ? getWeekStartForDate(validDates[0]) : currentWeek;
  const latest = validDates.length ? getWeekStartForDate(validDates[validDates.length - 1]) : currentWeek;
  const first = shiftWeek(earliest < currentWeek ? earliest : currentWeek, -1);
  const last = shiftWeek(latest > currentWeek ? latest : currentWeek, 1);
  const lowerLimit = shiftWeek(currentWeek, -52);
  const upperLimit = shiftWeek(currentWeek, 52);
  const start = first > lowerLimit ? first : lowerLimit;
  const end = last < upperLimit ? last : upperLimit;
  const weeks: string[] = [];
  for (let week = start; week <= end;) {
    weeks.push(week);
    const next = shiftWeek(week, 1);
    if (next <= week) break;
    week = next;
  }
  return weeks;
}

export function getCalendarCounts(matches: { date: string; restingTeam?: string }[]) {
  const counts = new Map<string, { games: number; rests: number }>();
  for (const match of matches) {
    const count = counts.get(match.date) ?? { games: 0, rests: 0 };
    if (match.restingTeam) count.rests++;
    else count.games++;
    counts.set(match.date, count);
  }
  return counts;
}
