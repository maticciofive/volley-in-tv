import { areCompletedSetPoints, type SetPoints } from './set-points.ts';

interface LiveScoreMatch {
  competition: string;
  date: string;
  time: string;
  tournament?: string;
  restingTeam?: string;
  result?: { homeSets: number; awaySets: number };
  liveScore?: LiveScore;
}

/** Scarto tollerato tra l'orologio del dispositivo e quello del server. */
export const CLOCK_SKEW_MS = 15 * 1000;

export interface LiveScore {
  status: 'live';
  homeSets: number;
  awaySets: number;
  updatedAt: string;
  currentSet?: { number: number; homePoints: number; awayPoints: number };
  setPoints?: SetPoints[];
}

export function isLiveScore(value: unknown): value is LiveScore {
  if (!value || typeof value !== 'object') return false;
  const score = value as Partial<LiveScore>;
  const validNumber = (number: unknown, min: number, max: number) =>
    typeof number === 'number' && Number.isInteger(number) && number >= min && number <= max;
  if (score.status !== 'live' || !validNumber(score.homeSets, 0, 3) ||
      !validNumber(score.awaySets, 0, 3) ||
      (score.homeSets === 3 && score.awaySets === 3) ||
      typeof score.updatedAt !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/.test(score.updatedAt) ||
      !Number.isFinite(Date.parse(score.updatedAt))) return false;
  if (score.setPoints !== undefined &&
      (typeof score.homeSets !== 'number' || typeof score.awaySets !== 'number' ||
        !areCompletedSetPoints(score.setPoints, score.homeSets, score.awaySets))) return false;
  if (score.currentSet === undefined) return true;
  const set = score.currentSet;
  return set !== null && typeof set === 'object' &&
    validNumber(set.number, 1, 5) && validNumber(set.homePoints, 0, 999) &&
    validNumber(set.awayPoints, 0, 999);
}

export function getCurrentLiveScore(match: LiveScoreMatch, now: number): LiveScore | undefined {
  if (match.result || match.restingTeam || !isLiveScore(match.liveScore) || !Number.isFinite(now)) return undefined;
  const age = now - Date.parse(match.liveScore.updatedAt);
  return age >= -CLOCK_SKEW_MS && age <= 15 * 60 * 1000 ? match.liveScore : undefined;
}

export function getLiveMatches<T extends LiveScoreMatch & { id: string }>(
  matches: T[], liveScores: Map<string, LiveScore>, now: number,
): { match: T; score: LiveScore }[] {
  return matches.flatMap(match => {
    const score = getCurrentLiveScore({ ...match, liveScore: liveScores.get(match.id) ?? match.liveScore }, now);
    return score ? [{ match, score }] : [];
  });
}

const sources = new Map<string, string>([
  ['superlega', 'https://www.legavolley.it/livescore/'],
  ['a2m', 'https://www.legavolley.it/livescore/'],
  ['a3m', 'https://www.legavolley.it/livescore/'],
  ['a1f', 'https://www.legavolleyfemminile.it/livescore/'],
  ['a2f', 'https://www.legavolleyfemminile.it/livescore/'],
  ['a3f', 'https://www.federvolley.it/livescore-a3-femminile'],
  ['bm', 'https://www.federvolley.it/livescore-serieb'],
  ['b1f', 'https://www.federvolley.it/livescore-serieb'],
  ['b2f', 'https://www.federvolley.it/livescore-serieb'],
]);

export function getOfficialLiveScoreUrl(match: LiveScoreMatch, now: string): string | undefined {
  if (match.result || match.restingTeam || match.tournament ||
      !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(now) ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(match.time) ||
      match.date !== now.slice(0, 10) || match.time > now.slice(11)) return undefined;
  return sources.get(match.competition);
}
