import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createForecastModel, getRepresentativeScore, getRomeDateTime, roundForecastProbabilities } from '../src/forecast.ts';
import { getForecastSnapshot, saveForecastSnapshots } from '../src/forecast-snapshots.ts';

function fixture(id, date, homeTeamId, awayTeamId, result) {
  return { id, date, time: '18:00', competition: 'test', group: 'A', homeTeamId, awayTeamId, ...(result && { result }) };
}

function history() {
  const matches = [];
  for (let day = 1; day <= 10; day++) {
    for (let pair = 0; pair < 4; pair++) {
      matches.push(fixture(`${day}-${pair}`, `2026-12-${String(day).padStart(2, '0')}`,
        `home${pair}`, `away${pair}`, day % 2 ? { homeSets: 3, awaySets: 1 } : { homeSets: 2, awaySets: 3 }));
    }
  }
  return matches;
}

test('summarizes all six outcomes by minimizing expected set error in home-away order', () => {
  const scores = ['3-0', '3-1', '3-2', '0-3', '1-3', '2-3'];
  const probabilities = values => scores.map((score, index) => ({ score, probability: values[index] }));
  assert.equal(getRepresentativeScore(probabilities([0.4, 0.3, 0.1, 0.05, 0.1, 0.05])), '3-1');
  assert.equal(getRepresentativeScore(probabilities([0.05, 0.1, 0.05, 0.4, 0.3, 0.1])), '1-3');
  assert.equal(getRepresentativeScore(probabilities([0.26, 0.15, 0.1, 0.23, 0.15, 0.11])), '3-2');
  assert.equal(getRepresentativeScore(probabilities([0.88, 0.04, 0.03, 0.02, 0.02, 0.01])), '3-0');
  assert.equal(getRepresentativeScore(probabilities([0.5, 0.3, 0, 0.2, 0, 0])), '3-0');
  assert.throws(() => getRepresentativeScore([]), /Probabilità mancante/);
});

test('predicts a future fixture using prior league form, venue records and direct meetings', () => {
  const match = fixture('future', '2026-12-27', 'home0', 'away0');
  const prediction = createForecastModel([...history(), match], '2026-12-26').predict(match, '2026-12-26T14:00');
  assert.ok(prediction);
  assert.ok(['3-0', '3-1', '3-2', '0-3', '1-3', '2-3'].includes(prediction.score));
  assert.equal(prediction.homeGames, 10);
  assert.equal(prediction.awayGames, 10);
  assert.equal(prediction.homeVenueGames, 10);
  assert.equal(prediction.awayVenueGames, 10);
  assert.equal(prediction.homeVenueWins, 5);
  assert.equal(prediction.awayVenueWins, 5);
  assert.equal(prediction.previousMeeting.date, '2026-12-10');
  assert.equal(prediction.examples, 28);
});

test('uses team score histories for all six outcomes in home-away order', () => {
  const match = fixture('future', '2026-12-27', 'home0', 'away0');
  for (const [homeSets, awaySets] of [[3, 0], [3, 1], [3, 2], [0, 3], [1, 3], [2, 3]]) {
    const matches = history().map(game => game.homeTeamId === 'home0'
      ? { ...game, result: { homeSets, awaySets } }
      : game);
    const prediction = createForecastModel(matches, '2026-12-26').predict(match, '2026-12-26T14:00');
    assert.ok(prediction);
    assert.equal(prediction.probabilities.length, 6);
    assert.ok(prediction.probabilities.every(item => Number.isFinite(item.probability) && item.probability > 0));
    assert.ok(Math.abs(prediction.probabilities.reduce((sum, item) => sum + item.probability, 0) - 1) < 1e-12);
    assert.equal(roundForecastProbabilities(prediction.probabilities).reduce((sum, item) => sum + item.percentage, 0), 100);
    assert.equal(prediction?.previousMeeting.homeTeamId, 'home0');
  }
});

test('distributions reflect dominant historical outcomes without assigning certainty', () => {
  const possibleScores = [[3, 0], [3, 1], [3, 2], [0, 3], [1, 3], [2, 3]];
  const matches = [];
  for (let day = 1; day <= 16; day++) {
    for (let pair = 0; pair < 4; pair++) {
      const [homeSets, awaySets] = possibleScores[(day + pair) % possibleScores.length];
      matches.push(fixture(`${day}-${pair}`, `2026-12-${String(day).padStart(2, '0')}`,
        `home${pair}`, `away${pair}`, { homeSets, awaySets }));
    }
  }
  const match = fixture('future', '2026-12-27', 'home0', 'away0');
  const prediction = createForecastModel(matches, '2026-12-26').predict(match, '2026-12-26T14:00');
  assert.ok(prediction);
  const decisiveMatches = matches.map(game => ({ ...game, result: { homeSets: 3, awaySets: 0 } }));
  const decisive = createForecastModel(decisiveMatches, '2026-12-26').predict(match, '2026-12-26T14:00');
  assert.equal(decisive?.score, '3-0');
  assert.ok(decisive.probabilities.every(item => item.probability > 0 && item.probability < 1));
});

test('changes home and away win estimates when the teams exchange venues', () => {
  const games = history().map(game => game.homeTeamId === 'home0'
    ? { ...game, result: { homeSets: 3, awaySets: 0 } }
    : game);
  const model = createForecastModel(games, '2026-12-26');
  const forward = model.predict(fixture('forward', '2026-12-27', 'home0', 'away0'), '2026-12-26T14:00');
  const reverse = model.predict(fixture('reverse', '2026-12-27', 'away0', 'home0'), '2026-12-26T14:00');
  const homeWin = forecast => forecast.probabilities.filter(item => item.score.startsWith('3-'))
    .reduce((sum, item) => sum + item.probability, 0);
  assert.ok(homeWin(forward) > homeWin(reverse));
});

test('favors a consistently stronger visitor over a weaker home team', () => {
  const games = history().map(game => ({
    ...game,
    result: game.homeTeamId === 'home0' ? { homeSets: 0, awaySets: 3 } : { homeSets: 3, awaySets: 0 },
  }));
  const match = fixture('future', '2026-12-27', 'home0', 'away0');
  const prediction = createForecastModel(games, '2026-12-26').predict(match, '2026-12-26T14:00');
  assert.ok(prediction);
  const homeWin = prediction.probabilities.filter(item => item.score.startsWith('3-'))
    .reduce((sum, item) => sum + item.probability, 0);
  assert.ok(homeWin < 0.5);
  assert.ok(prediction.score.endsWith('-3'));
});

test('does not use later results, same-day results or cup games as historical inputs', () => {
  const match = fixture('future', '2026-12-27', 'home0', 'away0');
  const reference = createForecastModel(history(), '2026-12-26').predict(match, '2026-12-26T14:00');
  const extra = [
    fixture('today', '2026-12-26', 'home0', 'away0', { homeSets: 0, awaySets: 3 }),
    fixture('later', '2026-12-28', 'home0', 'away0', { homeSets: 0, awaySets: 3 }),
    { ...fixture('cup', '2026-12-20', 'home0', 'away0', { homeSets: 0, awaySets: 3 }), tournament: 'Coppa' },
    fixture('invalid', '2026-12-20', 'home0', 'away0', { homeSets: 3, awaySets: 3 }),
  ];
  assert.deepEqual(createForecastModel([...history(), ...extra], '2026-12-26').predict(match, '2026-12-26T14:00'), reference);
});

test('does not predict started games, cups, other groups, other seasons or without sufficient history', () => {
  const match = fixture('future', '2026-12-27', 'home0', 'away0');
  const model = createForecastModel(history(), '2026-12-26');
  assert.equal(model.predict({ ...match, date: '2026-12-26', time: '14:00' }, '2026-12-26T14:00'), undefined);
  assert.equal(model.predict({ ...match, result: { homeSets: 3, awaySets: 0 } }, '2026-12-26T14:00'), undefined);
  assert.equal(model.predict({ ...match, tournament: 'Coppa' }, '2026-12-26T14:00'), undefined);
  assert.ok(model.predict({ ...match, tournament: 'Coppa Italia SuperLega', group: 'Coppa Italia' }, '2026-12-26T14:00'));
  assert.equal(model.predict({ ...match, group: 'B' }, '2026-12-26T14:00'), undefined);
  assert.equal(model.predict({ ...match, date: '2027-08-01' }, '2026-12-26T14:00'), undefined);
  assert.equal(model.predict({ ...match, time: 'da definire' }, '2026-12-26T14:00'), undefined);
  assert.equal(model.predict(match, '2026-12-25T14:00'), undefined);
  assert.equal(createForecastModel(history().slice(0, 16), '2026-12-26').predict(match, '2026-12-26T14:00'), undefined);
});

test('uses Italian local time across winter and summer', () => {
  assert.equal(getRomeDateTime(new Date('2026-12-26T13:00:00Z')), '2026-12-26T14:00');
  assert.equal(getRomeDateTime(new Date('2026-06-26T13:00:00Z')), '2026-06-26T15:00');
});

test('refreshes future forecasts from new results and preserves the last version after kickoff', () => {
  const match = fixture('future', '2026-12-27', 'home0', 'away0');
  const first = saveForecastSnapshots([...history(), match], [], new Date('2026-12-26T13:00:00Z'));
  const snapshot = first.find(item => item.id === match.id)?.forecastSnapshot;
  assert.ok(snapshot);
  assert.equal(snapshot.createdAt, '2026-12-26T13:00:00.000Z');
  const newResult = fixture('new-history', '2026-12-26', 'home0', 'away0', { homeSets: 0, awaySets: 3 });
  const before = saveForecastSnapshots([...history(), newResult, match], first, new Date('2026-12-27T09:00:00Z'));
  const updated = before.find(item => item.id === match.id)?.forecastSnapshot;
  assert.ok(updated);
  assert.equal(updated.createdAt, '2026-12-27T09:00:00.000Z');
  assert.equal(updated.prediction.homeGames, snapshot.prediction.homeGames + 1);
  assert.notDeepEqual(updated.prediction.probabilities, snapshot.prediction.probabilities);
  const finished = { ...match, result: { homeSets: 1, awaySets: 3 } };
  const after = saveForecastSnapshots([...history(), newResult, finished], before, new Date('2026-12-27T20:00:00Z'));
  assert.deepEqual(getForecastSnapshot(after.find(item => item.id === match.id)), updated);
});

test('labels missing historical forecasts as reconstructed and never attaches another fixture snapshot', () => {
  const match = fixture('future', '2026-12-27', 'home0', 'away0');
  const first = saveForecastSnapshots([...history(), match], [], new Date('2026-12-26T13:00:00Z'));
  const finished = { ...match, result: { homeSets: 3, awaySets: 0 } };
  const reconstructed = saveForecastSnapshots([...history(), finished], [], new Date('2026-12-27T20:00:00Z'))
    .find(item => item.id === match.id)?.forecastSnapshot;
  assert.equal(reconstructed?.origin, 'reconstructed');
  assert.equal(reconstructed.asOfDate, match.date);
  assert.equal(saveForecastSnapshots([...history(), match], [], new Date('2026-12-27T20:00:00Z'))
    .find(item => item.id === match.id)?.forecastSnapshot, undefined);
  const differentTeams = { ...finished, homeTeamId: 'home1', awayTeamId: 'away1' };
  const other = saveForecastSnapshots([...history(), differentTeams], first, new Date('2026-12-27T20:00:00Z'))
    .find(item => item.id === match.id)?.forecastSnapshot;
  assert.equal(other?.origin, 'reconstructed');
  assert.equal(other.homeTeamId, 'home1');
});

test('retains a verified snapshot across fixture ID changes but rejects an earlier revised kickoff', () => {
  const match = fixture('old-id', '2026-12-27', 'home0', 'away0');
  const first = saveForecastSnapshots([...history(), match], [], new Date('2026-12-26T13:00:00Z'));
  const snapshot = first.find(item => item.id === match.id)?.forecastSnapshot;
  const renamed = { ...match, id: 'new-id', result: { homeSets: 3, awaySets: 2 } };
  const after = saveForecastSnapshots([...history(), renamed], first, new Date('2026-12-27T20:00:00Z'));
  assert.deepEqual(after.find(item => item.id === renamed.id)?.forecastSnapshot, snapshot);
  assert.equal(getForecastSnapshot({ ...match, date: '2026-12-26', time: '13:00', forecastSnapshot: snapshot }), undefined);
});

test('reconstruction excludes the target result and all games on or after the match date', () => {
  const match = fixture('played', '2026-12-20', 'home0', 'away0', { homeSets: 3, awaySets: 0 });
  const others = [
    fixture('same-day', '2026-12-20', 'home0', 'away0', { homeSets: 0, awaySets: 3 }),
    fixture('later', '2026-12-21', 'home0', 'away0', { homeSets: 0, awaySets: 3 }),
  ];
  const before = createForecastModel([...history(), match], match.date).reconstruct(match);
  const after = createForecastModel([...history(), match, ...others], match.date)
    .reconstruct({ ...match, result: { homeSets: 0, awaySets: 3 } });
  assert.ok(before);
  assert.deepEqual(after, before);
  assert.equal(createForecastModel([...history(), match], match.date, { completedThrough: `${match.date}T20:00` })
    .reconstruct(match), undefined);
});

test('future forecasts include known finished games today but not games starting later', () => {
  const playedToday = fixture('today', '2026-12-26', 'home0', 'away0', { homeSets: 3, awaySets: 1 });
  playedToday.time = '12:00';
  const futureResult = { ...playedToday, id: 'later', time: '17:00' };
  const match = fixture('future', '2026-12-27', 'home0', 'away0');
  const base = createForecastModel([...history(), playedToday, futureResult], '2026-12-26')
    .predict(match, '2026-12-26T14:00');
  const updated = createForecastModel([...history(), playedToday, futureResult], '2026-12-26',
    { completedThrough: '2026-12-26T14:00' }).predict(match, '2026-12-26T14:00');
  assert.equal(updated.homeGames, base.homeGames + 1);
});

test('upcoming forecasts use official rankings, while reconstructions ignore current rankings', () => {
  const teams = ['away0', 'home1', 'away1', 'home2', 'away2', 'home3', 'away3', 'home0']
    .map((id, index) => ({ id, position: index + 1 }));
  const standings = [{ competition: 'test', group: 'A', teams }];
  const match = fixture('future', '2026-12-27', 'home0', 'away0');
  const base = createForecastModel(history(), '2026-12-26').predict(match, '2026-12-26T14:00');
  const updated = createForecastModel(history(), '2026-12-26', { standings }).predict(match, '2026-12-26T14:00');
  assert.notDeepEqual(updated.probabilities, base.probabilities);
  const played = { ...match, date: '2026-12-20', result: { homeSets: 3, awaySets: 0 } };
  assert.deepEqual(createForecastModel(history(), played.date, { standings }).reconstruct(played),
    createForecastModel(history(), played.date).reconstruct(played));
});
