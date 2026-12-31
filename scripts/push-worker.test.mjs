import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createDecipheriv, createECDH, hkdfSync } from 'node:crypto';
import { test } from 'node:test';
import { getNotificationSelection } from '../src/notifications.ts';
import { findEvents, wantsEvent } from '../workers/push/events.js';
import { createVapidKeys, encryptPayload, vapidHeader } from '../workers/push/web-push.js';
import worker, { PushHub, readSubscription } from '../workers/push/worker.js';
import { notificationMatches } from './split-feed.mjs';

const match = { id: 'gara', date: '2026-12-30', time: '20:30', competition: 'superlega', home: 'Trento', away: 'Verona',
  homeId: '1', awayId: '2', label: 'SuperLega', where: 'VBTV' };
const ended = { ...match, result: '3-1', sets: '30-32, 25-21, 25-22, 25-23' };

function receiver() {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = Buffer.alloc(16, 7);
  const open = body => {
    const data = Buffer.from(body);
    const [salt, sender, content] = [data.subarray(0, 16), data.subarray(21, 86), data.subarray(86)];
    const info = Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), sender]);
    const secret = Buffer.from(hkdfSync('sha256', ecdh.computeSecret(sender), auth, info, 32));
    const key = Buffer.from(hkdfSync('sha256', secret, salt, 'Content-Encoding: aes128gcm\0', 16));
    const nonce = Buffer.from(hkdfSync('sha256', secret, salt, 'Content-Encoding: nonce\0', 12));
    const decipher = createDecipheriv('aes-128-gcm', key, nonce);
    decipher.setAuthTag(content.subarray(-16));
    const plain = Buffer.concat([decipher.update(content.subarray(0, -16)), decipher.final()]);
    assert.equal(plain.at(-1), 2);
    return plain.subarray(0, -1).toString();
  };
  return { keys: { p256dh: ecdh.getPublicKey('base64url'), auth: auth.toString('base64url') }, open };
}

function createHub() {
  const database = new DatabaseSync(':memory:');
  let alarm = null;
  return new PushHub({ storage: {
    sql: { exec: (query, ...values) => {
      const statement = database.prepare(query);
      if (/^\s*SELECT/i.test(query)) return { toArray: () => statement.all(...values) };
      statement.run(...values);
      return { toArray: () => [] };
    } },
    getAlarm: async () => alarm,
    setAlarm: async time => { alarm = time; },
  } });
}

const request = (phone, endpoint, extra = {}) => ({ subscription: { endpoint, keys: phone.keys },
  teams: ['superlega:1'], matches: [], events: ['start', 'result', 'highlights'], ...extra });

test('announces start, final result and highlights at the right time', () => {
  const kinds = (item, time) => findEvents([item], new Date(time)).map(event => event.kind);
  assert.deepEqual(kinds(match, '2026-12-30T19:10:00Z'), []);
  assert.deepEqual(kinds(match, '2026-12-30T19:15:00Z'), ['start']);
  assert.deepEqual(kinds(match, '2026-12-30T19:30:00Z'), []);
  assert.deepEqual(kinds({ ...match, date: '2026-12-31', time: '00:05' }, '2026-12-30T22:55:00Z'), ['start']);
  assert.deepEqual(kinds(ended, '2026-12-30T21:30:00Z'), ['result']);
  assert.deepEqual(kinds(ended, '2027-01-02T10:00:00Z'), []);
  assert.deepEqual(kinds({ ...ended, video: 'x' }, '2026-12-30T23:30:00Z'), ['result']);
  assert.deepEqual(kinds({ ...ended, video: 'x' }, '2026-12-31T07:00:00Z'), ['result', 'highlights']);
  const [result, highlights] = findEvents([{ ...ended, video: 'x' }], new Date('2026-12-31T07:00:00Z'));
  assert.equal(result.title, 'Finale: Trento 3-1 Verona');
  assert.equal(highlights.title, 'Highlights: Trento - Verona');
});

test('sends events only to those who chose the team, the match and the kind', () => {
  const [event] = findEvents([ended], new Date('2026-12-30T21:30:00Z'));
  const wants = value => wantsEvent({ teams: [], matches: [], events: ['result'], ...value }, event);
  assert.equal(wants({ teams: ['superlega:2'] }), true);
  assert.equal(wants({ matches: ['gara'] }), true);
  assert.equal(wants({ teams: ['a2m:2'] }), false);
  assert.equal(wants({ teams: ['superlega:2'], events: ['start'] }), false);
});

test('encrypts messages that only the phone can read and signs them', async () => {
  const phone = receiver();
  assert.equal(phone.open(await encryptPayload('Città e perché 🏐', phone.keys)), 'Città e perché 🏐');
  const vapid = await createVapidKeys();
  const header = await vapidHeader('https://web.push.apple.com/abc', vapid, 'https://example.it/');
  const [, head, claims, signed] = /^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=/.exec(header);
  assert.equal(JSON.parse(Buffer.from(claims, 'base64url')).aud, 'https://web.push.apple.com');
  const key = await crypto.subtle.importKey('raw', Buffer.from(vapid.publicKey, 'base64url'),
    { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
  assert.equal(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key,
    Buffer.from(signed, 'base64url'), Buffer.from(`${head}.${claims}`)), true);
});

test('delivers each notice once, retries failures and forgets removed phones', async t => {
  const hub = createHub();
  const phone = receiver();
  const endpoint = 'https://web.push.apple.com/telefono';
  const received = [];
  let status = 201;
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (status === 201) received.push(JSON.parse(phone.open(options.body)));
    return new Response(status === 201 ? null : 'no', { status });
  });
  t.mock.method(console, 'warn', () => {});
  t.mock.timers.enable({ apis: ['Date'], now: Date.parse('2026-12-30T19:15:00Z') });
  await hub.check([{ ...ended, id: 'vecchia' }]);
  await hub.subscribe(request(phone, endpoint));
  await hub.subscribe(request(phone, endpoint));
  await hub.check([match, { ...ended, id: 'vecchia' }]);
  await hub.check([match]);
  await hub.alarm();
  // Gli avvisi dello stesso giro partono insieme: l'ordine di arrivo non è garantito.
  assert.deepEqual(received.map(item => item.title).sort(), ['Avvisi attivi', 'Tra poco: Trento - Verona']);
  assert.equal(received.find(item => item.title.startsWith('Tra poco')).url, '?gara=gara');
  t.mock.timers.setTime(Date.parse('2026-12-30T21:30:00Z'));
  status = 500;
  await hub.check([ended]);
  await hub.alarm();
  status = 201;
  await hub.alarm();
  assert.equal(received.length, 2);
  t.mock.timers.setTime(Date.parse('2026-12-30T21:31:00Z'));
  await hub.alarm();
  assert.equal(received[2].title, 'Finale: Trento 3-1 Verona');
  status = 410;
  t.mock.timers.setTime(Date.parse('2026-12-31T09:00:00Z'));
  await hub.check([{ ...ended, video: 'x' }]);
  await hub.alarm();
  assert.equal(hub.rows('SELECT * FROM subscriptions').length, 0);
  assert.equal(hub.rows('SELECT * FROM queue').length, 0);
});

test('rejects unknown push services, malformed keys and other websites', async () => {
  const phone = receiver();
  assert.equal(readSubscription(request(phone, 'https://fcm.googleapis.com/fcm/send/a')).teams[0], 'superlega:1');
  for (const endpoint of ['https://example.com/a', 'http://fcm.googleapis.com/a', 'https://push.apple.com.example.com/a',
    'https://fcm.googleapis.com:8443/a', 'https://notify.windows.com/a']) {
    assert.throws(() => readSubscription(request(phone, endpoint)), endpoint);
  }
  assert.throws(() => readSubscription(request({ keys: { p256dh: 'x', auth: 'y' } }, 'https://web.push.apple.com/a')));
  assert.throws(() => readSubscription(request(phone, 'https://web.push.apple.com/a', { teams: 'tutte' })));
  const response = await worker.fetch(new Request('https://push/subscribe', { method: 'POST',
    headers: { Origin: 'https://example.com' }, body: '{}' }), {});
  assert.equal(response.status, 403);
});

test('shares only team and match codes with the notification service', () => {
  assert.deepEqual(getNotificationSelection(
    [{ competition: 'bm', id: '9', name: 'Rione Terra', selected: false }],
    [{ id: 'passata', competition: 'bm', date: '2026-12-01', home: 'A', away: 'B' },
      { id: 'futura', competition: 'bm', date: '2027-01-09', home: 'A', away: 'B' }], ['start'], '2026-12-31'),
  { teams: ['bm:9'], matches: ['futura'], events: ['start'] });
  const [item] = notificationMatches({ generatedAt: '2026-12-30T10:00:00Z', matches: [{ ...match, homeTeamId: '1', awayTeamId: '2',
    tv: 'VBTV', streaming: ['VBTV', 'Rai Sport'], result: { homeSets: 3, awaySets: 1, setPoints: [{ home: 25, away: 20 }] },
    youtubeHighlights: [{ id: 'video' }] }, { ...match, date: '2027-02-01' }] });
  assert.equal(item.result, '3-1');
  assert.equal(item.sets, '25-20');
  assert.equal(item.where, 'VBTV, Rai Sport');
  assert.equal(item.video, 'video');
});
