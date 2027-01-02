export interface ForecastMatch {
  id: string;
  date: string;
  time: string;
  competition: string;
  group?: string;
  homeTeamId?: string;
  awayTeamId?: string;
  tournament?: string;
  restingTeam?: string;
  result?: { homeSets: number; awaySets: number };
}

interface TeamStats {
  played: number;
  points: number;
  wins: number;
  setsFor: number;
  setsAgainst: number;
  rating: number;
  recent: number[];
  home: number[];
  away: number[];
  wonConceded: number[];
  lostWon: number[];
  homeWonConceded: number[];
  homeLostWon: number[];
  awayWonConceded: number[];
  awayLostWon: number[];
  lastDate?: string;
}

interface Meeting {
  homeTeamId: string;
  homeSets: number;
  awaySets: number;
  date: string;
}

interface GroupStats {
  teams: Map<string, TeamStats>;
  meetings: Map<string, Meeting[]>;
}

interface Example {
  signal: number;
  homeWinSets: number;
  awayWinSets: number;
  score: string;
}

interface Matchup {
  signal: number;
  homeWinSets: number;
  awayWinSets: number;
}

interface WinnerModel {
  intercept: number;
  slope: number;
}

export interface ForecastStandings {
  competition: string;
  group: string;
  teams: { id: string; position: number }[];
}

interface ForecastOptions {
  completedThrough?: string;
  standings?: ForecastStandings[];
}

export interface Forecast {
  score: string;
  probabilities: { score: string; probability: number }[];
  homeGames: number;
  awayGames: number;
  homeVenueGames: number;
  awayVenueGames: number;
  homeVenueWins: number;
  awayVenueWins: number;
  examples: number;
  previousMeeting?: Meeting;
}

const scores = ['3-0', '3-1', '3-2', '0-3', '1-3', '2-3'];
const minTeamGames = 3;
const minExamples = 20;

export function roundForecastProbabilities(probabilities: Forecast['probabilities']): { score: string; percentage: number }[] {
  const rounded = probabilities.map(({ score, probability }) => ({
    score, percentage: Math.floor(probability * 100), remainder: probability * 100 % 1,
  }));
  const remainder = 100 - rounded.reduce((sum, item) => sum + item.percentage, 0);
  const ranked = [...rounded].sort((a, b) => b.remainder - a.remainder);
  for (let i = 0; i < remainder; i++) ranked[i].percentage++;
  return rounded.map(({ score, percentage }) => ({ score, percentage }));
}

export function getRepresentativeScore(probabilities: Forecast['probabilities']): string {
  const candidates = scores.map(score => {
    const outcome = probabilities.find(item => item.score === score);
    if (!outcome) throw new Error(`Probabilità mancante per il risultato ${score}`);
    const expectedError = probabilities.reduce((sum, item) => sum + item.probability *
      (Math.abs(Number(score[0]) - Number(item.score[0])) + Math.abs(Number(score[2]) - Number(item.score[2]))), 0);
    return { score, probability: outcome.probability, expectedError };
  });
  return candidates.reduce((best, candidate) =>
    candidate.expectedError < best.expectedError - 1e-12 ||
      (Math.abs(candidate.expectedError - best.expectedError) <= 1e-12 && candidate.probability > best.probability)
      ? candidate : best).score;
}

function seasonStart(date: string): string {
  const year = Number(date.slice(0, 4));
  return `${Number(date.slice(5, 7)) >= 8 ? year : year - 1}-08-01`;
}

function isValidResult(match: ForecastMatch): boolean {
  if (!match.result) return false;
  return scores.includes(`${match.result.homeSets}-${match.result.awaySets}`);
}

function isLeagueMatch(match: ForecastMatch): boolean {
  return Boolean(match.group && match.homeTeamId && match.awayTeamId &&
    match.homeTeamId !== match.awayTeamId && !match.restingTeam &&
    (!match.tournament || /^Coppa Italia\b/i.test(match.tournament)));
}

function groupKey(match: ForecastMatch): string {
  return JSON.stringify([match.competition, match.group]);
}

function pairKey(home: string, away: string): string {
  return JSON.stringify([home, away].sort());
}

function emptyTeam(): TeamStats {
  return {
    played: 0, points: 0, wins: 0, setsFor: 0, setsAgainst: 0, rating: 1000,
    recent: [], home: [], away: [], wonConceded: [], lostWon: [],
    homeWonConceded: [], homeLostWon: [], awayWonConceded: [], awayLostWon: [],
  };
}

function pointsFor(own: number, opponent: number): number {
  return own === 3 ? (opponent === 2 ? 2 : 3) : (own === 2 ? 1 : 0);
}

function recentForm(team: TeamStats): number {
  const recent = team.recent.slice(-5);
  const weight = recent.reduce((sum, _, index) => sum + index + 1, 0);
  const prior = team.points / team.played / 3;
  return (recent.reduce((sum, value, index) => sum + value * (index + 1), 0) / 3 + prior * 3) / (weight + 3);
}

function venueForm(team: TeamStats, games: number[]): number {
  const prior = team.points / team.played / 3;
  return (games.reduce((sum, points) => sum + points / 3, 0) + prior * 3) / (games.length + 3);
}

function expectedSets(overall: number[], venue: number[]): number {
  const prior = (overall.reduce((sum, sets) => sum + sets, 0) + 3) / (overall.length + 3);
  return (venue.reduce((sum, sets) => sum + sets, 0) + prior * 3) / (venue.length + 3);
}

function daysBetween(earlier: string, later: string): number {
  return Math.round((Date.parse(`${later}T00:00:00Z`) - Date.parse(`${earlier}T00:00:00Z`)) / 86400000);
}

function ranking(group: GroupStats, id: string): number {
  const teams = [...group.teams.entries()].filter(([, team]) => team.played > 0);
  teams.sort((a, b) => b[1].points - a[1].points || b[1].wins - a[1].wins ||
    (b[1].setsFor - b[1].setsAgainst) - (a[1].setsFor - a[1].setsAgainst) ||
    a[0].localeCompare(b[0]));
  const index = teams.findIndex(([teamId]) => teamId === id);
  return teams.length > 1 ? 1 - index / (teams.length - 1) : 0.5;
}

function getMatchup(group: GroupStats, match: ForecastMatch, asOfDate: string, positions?: Map<string, number>): Matchup | undefined {
  const homeId = match.homeTeamId;
  const awayId = match.awayTeamId;
  if (!homeId || !awayId) return undefined;
  const home = group.teams.get(homeId);
  const away = group.teams.get(awayId);
  if (!home || !away || home.played < minTeamGames || away.played < minTeamGames) return undefined;
  const season = home.points / home.played / 3 - away.points / away.played / 3;
  const form = recentForm(home) - recentForm(away);
  const sets = (home.setsFor + 3) / (home.setsFor + home.setsAgainst + 6) -
    (away.setsFor + 3) / (away.setsFor + away.setsAgainst + 6);
  const venue = venueForm(home, home.home) - venueForm(away, away.away);
  const position = positions?.has(homeId) && positions.has(awayId)
    ? positions.get(homeId)! - positions.get(awayId)!
    : ranking(group, homeId) - ranking(group, awayId);
  const meetings = (group.meetings.get(pairKey(homeId, awayId)) ?? []).slice(-3);
  const headToHead = meetings.reduce((sum, meeting) => {
    const homeWon = meeting.homeSets > meeting.awaySets;
    return sum + (homeWon === (meeting.homeTeamId === homeId) ? 1 : -1);
  }, 0) / (meetings.length + 3);
  const rest = home.lastDate && away.lastDate
    ? Math.max(-1, Math.min(1, (Math.min(14, daysBetween(home.lastDate, asOfDate)) -
      Math.min(14, daysBetween(away.lastDate, asOfDate))) / 7))
    : 0;
  const rating = Math.tanh((home.rating - away.rating) / 400);
  return {
    signal: 0.25 * rating + 0.18 * season + 0.16 * form + 0.12 * sets +
      0.14 * venue + 0.05 * position + 0.06 * headToHead + 0.04 * rest,
    homeWinSets: (expectedSets(home.wonConceded, home.homeWonConceded) +
      expectedSets(away.lostWon, away.awayLostWon)) / 2,
    awayWinSets: (expectedSets(away.wonConceded, away.awayWonConceded) +
      expectedSets(home.lostWon, home.homeLostWon)) / 2,
  };
}

function updateGroup(group: GroupStats, match: ForecastMatch): void {
  const homeId = match.homeTeamId!;
  const awayId = match.awayTeamId!;
  const result = match.result!;
  const home = group.teams.get(homeId) ?? emptyTeam();
  const away = group.teams.get(awayId) ?? emptyTeam();
  const expected = 1 / (1 + 10 ** ((away.rating - home.rating - 60) / 400));
  const margin = Math.min(result.homeSets, result.awaySets) === 2 ? 0.8
    : Math.min(result.homeSets, result.awaySets) === 0 ? 1.1 : 1;
  const adjustment = 20 * margin * ((result.homeSets > result.awaySets ? 1 : 0) - expected);
  home.rating += adjustment;
  away.rating -= adjustment;
  const homePoints = pointsFor(result.homeSets, result.awaySets);
  const awayPoints = pointsFor(result.awaySets, result.homeSets);
  for (const [team, own, opponent, points, venue] of [
    [home, result.homeSets, result.awaySets, homePoints, home.home],
    [away, result.awaySets, result.homeSets, awayPoints, away.away],
  ] as const) {
    team.played++;
    team.points += points;
    team.wins += own > opponent ? 1 : 0;
    team.setsFor += own;
    team.setsAgainst += opponent;
    team.recent.push(points);
    venue.push(points);
    team.lastDate = match.date;
  }
  if (result.homeSets === 3) {
    home.wonConceded.push(result.awaySets);
    home.homeWonConceded.push(result.awaySets);
    away.lostWon.push(result.awaySets);
    away.awayLostWon.push(result.awaySets);
  } else {
    away.wonConceded.push(result.homeSets);
    away.awayWonConceded.push(result.homeSets);
    home.lostWon.push(result.homeSets);
    home.homeLostWon.push(result.homeSets);
  }
  group.teams.set(homeId, home);
  group.teams.set(awayId, away);
  const key = pairKey(homeId, awayId);
  const meetings = group.meetings.get(key) ?? [];
  meetings.push({ homeTeamId: homeId, homeSets: result.homeSets, awaySets: result.awaySets, date: match.date });
  group.meetings.set(key, meetings);
}

function fitWinnerModel(examples: Example[], prior: WinnerModel, interceptPenalty: number, slopePenalty: number): WinnerModel {
  let { intercept, slope } = prior;
  for (let iteration = 0; iteration < 15; iteration++) {
    let interceptGradient = -interceptPenalty * (intercept - prior.intercept);
    let slopeGradient = -slopePenalty * (slope - prior.slope);
    let interceptCurvature = interceptPenalty;
    let crossCurvature = 0;
    let slopeCurvature = slopePenalty;
    for (const example of examples) {
      const probability = 1 / (1 + Math.exp(-intercept - slope * example.signal));
      const error = Number(example.score.startsWith('3-')) - probability;
      const weight = probability * (1 - probability);
      interceptGradient += error;
      slopeGradient += error * example.signal;
      interceptCurvature += weight;
      crossCurvature += weight * example.signal;
      slopeCurvature += weight * example.signal * example.signal;
    }
    const determinant = interceptCurvature * slopeCurvature - crossCurvature ** 2;
    const interceptStep = (interceptGradient * slopeCurvature - slopeGradient * crossCurvature) / determinant;
    const slopeStep = (slopeGradient * interceptCurvature - interceptGradient * crossCurvature) / determinant;
    intercept += interceptStep;
    slope = Math.max(0, Math.min(20, slope + slopeStep));
    if (Math.abs(interceptStep) + Math.abs(slopeStep) < 1e-6) break;
  }
  return { intercept, slope };
}

function chooseScore(examples: Example[], matchup: Matchup, winnerModel: WinnerModel): Pick<Forecast, 'score' | 'probabilities'> | undefined {
  if (examples.length < minExamples) return undefined;
  const closest = examples.map(example => ({
    example,
    distance: Math.abs(example.signal - matchup.signal) +
      0.08 * (Math.abs(example.homeWinSets - matchup.homeWinSets) + Math.abs(example.awayWinSets - matchup.awayWinSets)),
  }))
    .sort((a, b) => a.distance - b.distance).slice(0, 40);
  const counts = new Map(scores.map(score => [score, 1]));
  for (const example of examples) counts.set(example.score, counts.get(example.score)! + 1);
  const totals = new Map(scores.map(score => [score, 20 * counts.get(score)! / (examples.length + scores.length)]));
  for (const { example, distance } of closest) {
    totals.set(example.score, totals.get(example.score)! + 1 / (1 + distance * 10));
  }
  const homeTotal = scores.slice(0, 3).reduce((sum, score) => sum + totals.get(score)!, 0);
  const awayTotal = scores.slice(3).reduce((sum, score) => sum + totals.get(score)!, 0);
  const homeWin = 1 / (1 + Math.exp(-winnerModel.intercept - winnerModel.slope * matchup.signal));
  const probabilities = scores.map((score, index) => ({
    score,
    probability: index < 3 ? homeWin * totals.get(score)! / homeTotal : (1 - homeWin) * totals.get(score)! / awayTotal,
  }));
  const ranked = [...probabilities].sort((a, b) => b.probability - a.probability);
  return {
    score: ranked[0].score,
    probabilities,
  };
}

// Uno solo per tutti: crearlo è lento, e all'apertura serve per centinaia di gare.
const romeFormat = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Europe/Rome', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

export function getRomeDateTime(now: Date): string {
  const parts = romeFormat.formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value;
  return `${get('year')}-${get('month')}-${get('day')}T${get('hour')}:${get('minute')}`;
}

export function createForecastModel(matches: ForecastMatch[], asOfDate: string, options: ForecastOptions = {}) {
  const groups = new Map<string, GroupStats>();
  const examplesByCompetition = new Map<string, Example[]>();
  const officialPositions = new Map<string, Map<string, number>>();
  for (const table of options.standings ?? []) {
    const positions = table.teams.map(team => team.position);
    if (positions.length < 2 || new Set(positions).size !== positions.length ||
        !positions.every(position => Number.isInteger(position) && position >= 1 && position <= positions.length)) continue;
    officialPositions.set(JSON.stringify([table.competition, table.group]), new Map(table.teams.map(team =>
      [team.id, 1 - (team.position - 1) / (positions.length - 1)])));
  }

  const start = seasonStart(asOfDate);
  const regularHistory = matches.filter(match => isLeagueMatch(match) && !match.tournament &&
    isValidResult(match) &&
    match.date >= start && (match.date < asOfDate ||
      (match.date === asOfDate && options.completedThrough?.slice(0, 10) === asOfDate &&
        /^([01]\d|2[0-3]):[0-5]\d$/.test(match.time) &&
        `${match.date}T${match.time}` <= options.completedThrough)))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const regularGroupsByCompetition = new Map<string, Set<string>>();
  for (const match of regularHistory) {
    const groupsForCompetition = regularGroupsByCompetition.get(match.competition) ?? new Set<string>();
    groupsForCompetition.add(match.group!);
    regularGroupsByCompetition.set(match.competition, groupsForCompetition);
  }
  const forecastGroupKey = (match: ForecastMatch): string => {
    if (!/^Coppa Italia\b/i.test(match.tournament ?? '')) return groupKey(match);
    const table = (options.standings ?? []).find(entry =>
      entry.competition === match.competition &&
      entry.teams.some(team => team.id === match.homeTeamId || team.id === match.awayTeamId));
    if (table) return JSON.stringify([match.competition, table.group]);
    const inferred = regularGroupsByCompetition.get(match.competition);
    const group = inferred && inferred.size === 1 ? [...inferred][0] : 'U';
    return JSON.stringify([match.competition, group]);
  };
  const history = regularHistory;
  for (let i = 0; i < history.length;) {
    let end = i + 1;
    while (end < history.length && history[end].date === history[i].date) end++;
    for (const match of history.slice(i, end)) {
      const group = groups.get(forecastGroupKey(match));
      const matchup = group && getMatchup(group, match, match.date);
      if (matchup === undefined) continue;
      const examples = examplesByCompetition.get(match.competition) ?? [];
      examples.push({ ...matchup, score: `${match.result!.homeSets}-${match.result!.awaySets}` });
      examplesByCompetition.set(match.competition, examples);
    }
    for (const match of history.slice(i, end)) {
      const key = forecastGroupKey(match);
      const group = groups.get(key) ?? { teams: new Map(), meetings: new Map() };
      updateGroup(group, match);
      groups.set(key, group);
    }
    i = end;
  }

  const globalWinnerModel = fitWinnerModel([...examplesByCompetition.values()].flat(),
    { intercept: 0, slope: 0 }, 2, 0.2);
  const winnerModels = new Map([...examplesByCompetition].map(([competition, examples]) =>
    [competition, fitWinnerModel(examples, globalWinnerModel, 8, 3)]));

  function forecastFor(match: ForecastMatch, useOfficialStandings: boolean): Forecast | undefined {
    const key = forecastGroupKey(match);
    const group = groups.get(key);
    if (!group || !match.homeTeamId || !match.awayTeamId) return undefined;
    const positions = useOfficialStandings ? officialPositions.get(key) : undefined;
    const matchup = getMatchup(group, match, asOfDate, positions);
    const examples = examplesByCompetition.get(match.competition) ?? [];
    const winnerModel = winnerModels.get(match.competition);
    if (matchup === undefined || !winnerModel) return undefined;
    const prediction = chooseScore(examples, matchup, winnerModel);
    if (!prediction) return undefined;
    const home = group.teams.get(match.homeTeamId)!;
    const away = group.teams.get(match.awayTeamId)!;
    const meetings = group.meetings.get(pairKey(match.homeTeamId, match.awayTeamId)) ?? [];
    return {
      ...prediction, homeGames: home.played, awayGames: away.played,
      homeVenueGames: home.home.length, awayVenueGames: away.away.length,
      homeVenueWins: home.home.filter(points => points >= 2).length,
      awayVenueWins: away.away.filter(points => points >= 2).length,
      examples: examples.length, previousMeeting: meetings[meetings.length - 1],
    };
  }
  return {
    predict(match: ForecastMatch, now: string): Forecast | undefined {
      if (now.slice(0, 10) !== asOfDate || !isLeagueMatch(match) || match.result || seasonStart(match.date) !== start ||
        !/^\d{4}-\d{2}-\d{2}$/.test(match.date) || !/^([01]\d|2[0-3]):[0-5]\d$/.test(match.time) ||
        `${match.date}T${match.time}` <= now) return undefined;
      return forecastFor(match, true);
    },
    reconstruct(match: ForecastMatch): Forecast | undefined {
      if (options.completedThrough || !isLeagueMatch(match) || !isValidResult(match) ||
          match.date !== asOfDate || seasonStart(match.date) !== start) return undefined;
      return forecastFor(match, false);
    },
  };
}
