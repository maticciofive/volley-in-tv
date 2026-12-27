import { associateLiveEvents } from '../src/live-feed.ts';
import { areCompletedSetPoints } from '../src/set-points.ts';

export function completedWomenResult({ homeSets, awaySets, partials }) {
  if (Math.max(homeSets, awaySets) !== 3 || Math.min(homeSets, awaySets) > 2 ||
      partials.length !== homeSets + awaySets) return undefined;
  const setPoints = partials.map(partial => {
    const match = partial.match(/^(\d{1,3})\s*-\s*(\d{1,3})$/);
    return match ? { home: Number(match[1]), away: Number(match[2]) } : undefined;
  });
  if (!areCompletedSetPoints(setPoints, homeSets, awaySets)) return undefined;
  return { homeSets, awaySets, setPoints };
}

function compatiblePartialPrefix(existing, complete) {
  return !existing || (Array.isArray(existing) && existing.length < complete.length &&
    existing.every((set, index) => set?.home === complete[index].home && set?.away === complete[index].away));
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
  const associated = associateLiveEvents(matches, valid, { includeFinished: true });
  return matches.map(match => {
    const event = associated.get(match.id);
    if (!event) return match;
    const result = event.result;
    const validPoints = result.setPoints === undefined ||
      areCompletedSetPoints(result.setPoints, result.homeSets, result.awaySets);
    if (!validPoints) console.warn(`Parziali live non validi per ${match.id}`);
    const setPoints = validPoints ? result.setPoints : undefined;
    if (match.result) {
      if (!setPoints || match.result.homeSets !== result.homeSets || match.result.awaySets !== result.awaySets) return match;
      if (!compatiblePartialPrefix(match.result.setPoints, setPoints)) {
        if (match.result.setPoints?.length !== setPoints.length ||
            match.result.setPoints.some((set, index) => set?.home !== setPoints[index].home || set?.away !== setPoints[index].away)) {
          console.warn(`Parziali in conflitto per ${match.id}; conservati quelli esistenti`);
        }
        return match;
      }
      return { ...match, result: { ...match.result, setPoints } };
    }
    return {
      ...match, result: { homeSets: result.homeSets, awaySets: result.awaySets, ...(setPoints && { setPoints }) },
      liveResultSource: { source: event.source, checkedAt: event.checkedAt },
    };
  });
}

export function retainPreviousResults(matches, previousMatches) {
  const previousById = new Map(previousMatches.map(match => [match.id, match]));
  return matches.map(match => {
    const old = previousById.get(match.id);
    if (!old?.result || !match.homeTeamId || !match.awayTeamId ||
        old.date !== match.date || old.competition !== match.competition ||
        old.group !== match.group || old.tournament !== match.tournament ||
        old.homeTeamId !== match.homeTeamId || old.awayTeamId !== match.awayTeamId) return match;
    if (match.result) {
      const points = old.result.setPoints;
      if (match.result.homeSets !== old.result.homeSets || match.result.awaySets !== old.result.awaySets ||
          !areCompletedSetPoints(points, old.result.homeSets, old.result.awaySets) || !points.length ||
          !compatiblePartialPrefix(match.result.setPoints, points)) return match;
      return { ...match, result: { ...match.result, setPoints: points } };
    }
    if (!['men', 'women', 'fipav'].includes(old.liveResultSource?.source) ||
        typeof old.liveResultSource?.checkedAt !== 'string' || !Number.isFinite(Date.parse(old.liveResultSource.checkedAt))) return match;
    return { ...match, result: old.result, liveResultSource: old.liveResultSource };
  });
}
