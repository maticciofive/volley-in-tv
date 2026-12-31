import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isNewsInviteClosed, readNotificationKinds } from '../src/notifications.ts';
import { AUDIENCE, verifyWorkflow } from '../workers/push/github-auth.js';
import worker, { deviceCode, readNotice as readRequest } from '../workers/push/worker.js';
import { readNotice } from './send-notice.mjs';
import { createHub, receiver, subscriptionRequest } from './push-test-helpers.mjs';

const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const branch = 'refs/heads/television-broadcast-of-volleyball-479ff';
const now = Date.parse('2026-12-31T14:00:00Z');
const claims = {
  iss: 'https://token.actions.githubusercontent.com', aud: AUDIENCE, repository: 'maticciofive/volley-in-tv',
  repository_id: '1509832740', repository_owner_id: '22580654', ref: branch, event_name: 'workflow_dispatch',
  workflow_ref: `maticciofive/volley-in-tv/.github/workflows/avviso.yml@${branch}`, jti: 'uno', nbf: now / 1000 - 5, exp: now / 1000 + 300,
};

test('accepts only the notice form of this repository, signed by GitHub', async () => {
  const pair = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048,
    publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const loadKeys = async () => ({ keys: [{ ...await crypto.subtle.exportKey('jwk', pair.publicKey), kid: 'k' }] });
  const sign = async (value, head = { alg: 'RS256', kid: 'k' }) => {
    const content = `${encode(head)}.${encode(value)}`;
    return `${content}.${Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', pair.privateKey, Buffer.from(content))).toString('base64url')}`;
  };
  assert.equal(await verifyWorkflow(await sign(claims), { now, loadKeys }), 'uno');
  for (const change of [{ repository: 'altri/repo' }, { repository_id: '1' }, { aud: 'altro' }, { event_name: 'pull_request' },
    { ref: 'refs/heads/altro' }, { workflow_ref: 'maticciofive/volley-in-tv/.github/workflows/ci.yml@x' }, { exp: now / 1000 - 60 }]) {
    await assert.rejects(verifyWorkflow(await sign({ ...claims, ...change }), { now, loadKeys }), JSON.stringify(change));
  }
  const [head, , signature] = (await sign(claims)).split('.');
  await assert.rejects(verifyWorkflow(`${head}.${encode({ ...claims, jti: 'due' })}.${signature}`, { now, loadKeys }), /Firma non valida/);
  await assert.rejects(verifyWorkflow(await sign(claims, { alg: 'none', kid: 'k' }), { now, loadKeys }), /Firma non ammessa/);
  await assert.rejects(verifyWorkflow(undefined, { now, loadKeys }));
  const response = await worker.fetch(new Request('https://push/broadcast', { method: 'POST', body: '{}' }), {});
  assert.equal(response.status, 403);
});

test('sends news only to those who chose them and tests only to one phone', async () => {
  const hub = createHub();
  const add = (name, extra) => hub.subscribe(subscriptionRequest(receiver(), `https://web.push.apple.com/${name}`, extra));
  await add('gare');
  await add('notizie', { events: ['news'] });
  await add('b', { events: ['start', 'news'], teams: ['bm:9'] });
  hub.sql.exec('DELETE FROM queue');
  const queued = () => hub.rows('SELECT endpoint FROM queue').map(row => row.endpoint.split('/').at(-1)).sort();
  const notice = { title: 'Final Four', body: 'Date e orari nel calendario' };
  assert.equal(await hub.broadcast({ ...notice, device: await deviceCode('https://web.push.apple.com/gare') }, now), 1);
  assert.deepEqual(queued(), ['gare']);
  hub.sql.exec('DELETE FROM queue');
  assert.equal(await hub.broadcast({ ...notice, competition: 'bm' }, now), 1);
  assert.deepEqual(queued(), ['b']);
  await assert.rejects(hub.broadcast(notice, now), /già inviato/);
  assert.equal(await hub.broadcast({ ...notice, title: 'Altra' }, now), 2);
  await assert.rejects(hub.broadcast({ ...notice, title: 'Notte' }, Date.parse('2026-12-31T22:30:00Z')), /tra le 9 e le 22/);
  await assert.rejects(hub.broadcast({ ...notice, device: '0000000000' }, now), /Nessun telefono/);
});

test('checks the notice before sending it', () => {
  assert.throws(() => readRequest({ title: '', body: 'x' }), /Titolo mancante/);
  assert.throws(() => readRequest({ title: 'x'.repeat(61), body: 'x' }), /troppo lungo/);
  assert.throws(() => readRequest({ title: 'x', body: 'x', url: 'javascript:alert(1)' }), /https/);
  const base = { TITOLO: ' Ciao ', TESTO: 'Testo', LINK: '', CAMPIONATO: 'B maschile' };
  assert.deepEqual(readNotice({ ...base, DESTINATARI: 'Solo il mio telefono (prova)', CODICE: 'ab12' }),
    { title: 'Ciao', body: 'Testo', url: '', device: 'AB12' });
  assert.throws(() => readNotice({ ...base, DESTINATARI: 'Solo il mio telefono (prova)' }), /codice/);
  assert.throws(() => readNotice({ ...base, DESTINATARI: 'Tutti quelli che hanno scelto le notizie' }), /INVIA/);
  assert.equal(readNotice({ ...base, DESTINATARI: 'Tutti quelli che hanno scelto le notizie', CONFERMA: 'invia' }).competition, 'bm');
});

test('news are never selected by default', () => {
  const storage = value => ({ getItem: () => value });
  assert.deepEqual(readNotificationKinds(storage(null)), ['start', 'result', 'highlights']);
  assert.deepEqual(readNotificationKinds(storage('["start","news"]')), ['start', 'news']);
  assert.equal(isNewsInviteClosed(storage(null)), false);
});
