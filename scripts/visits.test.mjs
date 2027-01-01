import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextVisit, readVisitMemory } from '../src/visits.ts';
import { romeDateTime } from '../workers/push/events.js';
import worker from '../workers/push/worker.js';
import { createHub, receiver, subscriptionRequest } from './push-test-helpers.mjs';

test('counts each device once a day and recognises who returns', () => {
  const first = nextVisit(undefined, '2027-01-08', false, 'bm-8387');
  assert.deepEqual(first.message, { visit: { week: true, returning: false, installed: false }, team: 'bm-8387' });
  assert.equal(nextVisit(first.memory, '2027-01-08', false, 'bm-8387'), undefined);
  assert.deepEqual(nextVisit(first.memory, '2027-01-08', false, 'bm-1').message, { team: 'bm-1' });
  const sunday = nextVisit(first.memory, '2027-01-10', true);
  assert.deepEqual(sunday.message, { visit: { week: false, returning: false, installed: true } });
  assert.deepEqual(nextVisit(sunday.memory, '2027-01-11', true).message, { visit: { week: true, returning: true, installed: true } });
  assert.equal(readVisitMemory('rotto'), undefined);
  assert.equal(readVisitMemory('{"day":1}'), undefined);
});

test('stores only daily totals', () => {
  const { visits, ...hub } = createHub();
  visits.add({ visit: { week: true, returning: false } }, '2027-01-08');
  visits.add({ visit: { week: true, returning: true, installed: true }, team: 'bm-8387', ip: 'x' }, '2027-01-10');
  visits.add({ visit: { week: true, returning: true } }, '2027-01-11');
  visits.add({ team: 'bm-8387' }, '2027-01-11');
  const summary = visits.summary('2027-01-11');
  assert.deepEqual(summary.weeks.slice(0, 2), [
    { start: '2027-01-11', people: 1, returning: 1, installed: 0 }, { start: '2027-01-04', people: 2, returning: 1, installed: 1 },
  ]);
  assert.deepEqual(summary.days.at(-1), { day: '2027-01-11', people: 1 });
  assert.deepEqual(summary.teams, [{ team: 'bm-8387', opened: 2 }]);
  for (const bad of [{ visit: null }, { visit: 1 }, { team: '<b>' }]) assert.throws(() => visits.add(bad, '2027-01-11'));
  visits.add({}, '2029-01-01');
  assert.deepEqual(visits.summary('2027-01-11').teams, []);
  assert.ok(hub);
});

test('accepts visits only from the app', async () => {
  const send = (Origin, body = '{}') => worker.fetch(new Request('https://push.example/visit', { method: 'POST', headers: { Origin }, body }), {});
  assert.equal((await send('https://example.com')).status, 403);
  assert.equal((await send('https://maticciofive.github.io', 'x'.repeat(301))).status, 413);
});

test('counts who turns alerts on or off', async () => {
  const hub = createHub();
  const today = romeDateTime(new Date()).slice(0, 10);
  const add = (name, extra) => hub.subscribe(subscriptionRequest(receiver(), `https://web.push.apple.com/${name}`, extra));
  await add('a');
  await add('b', { events: ['news'] });
  // Cambiare le scelte non è una nuova attivazione.
  await add('a', { events: ['start'] });
  assert.deepEqual(hub.access.numbers(today), { devices: 2, news: 1, today: 2, week: 2, left: 0 });
  hub.unsubscribe('https://web.push.apple.com/a');
  hub.unsubscribe('https://web.push.apple.com/a');
  assert.deepEqual(hub.access.numbers(today), { devices: 1, news: 1, today: 2, week: 2, left: 1 });
  assert.equal(await hub.admin('numbers', {}, 'sbagliato'), undefined);
});
