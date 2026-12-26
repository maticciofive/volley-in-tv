import { readFile } from 'node:fs/promises';
import { createForecastModel, getRepresentativeScore, getRomeDateTime } from '../src/forecast.ts';

const data = JSON.parse(await readFile(new URL('../public/matches.json', import.meta.url), 'utf8'));
const until = getRomeDateTime(new Date(data.generatedAt)).slice(0, 10);
const fromDate = new Date(`${until}T00:00:00Z`);
fromDate.setUTCDate(fromDate.getUTCDate() - 42);
const from = fromDate.toISOString().slice(0, 10);
const scores = ['3-0', '3-1', '3-2', '0-3', '1-3', '2-3'];
const games = data.matches.filter(match => !match.tournament && !match.restingTeam && match.result &&
  match.homeTeamId && match.awayTeamId && scores.includes(`${match.result.homeSets}-${match.result.awaySets}`) &&
  match.date < until);
const dates = [...new Set(games.map(game => game.date))].filter(date => date >= from).sort();
let evaluated = 0, correct = 0, winner = 0, baseline = 0, baselineWinner = 0;
let logLoss = 0, brier = 0, baselineLogLoss = 0, baselineBrier = 0;
let winnerLogLoss = 0, winnerBrier = 0, baselineWinnerLogLoss = 0, baselineWinnerBrier = 0;
const categories = {};
const predictedScores = Object.fromEntries(scores.map(score => [score, 0]));
const actualScores = Object.fromEntries(scores.map(score => [score, 0]));
const calibration = Array.from({ length: 5 }, (_, index) => ({
  interval: `${index * 20}-${(index + 1) * 20}%`, evaluated: 0, expectedHomeWins: 0, homeWins: 0,
}));
const holdoutDate = new Date(`${until}T00:00:00Z`);
holdoutDate.setUTCDate(holdoutDate.getUTCDate() - 20);
const holdoutFrom = holdoutDate.toISOString().slice(0, 10);
const holdout = { evaluated: 0, correct: 0, winner: 0, logLoss: 0, brier: 0, baselineLogLoss: 0, baselineBrier: 0,
  winnerLogLoss: 0, winnerBrier: 0, baselineWinnerLogLoss: 0, baselineWinnerBrier: 0 };
const representative = { correct: 0, winner: 0, setError: 0, modalSetError: 0,
  predictedScores: Object.fromEntries(scores.map(score => [score, 0])) };
const holdoutRepresentative = { correct: 0, winner: 0, setError: 0, modalSetError: 0,
  predictedScores: Object.fromEntries(scores.map(score => [score, 0])) };
const setError = (predicted, actual) => Math.abs(Number(predicted[0]) - Number(actual[0])) +
  Math.abs(Number(predicted[2]) - Number(actual[2]));

for (const date of dates) {
  const model = createForecastModel(data.matches, date);
  const seasonYear = Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < 8 ? 1 : 0);
  const prior = games.filter(game => game.date >= `${seasonYear}-08-01` && game.date < date);
  for (const game of games.filter(game => game.date === date)) {
    const prediction = model.predict({ ...game, result: undefined }, `${date}T00:00`);
    if (!prediction) continue;
    const counts = Object.fromEntries(scores.map(score => [score, 0]));
    for (const past of prior) {
      if (past.competition === game.competition) counts[`${past.result.homeSets}-${past.result.awaySets}`]++;
    }
    const reference = scores.reduce((a, b) => counts[a] >= counts[b] ? a : b);
    const actual = `${game.result.homeSets}-${game.result.awaySets}`;
    const summaryScore = getRepresentativeScore(prediction.probabilities);
    const total = Object.values(counts).reduce((sum, count) => sum + count, 0) + scores.length;
    const probabilities = Object.fromEntries(prediction.probabilities.map(item => [item.score, item.probability]));
    const referenceProbabilities = Object.fromEntries(scores.map(score => [score, (counts[score] + 1) / total]));
    const matchLogLoss = -Math.log(probabilities[actual]);
    const matchBrier = scores.reduce((sum, score) => sum + (probabilities[score] - Number(score === actual)) ** 2, 0);
    const matchBaselineLogLoss = -Math.log(referenceProbabilities[actual]);
    const matchBaselineBrier = scores.reduce((sum, score) => sum + (referenceProbabilities[score] - Number(score === actual)) ** 2, 0);
    const homeWon = score => score.startsWith('3-');
    const homeProbability = scores.filter(homeWon).reduce((sum, score) => sum + probabilities[score], 0);
    const baselineHomeProbability = scores.filter(homeWon).reduce((sum, score) => sum + referenceProbabilities[score], 0);
    const actualHomeWin = Number(homeWon(actual));
    const predictedHomeWin = homeProbability >= 0.5;
    const baselineHomeWin = baselineHomeProbability >= 0.5;
    const matchWinnerLogLoss = -Math.log(actualHomeWin ? homeProbability : 1 - homeProbability);
    const matchWinnerBrier = (homeProbability - actualHomeWin) ** 2;
    const matchBaselineWinnerLogLoss = -Math.log(actualHomeWin ? baselineHomeProbability : 1 - baselineHomeProbability);
    const matchBaselineWinnerBrier = (baselineHomeProbability - actualHomeWin) ** 2;
    evaluated++;
    correct += prediction.score === actual;
    winner += predictedHomeWin === homeWon(actual);
    baseline += reference === actual;
    baselineWinner += baselineHomeWin === homeWon(actual);
    logLoss += matchLogLoss;
    brier += matchBrier;
    baselineLogLoss += matchBaselineLogLoss;
    baselineBrier += matchBaselineBrier;
    winnerLogLoss += matchWinnerLogLoss;
    winnerBrier += matchWinnerBrier;
    baselineWinnerLogLoss += matchBaselineWinnerLogLoss;
    baselineWinnerBrier += matchBaselineWinnerBrier;
    predictedScores[prediction.score]++;
    actualScores[actual]++;
    representative.correct += summaryScore === actual;
    representative.winner += homeWon(summaryScore) === homeWon(actual);
    representative.setError += setError(summaryScore, actual);
    representative.modalSetError += setError(prediction.score, actual);
    representative.predictedScores[summaryScore]++;
    if (date >= holdoutFrom) {
      holdout.evaluated++;
      holdout.correct += prediction.score === actual;
      holdout.winner += predictedHomeWin === homeWon(actual);
      holdout.logLoss += matchLogLoss;
      holdout.brier += matchBrier;
      holdout.baselineLogLoss += matchBaselineLogLoss;
      holdout.baselineBrier += matchBaselineBrier;
      holdout.winnerLogLoss += matchWinnerLogLoss;
      holdout.winnerBrier += matchWinnerBrier;
      holdout.baselineWinnerLogLoss += matchBaselineWinnerLogLoss;
      holdout.baselineWinnerBrier += matchBaselineWinnerBrier;
      holdoutRepresentative.correct += summaryScore === actual;
      holdoutRepresentative.winner += homeWon(summaryScore) === homeWon(actual);
      holdoutRepresentative.setError += setError(summaryScore, actual);
      holdoutRepresentative.modalSetError += setError(prediction.score, actual);
      holdoutRepresentative.predictedScores[summaryScore]++;
      const bucket = calibration[Math.min(4, Math.floor(homeProbability * 5))];
      bucket.evaluated++;
      bucket.expectedHomeWins += homeProbability;
      bucket.homeWins += actualHomeWin;
    }
    const row = categories[game.competition] ??= { evaluated: 0, correct: 0, winner: 0, baseline: 0,
      holdoutEvaluated: 0, holdoutWinnerLogLoss: 0 };
    row.evaluated++;
    row.correct += prediction.score === actual;
    row.winner += predictedHomeWin === homeWon(actual);
    row.baseline += reference === actual;
    if (date >= holdoutFrom) {
      row.holdoutEvaluated++;
      row.holdoutWinnerLogLoss += matchWinnerLogLoss;
    }
  }
}

for (const key of ['logLoss', 'brier', 'baselineLogLoss', 'baselineBrier', 'winnerLogLoss', 'winnerBrier',
  'baselineWinnerLogLoss', 'baselineWinnerBrier']) {
  holdout[key] = holdout.evaluated ? holdout[key] / holdout.evaluated : null;
}
for (const row of Object.values(categories)) {
  row.holdoutWinnerLogLoss = row.holdoutEvaluated ? row.holdoutWinnerLogLoss / row.holdoutEvaluated : null;
}
for (const bucket of calibration) {
  bucket.meanForecast = bucket.evaluated ? bucket.expectedHomeWins / bucket.evaluated : null;
  bucket.observedFrequency = bucket.evaluated ? bucket.homeWins / bucket.evaluated : null;
}
if (!evaluated) throw new Error('No matches had enough prior data for a forecast.');
representative.setError /= evaluated;
representative.modalSetError /= evaluated;
holdoutRepresentative.setError = holdout.evaluated ? holdoutRepresentative.setError / holdout.evaluated : null;
holdoutRepresentative.modalSetError = holdout.evaluated ? holdoutRepresentative.modalSetError / holdout.evaluated : null;
console.log(JSON.stringify({ from, untilExclusive: until, evaluated, correct, winner, baseline, baselineWinner,
  logLoss: logLoss / evaluated, brier: brier / evaluated,
  baselineLogLoss: baselineLogLoss / evaluated, baselineBrier: baselineBrier / evaluated,
  winnerLogLoss: winnerLogLoss / evaluated, winnerBrier: winnerBrier / evaluated,
  baselineWinnerLogLoss: baselineWinnerLogLoss / evaluated, baselineWinnerBrier: baselineWinnerBrier / evaluated,
  predictedScores, actualScores, representative, holdoutFrom, holdout, holdoutRepresentative, calibration, categories }, null, 2));
