import { EVENT_KINDS, findEvents, findLeagueEvents, romeDateTime, wantsEvent } from './events.js';
import { AdminAccess, SESSION_DAYS } from './admin.js';
import { adminPage } from './admin-page.js';
import { Drafts } from './drafts.js';
import { verifyWorkflow } from './github-auth.js';
import { deviceCode, readAudience, readNotice, wantsNews } from './notice.js';
import { pushMessage } from './message.js';
import { Schedule } from './schedule.js';
import { Visits } from './visits.js';
import { createVapidKeys, encryptPayload, fromBase64Url, vapidHeader } from './web-push.js';

const site = 'https://maticciofive.github.io/volley-in-tv/';
const origins = new Set(['https://maticciofive.github.io', 'https://volley-in-tv.reportvolley.workers.dev']);
// Solo i servizi di notifica dei browser: il Worker non deve poter chiamare indirizzi arbitrari.
const pushHosts = /^(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[\w-]+\.)*push\.apple\.com|(?:[\w-]+\.)+notify\.windows\.com)$/;
const MAX_SUBSCRIPTIONS = 5000;
const BATCH = 40;
const MAX_ATTEMPTS = 4;

export function readSubscription(value) {
  const { subscription, teams, matches, events, leagues = [] } = value ?? {};
  const url = URL.canParse(subscription?.endpoint) ? new URL(subscription.endpoint) : undefined;
  if (!url || url.protocol !== 'https:' || url.port || !pushHosts.test(url.hostname) || url.href.length > 1000) {
    throw new Error('Servizio di notifica non riconosciuto');
  }
  const { p256dh, auth } = subscription.keys ?? {};
  if (!/^[\w-]{87}$/.test(p256dh ?? '') || !/^[\w-]{22}$/.test(auth ?? '') || fromBase64Url(p256dh)[0] !== 4) {
    throw new Error('Chiavi di notifica non valide');
  }
  const texts = (list, max) => {
    if (!Array.isArray(list) || list.length > max || !list.every(item => typeof item === 'string' && item.length > 0 && item.length <= 120)) {
      throw new Error('Selezione non valida');
    }
    return [...new Set(list)];
  };
  return {
    endpoint: url.href, p256dh, auth, teams: texts(teams, 100), matches: texts(matches, 200), leagues: texts(leagues, 60),
    events: texts(events, EVENT_KINDS.length).filter(kind => EVENT_KINDS.includes(kind)),
  };
}

/** Un solo oggetto custodisce iscrizioni, avvisi già inviati e coda di spedizione. */
export class PushHub {
  constructor(state) {
    this.storage = state.storage;
    this.sql = state.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS settings (name TEXT PRIMARY KEY, value TEXT NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS subscriptions (endpoint TEXT PRIMARY KEY, p256dh TEXT NOT NULL,
      auth TEXT NOT NULL, teams TEXT NOT NULL, matches TEXT NOT NULL, events TEXT NOT NULL, updated INTEGER NOT NULL)`);
    try {
      this.rows('SELECT leagues FROM subscriptions LIMIT 1');
    } catch {
      // Archivio creato prima dei campionati seguiti.
      this.sql.exec("ALTER TABLE subscriptions ADD COLUMN leagues TEXT NOT NULL DEFAULT '[]'");
    }
    this.sql.exec(`CREATE TABLE IF NOT EXISTS sent (event TEXT PRIMARY KEY, created INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS queue (id INTEGER PRIMARY KEY AUTOINCREMENT, endpoint TEXT NOT NULL,
      payload TEXT NOT NULL, expires INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, next INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS broadcasts (created INTEGER PRIMARY KEY, title TEXT NOT NULL, body TEXT NOT NULL,
      audience TEXT NOT NULL, recipients INTEGER NOT NULL)`);
    this.access = new AdminAccess(this);
    this.visits = new Visits(this);
    this.schedule = new Schedule(this);
    this.drafts = new Drafts(this);
  }

  rows(query, ...values) {
    return this.sql.exec(query, ...values).toArray();
  }

  setting(name) {
    const [row] = this.rows('SELECT value FROM settings WHERE name = ?', name);
    return row && JSON.parse(row.value);
  }

  saveSetting(name, value) {
    this.sql.exec('INSERT OR REPLACE INTO settings (name, value) VALUES (?, ?)', name, JSON.stringify(value));
  }

  /** Le chiavi nascono qui alla prima richiesta e non lasciano mai l'archivio. */
  async vapid() {
    const saved = this.setting('vapid');
    if (saved) return saved;
    const created = await createVapidKeys();
    const concurrent = this.setting('vapid');
    if (concurrent) return concurrent;
    this.saveSetting('vapid', created);
    return created;
  }

  async enqueue(endpoint, message, ttl, now) {
    this.sql.exec('INSERT INTO queue (endpoint, payload, expires, next) VALUES (?, ?, ?, ?)',
      endpoint, JSON.stringify(pushMessage(message)), now + ttl * 1000, now);
    const alarm = await this.storage.getAlarm();
    if (alarm === null || alarm > now) await this.storage.setAlarm(now);
  }

  async subscribe(value) {
    const item = readSubscription(value);
    const now = Date.now();
    const known = this.rows('SELECT 1 AS found FROM subscriptions WHERE endpoint = ?', item.endpoint).length > 0;
    if (!known && this.rows('SELECT COUNT(*) AS total FROM subscriptions')[0].total >= MAX_SUBSCRIPTIONS) {
      throw new Error('Numero massimo di iscrizioni raggiunto');
    }
    this.sql.exec(`INSERT OR REPLACE INTO subscriptions (endpoint, p256dh, auth, teams, matches, events, updated, leagues)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`, item.endpoint, item.p256dh, item.auth, JSON.stringify(item.teams),
    JSON.stringify(item.matches), JSON.stringify(item.events), now, JSON.stringify(item.leagues));
    if (!known) {
      this.visits.increase('alerts-on', romeDateTime(new Date(now)).slice(0, 10));
      await this.enqueue(item.endpoint, { title: 'Avvisi attivi', tag: 'avvisi-attivi', url: '',
        body: 'Riceverai qui gli avvisi delle squadre, dei campionati e delle gare che segui.' }, 3600, now);
    }
  }

  unsubscribe(endpoint) {
    if (this.rows('SELECT 1 AS found FROM subscriptions WHERE endpoint = ?', endpoint).length) {
      this.visits.increase('alerts-off', romeDateTime(new Date()).slice(0, 10));
    }
    this.sql.exec('DELETE FROM subscriptions WHERE endpoint = ?', endpoint);
    this.sql.exec('DELETE FROM queue WHERE endpoint = ?', endpoint);
  }

  async findDevice(device) {
    for (const { endpoint } of this.rows('SELECT endpoint FROM subscriptions')) {
      if (await deviceCode(endpoint) === device) return endpoint;
    }
    return undefined;
  }

  newsRecipients(audience) {
    return this.rows('SELECT endpoint, teams, events, leagues FROM subscriptions').filter(row => wantsNews(row, audience))
      .map(row => row.endpoint);
  }

  /** Messaggio scritto a mano: a un telefono di prova, oppure a chi ha scelto le notizie. */
  async broadcast(value, now = Date.now(), { planned = false } = {}) {
    const notice = readNotice(value);
    let recipients;
    if (notice.device) {
      const endpoint = await this.findDevice(notice.device);
      if (!endpoint) throw new Error('Nessun telefono con questo codice: controllalo nell\'app, aprendo «Avvisi»');
      recipients = [endpoint];
    } else {
      const hour = Number(romeDateTime(new Date(now)).slice(11, 13));
      if (hour < 9 || hour >= 22) throw new Error('Gli avvisi a tutti partono solo tra le 9 e le 22');
      recipients = this.newsRecipients(notice);
      const repeated = `news:${notice.title}:${notice.body}`;
      // Lo stesso messaggio in più date del calendario è voluto.
      if (!planned && this.rows('SELECT 1 AS found FROM sent WHERE event = ?', repeated).length) throw new Error('Avviso già inviato: cambia titolo o testo');
      if (!recipients.length) throw new Error('Nessuno ha ancora scelto queste notizie: non è partito nulla');
      this.sql.exec('INSERT OR REPLACE INTO sent (event, created) VALUES (?, ?)', repeated, now);
      this.sql.exec('INSERT OR REPLACE INTO broadcasts (created, title, body, audience, recipients) VALUES (?, ?, ?, ?, ?)',
        now, notice.title, notice.body, notice.audience || notice.team || notice.competition || 'Tutti', recipients.length);
    }
    for (const endpoint of recipients) {
      await this.enqueue(endpoint, { title: notice.title, body: notice.body, url: notice.url, tag: `news:${now}` }, 43200, now);
    }
    return recipients.length;
  }

  /** Richieste della pagina di invio, già limitate alla stessa origine. */
  async admin(action, value, token) {
    if (action === 'start') return this.access.start(token);
    if (!await this.access.isOpen(token)) return undefined;
    const today = romeDateTime(new Date()).slice(0, 10);
    if (action === 'state') return { ...this.access.state(today), schedule: this.schedule.state(), drafts: this.drafts.list(), visits: this.visits.summary(today) };
    if (action === 'numbers') return this.access.numbers(today);
    if (action === 'count') return { recipients: this.newsRecipients(readAudience(value)).length };
    if (action === 'send') return { recipients: await this.broadcast({ ...value, device: undefined }) };
    if (action === 'test') {
      const device = value.device ?? this.setting('adminDevice');
      if (typeof device !== 'string') throw new Error('Nessun telefono di prova: scrivi il suo codice');
      const recipients = await this.broadcast({ ...value, device });
      this.saveSetting('adminDevice', device);
      return { recipients };
    }
    if (action === 'schedule') return { planned: this.schedule.add(value) };
    if (action === 'draft') {
      this.drafts.save(value);
      return { ok: true };
    }
    if (action === 'undraft') {
      this.drafts.remove(value.id);
      return { ok: true };
    }
    if (action === 'cancel') {
      this.schedule.cancel(value.id);
      return { ok: true };
    }
    if (action === 'logout') {
      await this.access.logout(token);
      return { ok: true };
    }
    throw new Error('Richiesta non riconosciuta');
  }

  async check(matches, now = new Date()) {
    const events = [...findEvents(matches, now), ...findLeagueEvents(matches, now)];
    const known = new Set(this.rows('SELECT event FROM sent').map(row => row.event));
    const fresh = events.filter(event => !known.has(event.key));
    // Al primo avvio risultati e highlights già usciti non sono novità.
    const firstRun = !this.setting('started');
    const subscriptions = fresh.length ? this.rows('SELECT * FROM subscriptions').map(row => ({
      endpoint: row.endpoint, teams: JSON.parse(row.teams), matches: JSON.parse(row.matches), events: JSON.parse(row.events),
      leagues: JSON.parse(row.leagues),
    })) : [];
    for (const event of fresh) {
      this.sql.exec('INSERT OR IGNORE INTO sent (event, created) VALUES (?, ?)', event.key, now.getTime());
      if (firstRun && event.kind !== 'start') continue;
      for (const subscription of subscriptions) {
        if (!wantsEvent(subscription, event)) continue;
        await this.enqueue(subscription.endpoint, { title: event.title, body: event.body, tag: event.key,
          url: event.url ?? `?gara=${encodeURIComponent(event.matchId)}` }, event.ttl, now.getTime());
      }
    }
    if (firstRun) this.saveSetting('started', true);
    this.sql.exec('DELETE FROM sent WHERE created < ?', now.getTime() - 30 * 86400000);
  }

  async deliver(item, vapid) {
    const [subscription] = this.rows('SELECT p256dh, auth FROM subscriptions WHERE endpoint = ?', item.endpoint);
    const remove = () => this.sql.exec('DELETE FROM queue WHERE id = ?', item.id);
    const ttl = Math.floor((item.expires - Date.now()) / 1000);
    if (!subscription || ttl <= 0 || item.attempts >= MAX_ATTEMPTS) return remove();
    let status = 0;
    try {
      const response = await fetch(item.endpoint, {
        method: 'POST',
        redirect: 'manual',
        headers: {
          Authorization: await vapidHeader(item.endpoint, vapid, site),
          'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(ttl), Urgency: 'high',
        },
        body: await encryptPayload(item.payload, subscription),
        signal: AbortSignal.timeout(10000),
      });
      status = response.status;
      if (!response.ok) console.warn(`Avviso rifiutato da ${new URL(item.endpoint).hostname}: HTTP ${status} ${(await response.text()).slice(0, 200)}`);
      else await response.body?.cancel();
    } catch (error) {
      console.warn(`Avviso non consegnato a ${new URL(item.endpoint).hostname}:`, String(error));
    }
    if (status === 404 || status === 410) {
      this.unsubscribe(item.endpoint);
    } else if (status === 0 || status === 429 || status >= 500) {
      this.sql.exec('UPDATE queue SET attempts = attempts + 1, next = ? WHERE id = ?',
        Date.now() + 30000 * 2 ** item.attempts, item.id);
    } else {
      remove();
    }
  }

  async alarm() {
    const vapid = await this.vapid();
    const items = this.rows('SELECT * FROM queue WHERE next <= ? ORDER BY next, id LIMIT ?', Date.now(), BATCH);
    await Promise.all(items.map(item => this.deliver(item, vapid)));
    const [{ next }] = this.rows('SELECT MIN(next) AS next FROM queue');
    if (next !== null) await this.storage.setAlarm(Math.max(next, Date.now() + 1000));
  }

  async tick() {
    // Prima il calendario: non dipende dall'elenco delle gare.
    await this.schedule.sendDue();
    const response = await fetch(`${site}notify.json?t=${Math.floor(Date.now() / 60000)}`, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`Elenco gare non disponibile: HTTP ${response.status}`);
    const { matches } = await response.json();
    if (!Array.isArray(matches)) throw new Error('Elenco gare non valido');
    await this.check(matches);
    this.saveSetting('checkedAt', new Date().toISOString());
  }

  async fetch(request) {
    const { pathname } = new URL(request.url);
    try {
      if (pathname === '/key') return Response.json({ publicKey: (await this.vapid()).publicKey });
      if (pathname === '/status') return Response.json({ checkedAt: this.setting('checkedAt') ?? null });
      if (pathname === '/broadcast') {
        const { id, notice, access } = await request.json();
        if (this.rows('SELECT 1 AS found FROM sent WHERE event = ?', `id:${id}`).length) throw new Error('Richiesta già usata');
        this.sql.exec('INSERT INTO sent (event, created) VALUES (?, ?)', `id:${id}`, Date.now());
        if (access) {
          this.access.approve(notice.code);
          return Response.json({ recipients: 1 });
        }
        return Response.json({ recipients: await this.broadcast(notice) });
      }
      if (pathname === '/visit') {
        this.visits.add(await request.json(), romeDateTime(new Date()).slice(0, 10));
        return Response.json({ ok: true });
      }
      if (pathname.startsWith('/admin/')) {
        const { value, token } = await request.json();
        const result = await this.admin(pathname.slice(7), value, token);
        return result ? Response.json(result) : Response.json({ error: 'Accesso scaduto: entra di nuovo' }, { status: 401 });
      }
      if (pathname === '/tick') await this.tick();
      else if (pathname === '/subscribe') await this.subscribe(await request.json());
      else if (pathname === '/unsubscribe') {
        const { endpoint } = await request.json();
        this.unsubscribe(String(endpoint));
      }
      return Response.json({ ok: true });
    } catch (error) {
      console.error(pathname, error);
      return Response.json({ error: error instanceof Error ? error.message : 'Errore' }, { status: pathname === '/tick' ? 502 : 400 });
    }
  }
}

const cookieName = '__Host-sessione';

async function handleAdmin(request, env, pathname) {
  // Stessa origine e metodo POST: un altro sito non può usare la sessione aperta nel browser.
  if (request.method !== 'POST' || request.headers.get('Origin') !== new URL(request.url).origin) {
    return Response.json({ error: 'Non consentito' }, { status: 403 });
  }
  const text = await request.text();
  if (text.length > 4000) return Response.json({ error: 'Richiesta troppo grande' }, { status: 413 });
  let value;
  try {
    value = JSON.parse(text || '{}');
  } catch {
    return Response.json({ error: 'Richiesta non valida' }, { status: 400 });
  }
  const token = (request.headers.get('Cookie') ?? '').split(/;\s*/).find(item => item.startsWith(`${cookieName}=`))?.slice(cookieName.length + 1);
  const response = await hub(env).fetch(`https://hub${pathname}`, { method: 'POST', body: JSON.stringify({ value: value ?? {}, token }) });
  const result = await response.json();
  const headers = { 'Cache-Control': 'no-store' };
  if (response.ok && pathname === '/admin/start') {
    const { token: secret, ...visible } = result;
    if (secret) headers['Set-Cookie'] = `${cookieName}=${secret}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=${SESSION_DAYS * 86400}`;
    return Response.json(visible, { headers });
  }
  if (response.ok && pathname === '/admin/logout') headers['Set-Cookie'] = `${cookieName}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0`;
  return Response.json(result, { status: response.status, headers });
}

const hub = env => env.HUB.get(env.HUB.idFromName('principale'));

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const origin = request.headers.get('Origin');
    const headers = {
      ...(origins.has(origin) && { 'Access-Control-Allow-Origin': origin }),
      'Access-Control-Allow-Headers': 'Content-Type', 'Cache-Control': 'no-store', Vary: 'Origin', 'X-Content-Type-Options': 'nosniff',
    };
    if (pathname === '/invia' && request.method === 'GET') return adminPage();
    if (pathname.startsWith('/admin/')) return handleAdmin(request, env, pathname);
    if ((pathname === '/broadcast' || pathname === '/access') && request.method === 'POST') {
      const access = pathname === '/access';
      let id;
      try {
        id = await verifyWorkflow(request.headers.get('Authorization')?.replace(/^Bearer /, ''),
          { workflow: access ? 'accesso.yml' : 'avviso.yml' });
      } catch (error) {
        console.warn('Invio rifiutato:', String(error));
        return Response.json({ error: 'Invio non autorizzato' }, { status: 403 });
      }
      const text = await request.text();
      if (text.length > 4000) return Response.json({ error: 'Richiesta troppo grande' }, { status: 413 });
      let notice;
      try {
        notice = JSON.parse(text);
      } catch {
        return Response.json({ error: 'Richiesta non valida' }, { status: 400 });
      }
      return hub(env).fetch('https://hub/broadcast', { method: 'POST', body: JSON.stringify({ id, notice: notice ?? {}, access }) });
    }
    const reading = request.method === 'GET' && (pathname === '/key' || pathname === '/status');
    const writing = pathname === '/subscribe' || pathname === '/unsubscribe' || pathname === '/visit';
    if (!reading && !writing) return new Response('Non trovato', { status: 404, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    let body;
    if (writing) {
      if (request.method !== 'POST' || !origins.has(origin)) return new Response('Non consentito', { status: 403, headers });
      body = await request.text();
      if (body.length > (pathname === '/visit' ? 300 : 40000)) return new Response('Richiesta troppo grande', { status: 413, headers });
    }
    const response = await hub(env).fetch(`https://hub${pathname}`, { method: request.method, body });
    return new Response(response.body, { status: response.status, headers: { ...headers, 'Content-Type': 'application/json' } });
  },
  async scheduled(_event, env) {
    const response = await hub(env).fetch('https://hub/tick', { method: 'POST' });
    if (!response.ok) throw new Error(await response.text());
  },
};
