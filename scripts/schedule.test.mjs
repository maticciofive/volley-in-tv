import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readTimes } from '../workers/push/schedule.js';
import { createHub, receiver, subscriptionRequest } from './push-test-helpers.mjs';

const now = new Date('2027-01-08T09:00:00Z');
const notice = { title: 'Torna la B', body: 'Si riparte', audience: 'Tutti' };
const sentTitles = hub => hub.rows("SELECT payload FROM queue WHERE payload LIKE '%Torna%'").length;

test('accepts only future Italian times in the allowed hours', () => {
  assert.deepEqual(readTimes(['2027-01-09T21:55', '2027-01-09T09:00', '2027-01-09T09:00'], now), ['2027-01-09T09:00', '2027-01-09T21:55']);
  for (const [time, reason] of [['2027-01-08T10:00', /passato/], ['2027-01-09T08:55', /9 e le 22/], ['2027-01-09T22:00', /9 e le 22/],
    ['2027-01-09T10:03', /multipli/], ['2027-02-30T10:00', /non valido/], ['2028-06-01T10:00', /un anno/], [5, /non valido/]]) {
    assert.throws(() => readTimes([time], now), reason);
  }
  assert.throws(() => readTimes([], now), /almeno una/);
  assert.throws(() => readTimes(Array(31).fill('2027-01-09T10:00'), now), /30/);
});

test('sends every planned date once, at its time', async () => {
  const hub = createHub();
  await hub.subscribe(subscriptionRequest(receiver(), 'https://web.push.apple.com/a', { events: ['news'] }));
  assert.equal(hub.schedule.add({ ...notice, times: ['2027-01-09T10:00', '2027-01-16T18:30'] }, now), 2);
  await hub.schedule.sendDue(new Date('2027-01-09T08:59:00Z'));
  assert.equal(sentTitles(hub), 0);
  await hub.schedule.sendDue(new Date('2027-01-09T09:04:00Z'));
  await hub.schedule.sendDue(new Date('2027-01-09T09:09:00Z'));
  assert.equal(sentTitles(hub), 1);
  await hub.schedule.sendDue(new Date('2027-01-16T17:30:00Z'));
  assert.equal(sentTitles(hub), 2);
  assert.equal(hub.access.state('2027-01-08').history.length, 2);
  assert.deepEqual(hub.schedule.state(), { waiting: [], skipped: [] });
});

test('keeps two notices of the same minute distinct', async () => {
  const hub = createHub();
  await hub.subscribe(subscriptionRequest(receiver(), 'https://web.push.apple.com/a', { events: ['news'] }));
  hub.schedule.add({ ...notice, times: ['2027-01-09T10:00'] }, now);
  hub.schedule.add({ ...notice, title: 'Torna la B1', times: ['2027-01-09T10:00'] }, now);
  await hub.schedule.sendDue(new Date('2027-01-09T09:00:00Z'));
  assert.equal(hub.access.state('2027-01-08').history.length, 2);
  assert.equal(new Set(hub.rows("SELECT payload FROM queue WHERE payload LIKE '%Torna%'").map(row => JSON.parse(row.payload).tag)).size, 2);
});

test('follows the Italian clock after daylight saving starts', async () => {
  const hub = createHub();
  await hub.subscribe(subscriptionRequest(receiver(), 'https://web.push.apple.com/a', { events: ['news'] }));
  hub.schedule.add({ ...notice, times: ['2027-03-29T10:00'] }, now);
  await hub.schedule.sendDue(new Date('2027-03-29T07:55:00Z'));
  assert.equal(sentTitles(hub), 0);
  await hub.schedule.sendDue(new Date('2027-03-29T08:00:00Z'));
  assert.equal(sentTitles(hub), 1);
});

test('can change or cancel a planned notice and never sends it late', async () => {
  const hub = createHub();
  hub.schedule.add({ ...notice, times: ['2027-01-09T10:00', '2027-01-10T10:00'] }, now);
  const [first, second] = hub.schedule.waiting();
  assert.throws(() => hub.schedule.add({ ...notice, times: ['2027-01-09T07:00'], replaces: first.id }, now), /9 e le 22/);
  assert.equal(hub.schedule.waiting().length, 2);
  hub.schedule.add({ ...notice, title: 'Torna', times: ['2027-01-11T12:00'], replaces: first.id }, now);
  hub.schedule.cancel(second.id);
  assert.throws(() => hub.schedule.cancel(second.id), /già partito/);
  assert.deepEqual(hub.schedule.waiting().map(item => [item.time, item.title]), [['2027-01-11T12:00', 'Torna']]);
  await hub.schedule.sendDue(new Date('2027-01-11T14:00:00Z'));
  assert.match(hub.schedule.state().skipped[0].detail, /fermo/);
  hub.schedule.add({ ...notice, times: ['2027-01-12T12:00'] }, new Date('2027-01-11T14:00:00Z'));
  await hub.schedule.sendDue(new Date('2027-01-12T11:00:00Z'));
  assert.match(hub.schedule.state().skipped[0].detail, /Nessuno/);
  assert.equal(sentTitles(hub), 0);
});

test('keeps ready messages until they are deleted', async () => {
  const hub = createHub();
  hub.drafts.save({ title: 'Idea' }, 1);
  hub.drafts.save({ ...notice, competition: 'bm', url: 'https://www.volleycloud.it/' }, 2);
  const [ready, idea] = hub.drafts.list();
  assert.deepEqual([ready.title, ready.competition, idea.title, idea.body], ['Torna la B', 'bm', 'Idea', '']);
  hub.drafts.save({ id: idea.id, title: 'Idea', body: 'Completa' }, 3);
  assert.deepEqual(hub.drafts.list().map(item => item.body), ['Completa', 'Si riparte']);
  hub.drafts.remove(ready.id);
  assert.throws(() => hub.drafts.remove(ready.id), /non c'è più/);
  assert.throws(() => hub.drafts.save({ id: ready.id, title: 'x' }), /non c'è più/);
  assert.throws(() => hub.drafts.save({ title: '' }), /Titolo mancante/);
  assert.throws(() => hub.schedule.add({ title: 'Idea', body: '', times: ['2027-01-09T10:00'] }, now), /Testo mancante/);
});
