export function getRomeLocalDateTime(now: number): string {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(now));
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value;
  return `${value('year')}-${value('month')}-${value('day')}T${value('hour')}:${value('minute')}`;
}

export function isMatchdayControlActive(matches: { date: string; time: string; restingTeam?: string }[], now: number): boolean {
  const local = getRomeLocalDateTime(now);
  const day = local.slice(0, 10);
  const times = matches.filter(match =>
    match.date === day && !match.restingTeam && /^([01]\d|2[0-3]):[0-5]\d$/.test(match.time))
    .map(match => match.time).sort();
  if (!times.length) return false;
  const currentMinutes = Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16));
  const toMinutes = (time: string) => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
  return currentMinutes >= toMinutes(times[0]) - 15 &&
    currentMinutes <= toMinutes(times[times.length - 1]) + 240;
}
