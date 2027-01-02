import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addLeague, isInLeagues, readFollowedLeagues, readLeagueSlug } from '../src/followed-leagues.ts';
import { findLeagueEvents, wantsEvent } from '../workers/push/events.js';
import { createHub, receiver, subscriptionRequest } from './push-test-helpers.mjs';

const F = { competition: 'bm', group: 'F' };
const ALL = { competition: 'bm', group: '*' };
const game = (id, extra = {}) => ({ id, date: '2027-01-09', time: '18:00', competition: 'bm', group: 'F', home: `Casa ${id}`, away: `Ospiti ${id}`,
  homeId: 'x', awayId: 'y', label: 'Serie B maschile', ...extra });
const at = time => new Date(`2027-01-${time}:00+01:00`);
const pick = (events, league = 'bm:F') => events.filter(event => event.league === league);

test('follows a whole category or single groups without duplicates', () => {
  assert.deepEqual(addLeague([F, { competition: 'a1f', group: '*' }], ALL), [{ competition: 'a1f', group: '*' }, ALL]);
  assert.deepEqual(addLeague([ALL], F), [ALL]);
  assert.equal(isInLeagues({ competition: 'bm', group: 'A' }, [F]), false);
  assert.equal(isInLeagues({ competition: 'bm', group: 'A' }, [ALL]), true);
  assert.deepEqual(readLeagueSlug('bm-F'), F);
  assert.deepEqual(readLeagueSlug('bm'), ALL);
  for (const bad of [null, '', 'bm-<b>', 'bm-Coppa Italia']) assert.equal(readLeagueSlug(bad), null);
  const storage = text => ({ getItem: () => text });
  assert.deepEqual(readFollowedLeagues(storage(JSON.stringify([F, F, { competition: '<b>' }, null]))), [F]);
  assert.deepEqual(readFollowedLeagues(storage('rotto')), []);
});

test('announces the day once and the results when they are complete', () => {
  const games = [game('1'), game('2', { time: '20:30' }), game('3', { time: '16:00' })];
  assert.deepEqual(pick(findLeagueEvents(games, at('09T08:55'))), []);
  const [day] = pick(findLeagueEvents(games, at('09T09:00')));
  assert.equal(day.title, 'Oggi: Serie B maschile, girone F');
  assert.equal(day.body, '3 gare, dalle 16:00 alle 20:30');
  assert.equal(day.url, '?campionato=bm-F');
  assert.deepEqual(pick(findLeagueEvents(games, at('09T16:00'))), []);
  const some = [{ ...games[0], result: '3-1' }, { ...games[1], result: '0-3' }, games[2]];
  assert.deepEqual(pick(findLeagueEvents(some, at('09T22:45'))), []);
  assert.deepEqual(pick(findLeagueEvents(some, at('10T11:55'))), []);
  assert.match(pick(findLeagueEvents(some, at('10T12:00')))[0].body, /^2 gare su 3\. Casa 1 3-1 Ospiti 1/);
  const done = some.map(item => ({ ...item, result: item.result ?? '3-2' }));
  assert.equal(pick(findLeagueEvents(done, at('09T22:45')))[0].title, 'Risultati: Serie B maschile, girone F');
  assert.deepEqual(pick(findLeagueEvents(done, at('09T23:05'))), []);
  assert.equal(pick(findLeagueEvents(done, at('10T08:00'))).length, 1);
  assert.deepEqual(findLeagueEvents(done, at('11T12:00')), []);
});

test('keeps long lists and whole categories short', () => {
  const many = Array.from({ length: 50 }, (_, index) => game(String(index), { group: index % 2 ? 'A' : 'F', result: '3-0' }));
  const events = findLeagueEvents(many, at('10T09:00'));
  assert.equal(pick(events, 'bm:*')[0].body, '50 gare disputate: guarda risultati e classifiche');
  assert.equal(pick(events, 'bm:*')[0].url, '?campionato=bm');
  const seven = Array.from({ length: 7 }, (_, index) => game('squadra lunga ' + index, { result: '3-0' }));
  const body = pick(findLeagueEvents(seven, at('10T09:00')))[0].body;
  assert.match(body, / e altre \d$/);
  assert.ok(body.length <= 180);
  const cup = game('c', { competition: 'superlega', group: 'Coppa Italia', label: 'Coppa Italia SuperLega' });
  assert.deepEqual(findLeagueEvents([cup], at('09T10:00')).map(event => [event.league, event.title]), [['superlega:*', 'Oggi: Coppa Italia SuperLega']]);
});

test('sends one summary only to those who follow the championship', async () => {
  const hub = createHub();
  const titles = endpoint => hub.rows('SELECT payload FROM queue WHERE endpoint = ? ORDER BY id', endpoint).map(row => JSON.parse(row.payload).title);
  const follower = 'https://web.push.apple.com/girone';
  const other = 'https://web.push.apple.com/altro';
  await hub.check([], at('08T10:00'));
  await hub.subscribe(subscriptionRequest(receiver(), follower, { teams: [], leagues: ['bm:F'] }));
  await hub.subscribe(subscriptionRequest(receiver(), other, { teams: [] }));
  const games = [game('1'), game('2')];
  await hub.check(games, at('09T09:00'));
  await hub.check(games, at('09T09:05'));
  await hub.check(games.map(item => ({ ...item, result: '3-0', video: 'v' })), at('09T21:00'));
  assert.deepEqual(titles(follower), ['Avvisi attivi', 'Oggi: Serie B maschile, girone F', 'Risultati: Serie B maschile, girone F']);
  assert.deepEqual(titles(other), ['Avvisi attivi']);
  // Chi inizia a seguire dopo non riceve i riepiloghi già passati.
  await hub.subscribe(subscriptionRequest(receiver(), other, { teams: [], leagues: ['bm:F', 'bm:*'], events: ['start', 'result', 'news'] }));
  await hub.check(games.map(item => ({ ...item, result: '3-0' })), at('10T09:00'));
  assert.deepEqual(titles(other), ['Avvisi attivi']);
  assert.deepEqual(hub.newsRecipients({ competition: 'bm' }), [other]);
});

test('follows the European cups like a championship', () => {
  const cup = (id, extra = {}) => game(id, { competition: 'superlega', group: 'Coppe Europee', label: 'CEV Champions League 2027 | Men', ...extra });
  const champions = cup('cev-champions-league-men-1');
  const challenge = cup('cev-cev-volleyball-challenge-cup-women-2', { competition: 'a1f' });
  const CLM = { competition: 'clm', group: '*' };
  assert.equal(isInLeagues(champions, [CLM]), true);
  assert.equal(isInLeagues(champions, [{ competition: 'superlega', group: '*' }]), true);
  assert.equal(isInLeagues(challenge, [CLM]), false);
  assert.equal(isInLeagues(challenge, [{ competition: 'chf', group: '*' }]), true);
  assert.equal(isInLeagues(cup('cev-cev-volleyball-cup-men-3'), [{ competition: 'cevm', group: '*' }]), true);
  assert.deepEqual(readLeagueSlug('clm'), CLM);

  const [day] = pick(findLeagueEvents([champions], at('09T10:00')), 'clm:*');
  assert.equal(day.title, 'Oggi: Champions League maschile');
  assert.equal(day.url, '?campionato=clm');
  const follower = leagues => ({ events: ['start', 'result'], teams: [], matches: [], leagues });
  const received = (games, leagues) => findLeagueEvents(games, at('09T10:00')).filter(event => wantsEvent(follower(leagues), event)).map(event => event.league);
  assert.deepEqual(received([champions], ['clm:*']), ['clm:*']);
  // Stesse gare: un riepilogo solo. Con anche il campionato nello stesso giorno restano distinti.
  assert.deepEqual(received([champions], ['clm:*', 'superlega:*']), ['superlega:*']);
  assert.deepEqual(received([champions, game('9', { competition: 'superlega', group: 'U' })], ['clm:*', 'superlega:*']).sort(), ['clm:*', 'superlega:*']);
});
