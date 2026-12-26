import { createForecastModel, getRomeDateTime, type Forecast, type ForecastMatch, type ForecastStandings } from './forecast.ts';

export interface ForecastSnapshot {
  createdAt: string;
  scheduledAt: string;
  homeTeamId: string;
  awayTeamId: string;
  prediction: Forecast;
  origin?: 'recorded' | 'reconstructed';
  asOfDate?: string;
}

interface SnapshotMatch extends ForecastMatch {
  forecastSnapshot?: ForecastSnapshot;
}

const scores = ['3-0', '3-1', '3-2', '0-3', '1-3', '2-3'];
const localDateTime = /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/;
const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export function isForecastSnapshot(value: unknown): value is ForecastSnapshot {
  if (!value || typeof value !== 'object') return false;
  const snapshot = value as Partial<ForecastSnapshot>;
  if (typeof snapshot.createdAt !== 'string' || !Number.isFinite(Date.parse(snapshot.createdAt)) ||
      typeof snapshot.scheduledAt !== 'string' ||
      (snapshot.origin !== 'reconstructed' && !localDateTime.test(snapshot.scheduledAt)) ||
      (snapshot.origin === 'reconstructed' && !localDateTime.test(snapshot.scheduledAt) && !datePattern.test(snapshot.scheduledAt)) ||
      (snapshot.origin !== undefined && snapshot.origin !== 'recorded' && snapshot.origin !== 'reconstructed') ||
      (snapshot.origin === 'reconstructed' && (typeof snapshot.asOfDate !== 'string' || !datePattern.test(snapshot.asOfDate))) ||
      typeof snapshot.homeTeamId !== 'string' || typeof snapshot.awayTeamId !== 'string' ||
      !snapshot.prediction || typeof snapshot.prediction !== 'object') return false;
  const prediction = snapshot.prediction;
  if (!scores.includes(prediction.score) || !Array.isArray(prediction.probabilities) ||
      prediction.probabilities.length !== scores.length ||
      !prediction.probabilities.every(item => item && scores.includes(item.score) &&
        Number.isFinite(item.probability) && item.probability >= 0 && item.probability <= 1) ||
      new Set(prediction.probabilities.map(item => item.score)).size !== scores.length ||
      Math.abs(prediction.probabilities.reduce((sum, item) => sum + item.probability, 0) - 1) > 1e-8) return false;
  if (![prediction.homeGames, prediction.awayGames, prediction.homeVenueGames, prediction.awayVenueGames,
    prediction.homeVenueWins, prediction.awayVenueWins, prediction.examples]
    .every(count => Number.isInteger(count) && count >= 0)) return false;
  const meeting = prediction.previousMeeting;
  return meeting === undefined || (meeting !== null && typeof meeting === 'object' &&
    typeof meeting.homeTeamId === 'string' &&
    typeof meeting.date === 'string' && Number.isInteger(meeting.homeSets) && Number.isInteger(meeting.awaySets));
}

export function getForecastSnapshot(match: SnapshotMatch): ForecastSnapshot | undefined {
  const snapshot = match.forecastSnapshot;
  const kickoff = `${match.date}T${match.time}`;
  if (!isForecastSnapshot(snapshot) ||
      snapshot.homeTeamId !== match.homeTeamId || snapshot.awayTeamId !== match.awayTeamId) return undefined;
  if (snapshot.origin === 'reconstructed') {
    return match.result && snapshot.asOfDate === match.date &&
      snapshot.scheduledAt.slice(0, 10) === match.date &&
      getRomeDateTime(new Date(snapshot.createdAt)).slice(0, 10) >= match.date ? snapshot : undefined;
  }
  if (!localDateTime.test(kickoff)) return undefined;
  const recordedAt = getRomeDateTime(new Date(snapshot.createdAt));
  return recordedAt < snapshot.scheduledAt && recordedAt < kickoff ? snapshot : undefined;
}

export function saveForecastSnapshots<T extends SnapshotMatch>(
  matches: T[], previousMatches: T[], now: Date, standings: ForecastStandings[] = [],
): (Omit<T, 'forecastSnapshot'> & { forecastSnapshot?: ForecastSnapshot })[] {
  const currentTime = getRomeDateTime(now);
  const model = createForecastModel(matches, currentTime.slice(0, 10), { completedThrough: currentTime, standings });
  const historicalModels = new Map<string, ReturnType<typeof createForecastModel>>();
  const previousById = new Map(previousMatches.map(match => [match.id, match]));
  const fixtureKey = (match: T) => JSON.stringify([
    match.competition, match.group, match.tournament, match.date, match.homeTeamId, match.awayTeamId,
  ]);
  const previousByFixture = new Map<string, T[]>();
  for (const match of previousMatches) {
    const key = fixtureKey(match);
    previousByFixture.set(key, [...(previousByFixture.get(key) ?? []), match]);
  }
  return matches.map(match => {
    const { forecastSnapshot: _discarded, ...withoutSnapshot } = match;
    const sameId = previousById.get(match.id);
    const identityMatches = sameId && sameId.competition === match.competition &&
      sameId.group === match.group && sameId.tournament === match.tournament &&
      sameId.homeTeamId === match.homeTeamId &&
      sameId.awayTeamId === match.awayTeamId;
    const candidates = previousByFixture.get(fixtureKey(match)) ?? [];
    const old = identityMatches ? sameId : candidates.length === 1 ? candidates[0] : undefined;
    const saved = getForecastSnapshot({ ...match, forecastSnapshot: old?.forecastSnapshot });
    if (old?.forecastSnapshot && !saved) {
      console.warn(`Pronostico precedente non valido per la gara ${match.id}; non verrà conservato.`);
    }
    if (!match.homeTeamId || !match.awayTeamId) return withoutSnapshot;
    const kickoff = `${match.date}T${match.time}`;
    const started = Boolean(match.result || (localDateTime.test(kickoff) && kickoff <= currentTime));
    if (started && saved && saved.origin !== 'reconstructed') {
      return { ...withoutSnapshot, forecastSnapshot: saved };
    }
    let prediction: Forecast | undefined;
    let origin: ForecastSnapshot['origin'] = 'recorded';
    if (started && match.result && match.date <= currentTime.slice(0, 10) &&
        (!localDateTime.test(kickoff) || kickoff <= currentTime)) {
      let historical = historicalModels.get(match.date);
      if (!historical) {
        historical = createForecastModel(matches, match.date);
        historicalModels.set(match.date, historical);
      }
      prediction = historical.reconstruct(match);
      origin = 'reconstructed';
    } else if (!started) {
      prediction = model.predict(match, currentTime);
    }
    if (!prediction) return saved ? { ...withoutSnapshot, forecastSnapshot: saved } : withoutSnapshot;
    if (origin === 'reconstructed' && saved?.origin === origin &&
        JSON.stringify(saved.prediction) === JSON.stringify(prediction)) {
      return { ...withoutSnapshot, forecastSnapshot: saved };
    }
    return {
      ...withoutSnapshot,
      forecastSnapshot: {
        createdAt: now.toISOString(), scheduledAt: localDateTime.test(kickoff) ? kickoff : match.date,
        homeTeamId: match.homeTeamId, awayTeamId: match.awayTeamId, prediction, origin,
        ...(origin === 'reconstructed' && { asOfDate: match.date }),
      },
    };
  });
}
