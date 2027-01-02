import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isNewsInviteClosed, readNotificationKinds } from '../src/notifications.ts';
import { AUDIENCE, verifyWorkflow } from '../workers/push/github-auth.js';
import { deviceCode, readNotice as readRequest } from '../workers/push/notice.js';
import worker from '../workers/push/worker.js';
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

test('opens the sending page only after approval from GitHub', async () => {
  const hub = createHub();
  const phone = receiver();
  const endpoint = 'https://web.push.apple.com/mario';
  await hub.subscribe(subscriptionRequest(phone, endpoint));
  await hub.subscribe(subscriptionRequest(receiver(), 'https://web.push.apple.com/tifoso', { events: ['news'], teams: ['bm:9'] }));
  const device = await deviceCode(endpoint);
  const { code, token } = await hub.admin('start', {}, undefined);
  assert.match(code, /^[A-HJ-NP-Z2-9]{8}$/);
  assert.deepEqual(await hub.admin('start', {}, token), { code });
  assert.equal(await hub.admin('state', {}, token), undefined);
  assert.equal(await hub.admin('state', {}, code), undefined);
  for (const wrong of ['', 'AAAA', 'AAAAAAAA', undefined]) assert.throws(() => hub.access.approve(wrong), /non trovato/);
  assert.throws(() => hub.access.approve(code, Date.now() + 16 * 60000), /scaduto/);
  const other = await hub.admin('start', {}, 'altro browser');
  hub.access.approve(` ${code.slice(0, 4).toLowerCase()}-${code.slice(4)} `);
  assert.throws(() => hub.access.approve(code), /non trovato/);
  assert.deepEqual(await hub.admin('start', {}, token), { open: true });
  assert.equal(await hub.admin('state', {}, other.token), undefined);
  const queued = hub.rows('SELECT id FROM queue').length;
  // Senza un telefono di prova il messaggio non deve mai partire verso tutti.
  await assert.rejects(hub.admin('test', { title: 'Prova', body: 'Testo' }, token), /Nessun telefono/);
  assert.equal(hub.rows('SELECT id FROM queue').length, queued);
  await hub.admin('test', { title: 'Prova', body: 'Testo', device }, token);
  for (const action of ['state', 'count', 'send', 'test', 'logout']) {
    assert.equal(await hub.admin(action, { title: 'x', body: 'x' }, 'falso'), undefined);
    assert.equal(await hub.admin(action, { title: 'x', body: 'x' }, undefined), undefined);
  }
  assert.equal(await hub.access.isOpen(token, Date.now() + 181 * 86400000), false);
  assert.deepEqual(await hub.admin('count', { team: 'bm:9' }, token), { recipients: 1 });
  assert.deepEqual(await hub.admin('count', { competition: 'a1f' }, token), { recipients: 0 });
  assert.deepEqual(await hub.admin('test', { title: 'Prova', body: 'Testo' }, token), { recipients: 1 });
  const evening = Date.parse('2026-12-31T14:00:00Z');
  await hub.broadcast({ title: 'Vero', body: 'Testo', team: 'bm:9', audience: 'Rione Terra' }, evening);
  const state = await hub.admin('state', {}, token);
  assert.deepEqual([state.alerts.devices, state.alerts.news], [2, 1]);
  assert.deepEqual(state.history.map(item => ({ ...item })), [{ created: evening, title: 'Vero', body: 'Testo', audience: 'Rione Terra', recipients: 1 }]);
  await hub.admin('logout', {}, token);
  assert.equal(await hub.admin('state', {}, token), undefined);
});

test('protects the page from other websites', async () => {
  const send = headers => worker.fetch(new Request('https://push.example/admin/send', { method: 'POST', headers, body: '{}' }), {});
  assert.equal((await send({ Origin: 'https://example.com' })).status, 403);
  assert.equal((await send({})).status, 403);
  const page = await worker.fetch(new Request('https://push.example/invia'), {});
  assert.equal(page.status, 200);
  assert.match(page.headers.get('Content-Security-Policy'), /frame-ancestors 'none'/);
  assert.doesNotMatch(page.headers.get('Content-Security-Policy'), /unsafe/);
});

test('refuses unsafe or old links', async () => {
  const { readPendingLink } = await import('../src/notice-link.ts');
  assert.equal(readPendingLink({ url: 'https://example.com/', title: 'x', created: 0 }, 1).title, 'x');
  assert.equal(readPendingLink({ url: 'https://example.com/', title: 'x', created: 0 }, 86400001), null);
  assert.equal(readPendingLink({ url: 'javascript:alert(1)', title: 'x', created: 0 }, 1), null);
});

test('lets the phone itself open the requested match', async () => {
  const { pushMessage, APP } = await import('../workers/push/message.js');
  const { linkFromAddress, requestedMatchId } = await import('../src/notice-link.ts');
  const match = pushMessage({ title: 'T', body: 'B', tag: 'x', url: `${APP}?gara=a%2Fb` });
  assert.equal(match.web_push, 8030);
  assert.equal(requestedMatchId(match.notification.navigate, APP), 'a/b');
  assert.equal(pushMessage({ title: 'T', body: 'B', url: '?gara=1' }).notification.navigate, `${APP}?gara=1`);
  assert.equal(pushMessage({ title: 'T', body: 'B' }).notification.navigate, APP);
  const outside = pushMessage({ title: 'T', body: 'B', url: 'https://www.volleycloud.it/a?b=1&c=2' }).notification.navigate;
  assert.equal(linkFromAddress(outside).url, 'https://www.volleycloud.it/a?b=1&c=2');
  assert.equal(linkFromAddress(`${APP}?link=javascript:alert(1)`), null);
  assert.equal(linkFromAddress(APP), null);
});
