import { getRosterUrl } from './rosters.ts';
import { isLiveScore, type LiveScore } from './live-score.ts';
import { areCompletedSetPoints } from './set-points.ts';

export interface LiveFixture {
  id: string;
  date: string;
  competition: string;
  home: string;
  away: string;
  homeTeamId?: string;
  awayTeamId?: string;
  tournament?: string;
  restingTeam?: string;
  result?: { homeSets: number; awaySets: number };
}

interface LiveEventIdentity {
  source: 'men' | 'women' | 'fipav';
  date: string;
  competition?: string;
  id?: string;
  homeId?: string;
  awayId?: string;
  homeName?: string;
  awayName?: string;
}

interface LiveEvent extends LiveEventIdentity {
  score: LiveScore;
}

function dayFromSource(value: string): string | undefined {
  const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})(?:\s|T|$)/);
  const italian = value.match(/^(\d{2})\/(\d{2})\/(\d{4})(?:\s|$)/);
  const parts = iso ? [iso[1], iso[2], iso[3]] : italian ? [italian[3], italian[2], italian[1]] : undefined;
  if (!parts) return undefined;
  const day = parts.join('-');
  return new Date(`${day}T00:00:00Z`).toISOString().slice(0, 10) === day ? day : undefined;
}

function score(homeSets: unknown, awaySets: unknown, checkedAt: string, currentSet?: unknown, setPoints?: unknown): LiveScore {
  const value = { status: 'live', homeSets, awaySets, updatedAt: checkedAt,
    ...(currentSet !== undefined && { currentSet }), ...(setPoints !== undefined && { setPoints }) };
  if (!isLiveScore(value)) throw new Error('Punteggio live non valido');
  return value;
}

const menCompetitions = ['superlega', 'a2m', 'a3m'];

export function readMenEvents(data: unknown, day: string, checkedAt: string): LiveEvent[] {
  if (!Array.isArray(data)) throw new Error('Risposta Lega maschile non valida');
  return data.map(match => {
    if (!match || typeof match !== 'object' || match.status !== 'live' ||
        ![...menCompetitions, 'cup'].includes(match.competition) ||
        typeof match.homeTeamId !== 'string' || typeof match.awayTeamId !== 'string') {
      throw new Error('Gara Lega maschile non valida');
    }
    return {
      source: 'men', date: day, competition: match.competition, homeId: match.homeTeamId, awayId: match.awayTeamId,
      score: score(match.homeSets, match.awaySets, checkedAt, match.currentSet, match.setPoints),
    };
  });
}

export function readFipavEvents(data: unknown, checkedAt: string): LiveEvent[] {
  if (!data || typeof data !== 'object' || !('matches' in data) || !Array.isArray(data.matches) ||
      !('rejected' in data) || !Array.isArray(data.rejected)) {
    throw new Error('Risposta FIPAV non valida');
  }
  if (data.rejected.length) throw new Error(`FIPAV: ${data.rejected.length} gare non riconosciute`);
  return data.matches.filter(match => match?.status === 'live').map(match => {
    if (typeof match.date !== 'string' || typeof match.season !== 'string' ||
        typeof match.id !== 'string' || typeof match.homeTeamId !== 'string' ||
        typeof match.awayTeamId !== 'string' || !['bm', 'b1f', 'b2f', 'a3f'].includes(match.competition)) {
      throw new Error('Gara FIPAV non valida');
    }
    const date = dayFromSource(match.date);
    if (!date) throw new Error('Data gara FIPAV non valida');
    const season = Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 8 ? 1 : 0);
    if (match.season !== String(season)) throw new Error('Stagione gara FIPAV non riconosciuta');
    return {
      source: 'fipav', date, competition: match.competition, id: match.id,
      homeId: match.homeTeamId, awayId: match.awayTeamId,
      score: score(match.homeSets, match.awaySets, checkedAt, match.currentSet, match.setPoints),
    };
  });
}

export function readWomenRows(rows: string[][], day: string, checkedAt: string): LiveEvent[] {
  const events: LiveEvent[] = [];
  for (const cells of rows) {
    if (cells.length < 8) continue;
    const sets = cells[2].trim().match(/^([0-3])\s*-\s*([0-3])$/);
    if (!sets || !cells[0].trim() || !cells[1].trim()) continue;
    const home = Number(sets[1]);
    const away = Number(sets[2]);
    if (Math.max(home, away) === 3) continue;
    const setIndex = home + away;
    const partial = cells[3 + setIndex]?.trim().match(/^(\d{1,3})\s*-\s*(\d{1,3})$/);
    if (setIndex === 0 && !partial) continue;
    const currentSet = partial ? {
      number: setIndex + 1, homePoints: Number(partial[1]), awayPoints: Number(partial[2]),
    } : undefined;
    const completed = cells.slice(3, 3 + setIndex).map(cell => {
      const points = cell.trim().match(/^(\d{1,3})\s*-\s*(\d{1,3})$/);
      return points ? { home: Number(points[1]), away: Number(points[2]) } : undefined;
    });
    const setPoints = setIndex > 0 && areCompletedSetPoints(completed, home, away) ? completed : undefined;
    if (completed.some(Boolean) && !setPoints) console.warn('Parziali live femminili non coerenti');
    events.push({
      source: 'women', date: day, homeName: cells[0], awayName: cells[1],
      score: score(home, away, checkedAt, currentSet, setPoints),
    });
  }
  return events;
}

export function readWomenEvents(data: unknown, day: string, checkedAt: string): LiveEvent[] {
  if (!Array.isArray(data) || !data.every(row => Array.isArray(row) && row.every(cell => typeof cell === 'string'))) {
    throw new Error('Risposta Lega femminile non valida');
  }
  return readWomenRows(data, day, checkedAt);
}

const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().replace(/\s+/g, ' ');

function leagueClubId(match: LiveFixture, teamId?: string): string | undefined {
  const url = getRosterUrl(match.competition, teamId, match.date);
  return url?.match(/^https:\/\/www\.legavolley\.it\/club\/[^/]+\/(\d+)\/$/)?.[1];
}

export function associateLiveEvents<T extends LiveEventIdentity>(
  fixtures: LiveFixture[], events: T[], { includeFinished = false } = {},
): Map<string, T> {
  const candidates = events.map(event => fixtures.filter(match => {
    if (match.date !== event.date || (!includeFinished && match.result) || match.restingTeam) return false;
    if (event.source === 'men') {
      // Data e coppia ordinata di club identificano la gara anche in Coppa Italia.
      return (event.competition === 'cup'
        ? Boolean(match.tournament) && menCompetitions.includes(match.competition)
        : match.competition === event.competition) &&
        event.homeId !== undefined && event.awayId !== undefined &&
        leagueClubId(match, match.homeTeamId) === event.homeId &&
        leagueClubId(match, match.awayTeamId) === event.awayId;
    }
    if (match.tournament) return false;
    if (event.source === 'women') {
      return ['a1f', 'a2f'].includes(match.competition) &&
        normalize(match.home) === normalize(event.homeName ?? '') &&
        normalize(match.away) === normalize(event.awayName ?? '');
    }
    if (match.competition !== event.competition) return false;
    return match.id.endsWith(`-${event.id}`) &&
      match.homeTeamId === event.homeId && match.awayTeamId === event.awayId;
  }));
  const fixtureCounts = new Map<string, number>();
  for (const list of candidates) for (const fixture of list) {
    fixtureCounts.set(fixture.id, (fixtureCounts.get(fixture.id) ?? 0) + 1);
  }
  const result = new Map<string, T>();
  candidates.forEach((list, index) => {
    if (list.length === 1 && fixtureCounts.get(list[0].id) === 1) result.set(list[0].id, events[index]);
  });
  return result;
}

export function associateLiveScores(fixtures: LiveFixture[], events: LiveEvent[]): Map<string, LiveScore> {
  return new Map([...associateLiveEvents(fixtures, events)].map(([id, event]) => [id, event.score]));
}
