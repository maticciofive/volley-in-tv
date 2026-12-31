export const EVENT_KINDS = ['start', 'result', 'highlights', 'news'];
const START_MINUTES = 15;

export function romeDateTime(date) {
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome', hourCycle: 'h23',
    year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit',
  }).formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** Avvisi possibili in questo momento; chi li spedisce scarta quelli già inviati. */
export function findEvents(matches, now) {
  const current = romeDateTime(now);
  const soon = romeDateTime(new Date(now.getTime() + START_MINUTES * 60000));
  const yesterday = romeDateTime(new Date(now.getTime() - 86400000)).slice(0, 10);
  const hour = Number(current.slice(11, 13));
  return matches.flatMap(match => {
    const names = `${match.home} - ${match.away}`;
    const kickoff = `${match.date}T${match.time}`;
    const base = { match, matchId: match.id };
    const events = [];
    if (!match.result && match.time !== '00:00' && kickoff > current && kickoff <= soon) {
      events.push({ ...base, kind: 'start', key: `start:${match.id}:${kickoff}`, ttl: 900,
        title: `Tra poco: ${names}`, body: [`Inizio alle ${match.time}`, match.label, match.where].filter(Boolean).join(' · ') });
    }
    if (match.result && match.date >= yesterday) {
      events.push({ ...base, kind: 'result', key: `result:${match.id}`, ttl: 43200,
        title: `Finale: ${match.home} ${match.result} ${match.away}`,
        body: [match.sets, match.label].filter(Boolean).join(' · ') });
    }
    // Gli highlights possono uscire di notte: si annunciano solo tra le 8 e le 23.
    if (match.video && hour >= 8 && hour < 23) {
      events.push({ ...base, kind: 'highlights', key: `highlights:${match.id}`, ttl: 43200,
        title: `Highlights: ${names}`, body: [match.label, 'Il video è disponibile'].filter(Boolean).join(' · ') });
    }
    return events;
  });
}

export function wantsEvent(subscription, event) {
  if (!subscription.events.includes(event.kind)) return false;
  const { match } = event;
  return subscription.matches.includes(match.id) || subscription.teams.some(team =>
    team === `${match.competition}:${match.homeId}` || team === `${match.competition}:${match.awayId}`);
}
