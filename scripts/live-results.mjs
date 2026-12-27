import { associateLiveEvents } from '../src/live-feed.ts';

export function completedWomenResult({ homeSets, awaySets, partials }) {
  if (Math.max(homeSets, awaySets) !== 3 || Math.min(homeSets, awaySets) > 2 ||
      partials.length !== homeSets + awaySets) return undefined;
  const setPoints = partials.map((partial, index) => {
    const match = partial.match(/^(\d{1,3})\s*-\s*(\d{1,3})$/);
    if (!match) return undefined;
    const home = Number(match[1]);
    const away = Number(match[2]);
    const target = index === 4 ? 15 : 25;
    const winner = Math.max(home, away);
    const loser = Math.min(home, away);
    return winner >= target && winner - loser >= 2 && (winner === target || winner === loser + 2)
      ? { home, away } : undefined;
  });
  if (setPoints.some(set => !set) ||
      setPoints.filter(set => set.home > set.away).length !== homeSets ||
      setPoints.filter(set => set.away > set.home).length !== awaySets ||
      setPoints.slice(0, -1).filter(set => set.home > set.away).length === 3 ||
      setPoints.slice(0, -1).filter(set => set.away > set.home).length === 3) return undefined;
  return { homeSets, awaySets, setPoints };
}

export function applyLiveResults(matches, events) {
  const valid = events.filter(event => {
    const home = event.result?.homeSets;
    const away = event.result?.awaySets;
    const validResult = Number.isInteger(home) && Number.isInteger(away) &&
      Math.max(home, away) === 3 && Math.min(home, away) >= 0 && Math.min(home, away) <= 2 &&
      typeof event.checkedAt === 'string' && Number.isFinite(Date.parse(event.checkedAt));
    if (!validResult) console.warn('Risultato livescore non valido: aggiornamento ignorato');
    return validResult;
  });
  const associated = associateLiveEvents(matches, valid);
  return matches.map(match => {
    const event = associated.get(match.id);
    return event ? {
      ...match, result: event.result, liveResultSource: { source: event.source, checkedAt: event.checkedAt },
    } : match;
  });
}

export function retainPreviousResults(matches, previousMatches) {
  const previousById = new Map(previousMatches.map(match => [match.id, match]));
  return matches.map(match => {
    const old = previousById.get(match.id);
    if (match.result || !old?.result || !['men', 'women', 'fipav'].includes(old.liveResultSource?.source) ||
        typeof old.liveResultSource?.checkedAt !== 'string' || !Number.isFinite(Date.parse(old.liveResultSource.checkedAt)) ||
        !match.homeTeamId || !match.awayTeamId ||
        old.date !== match.date || old.competition !== match.competition ||
        old.group !== match.group || old.tournament !== match.tournament ||
        old.homeTeamId !== match.homeTeamId || old.awayTeamId !== match.awayTeamId) return match;
    return { ...match, result: old.result, liveResultSource: old.liveResultSource };
  });
}
