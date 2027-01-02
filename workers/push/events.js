import { EUROPEAN_CUPS, europeanCupOf } from '../../src/european-cup-codes.ts';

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

const leagueNames = {
  superlega: 'SuperLega', a1f: 'Serie A1 femminile', a2m: 'Serie A2 maschile', a2f: 'Serie A2 femminile', a3m: 'Serie A3 maschile',
  a3f: 'Serie A3 femminile', bm: 'Serie B maschile', b1f: 'Serie B1 femminile', b2f: 'Serie B2 femminile',
  ...Object.fromEntries(EUROPEAN_CUPS.map(cup => [cup.code, cup.name])),
};

function listGames(texts) {
  const shown = [];
  for (const text of texts) {
    if (shown.length && [...shown, text].join(' · ').length > 150) break;
    shown.push(text);
  }
  const others = texts.length - shown.length;
  return shown.join(' · ') + (others ? ` e ${others === 1 ? 'un\'altra' : `altre ${others}`}` : '');
}

/**
 * Riepiloghi per chi segue un campionato: le gare del giorno e i risultati, non un avviso per gara.
 * Si calcolano per tutti i campionati, seguiti o no, così chi inizia a seguirne uno non riceve quelli già passati.
 */
export function findLeagueEvents(matches, now) {
  const current = romeDateTime(now);
  const today = current.slice(0, 10);
  const yesterday = romeDateTime(new Date(now.getTime() - 86400000)).slice(0, 10);
  const hour = Number(current.slice(11, 13));
  const days = new Map();
  for (const match of matches) {
    if (match.date !== today && match.date !== yesterday) continue;
    // Le coppe rientrano solo in chi segue tutta la categoria.
    const groups = ['*', ...(/^[A-Za-z0-9]{1,3}$/.test(match.group ?? '') ? [match.group] : [])];
    const cup = europeanCupOf(match.id);
    const leagues = [...groups.map(group => ({ competition: match.competition, group })), ...(cup ? [{ competition: cup.code, group: '*', cup }] : [])];
    for (const { competition, group, cup } of leagues) {
      const id = `${competition}:${group}:${match.date}`;
      if (!days.has(id)) days.set(id, { id, competition, group, cup, date: match.date, games: [] });
      days.get(id).games.push(match);
    }
  }
  return [...days.values()].flatMap(({ id, competition, group, cup, date, games }) => {
    const labels = [...new Set(games.map(game => game.label))];
    const name = `${labels.length === 1 && !cup ? labels[0] : leagueNames[competition] ?? competition}${group === '*' || group === 'U' ? '' : `, girone ${group}`}`;
    // Se quel giorno la categoria ha solo le gare di questa coppa, chi segue entrambe riceve un riepilogo solo.
    const sameAs = cup && days.get(`${cup.competition}:*:${date}`).games.length === games.length ? `${cup.competition}:*` : undefined;
    const base = { league: `${competition}:${group}`, ...(sameAs && { sameAs }), url: `?campionato=${competition}${group === '*' ? '' : `-${group}`}` };
    const times = games.map(game => game.time).filter(time => time !== '00:00').sort();
    const played = games.filter(game => game.result);
    const events = [];
    if (date === today && hour >= 9 && times.length && !played.length && current < `${date}T${times[0]}`) {
      events.push({ ...base, kind: 'start', key: `league-start:${id}`, ttl: 14400, title: `Oggi: ${name}`,
        body: games.length <= 2 ? listGames(games.map(game => `${game.home} - ${game.away}${game.time === '00:00' ? '' : `, ore ${game.time}`}`))
          : `${games.length} gare, ${times[0] === times.at(-1) ? `alle ${times[0]}` : `dalle ${times[0]} alle ${times.at(-1)}`}` });
    }
    // Se manca qualche risultato si aspetta mezzogiorno del giorno dopo.
    const complete = played.length === games.length;
    if (played.length && hour >= 8 && hour < 23 && (complete || (date === yesterday && hour >= 12))) {
      events.push({ ...base, kind: 'result', key: `league-result:${id}`, ttl: 43200, title: `Risultati: ${name}`,
        body: `${complete ? '' : `${played.length} gare su ${games.length}. `}${played.length > 8
          ? `${complete ? `${played.length} gare disputate: g` : 'G'}uarda risultati e classifiche`
          : listGames(played.map(game => `${game.home} ${game.result} ${game.away}`))}` });
    }
    return events;
  });
}

export function wantsEvent(subscription, event) {
  if (!subscription.events.includes(event.kind)) return false;
  if (event.league) {
    const leagues = subscription.leagues ?? [];
    return leagues.includes(event.league) && !leagues.includes(event.sameAs);
  }
  const { match } = event;
  return subscription.matches.includes(match.id) || subscription.teams.some(team =>
    team === `${match.competition}:${match.homeId}` || team === `${match.competition}:${match.awayId}`);
}
