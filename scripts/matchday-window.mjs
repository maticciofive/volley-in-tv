export function romeLocalDateTime(now) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Rome',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);
  const value = type => parts.find(part => part.type === type)?.value;
  return `${value('year')}-${value('month')}-${value('day')}T${value('hour')}:${value('minute')}`;
}

function validTime(value) {
  return typeof value === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function romeDateForLocalTime(day, time) {
  const [year, month, date] = day.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  for (let candidateHour = hours - 3; candidateHour <= hours + 3; candidateHour++) {
    const candidate = new Date(Date.UTC(year, month - 1, date, candidateHour, minutes, 0, 0));
    if (romeLocalDateTime(candidate).slice(0, 16) === `${day}T${time}`) return candidate;
  }
  return undefined;
}

export function getMatchdayWindow(matches, now = new Date(), { preStartMinutes = 15, endGraceMinutes = 240 } = {}) {
  const local = romeLocalDateTime(now);
  const day = local.slice(0, 10);
  const todaysMatches = matches.filter(match =>
    match && match.date === day && !match.restingTeam && validTime(match.time));
  if (!todaysMatches.length) return undefined;
  const starts = todaysMatches.map(match => match.time).sort();
  const first = starts[0];
  const last = starts[starts.length - 1];
  const startDate = romeDateForLocalTime(day, first);
  if (!startDate || !Number.isFinite(startDate.getTime())) return undefined;
  const endDate = romeDateForLocalTime(day, last);
  if (!endDate || !Number.isFinite(endDate.getTime())) return undefined;
  endDate.setMinutes(endDate.getMinutes() + endGraceMinutes);
  const startDateIso = new Date(startDate.getTime() - preStartMinutes * 60 * 1000);
  if (now < startDateIso || now > endDate) return undefined;
  return { day, firstTime: first, lastTime: last, startAt: startDateIso.toISOString(), endAt: endDate.toISOString() };
}
