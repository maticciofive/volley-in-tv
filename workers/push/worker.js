import { EVENT_KINDS, findEvents, wantsEvent } from './events.js';
import { createVapidKeys, encryptPayload, fromBase64Url, vapidHeader } from './web-push.js';

const site = 'https://maticciofive.github.io/volley-in-tv/';
const origins = new Set(['https://maticciofive.github.io', 'https://volley-in-tv.reportvolley.workers.dev']);
// Solo i servizi di notifica dei browser: il Worker non deve poter chiamare indirizzi arbitrari.
const pushHosts = /^(?:fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|(?:[\w-]+\.)*push\.apple\.com|(?:[\w-]+\.)+notify\.windows\.com)$/;
const MAX_SUBSCRIPTIONS = 5000;
const BATCH = 40;
const MAX_ATTEMPTS = 4;

export function readSubscription(value) {
  const { subscription, teams, matches, events } = value ?? {};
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
    endpoint: url.href, p256dh, auth, teams: texts(teams, 100), matches: texts(matches, 200),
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
    this.sql.exec(`CREATE TABLE IF NOT EXISTS sent (event TEXT PRIMARY KEY, created INTEGER NOT NULL)`);
    this.sql.exec(`CREATE TABLE IF NOT EXISTS queue (id INTEGER PRIMARY KEY AUTOINCREMENT, endpoint TEXT NOT NULL,
      payload TEXT NOT NULL, expires INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, next INTEGER NOT NULL)`);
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
      endpoint, JSON.stringify(message), now + ttl * 1000, now);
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
    this.sql.exec(`INSERT OR REPLACE INTO subscriptions (endpoint, p256dh, auth, teams, matches, events, updated)
      VALUES (?, ?, ?, ?, ?, ?, ?)`, item.endpoint, item.p256dh, item.auth, JSON.stringify(item.teams),
    JSON.stringify(item.matches), JSON.stringify(item.events), now);
    if (!known) {
      await this.enqueue(item.endpoint, { title: 'Avvisi attivi', tag: 'avvisi-attivi', url: '',
        body: 'Riceverai qui gli avvisi delle squadre preferite e delle gare che segui.' }, 3600, now);
    }
  }

  async check(matches, now = new Date()) {
    const events = findEvents(matches, now);
    const known = new Set(this.rows('SELECT event FROM sent').map(row => row.event));
    const fresh = events.filter(event => !known.has(event.key));
    // Al primo avvio risultati e highlights già usciti non sono novità.
    const firstRun = !this.setting('started');
    const subscriptions = fresh.length ? this.rows('SELECT * FROM subscriptions').map(row => ({
      endpoint: row.endpoint, teams: JSON.parse(row.teams), matches: JSON.parse(row.matches), events: JSON.parse(row.events),
    })) : [];
    for (const event of fresh) {
      this.sql.exec('INSERT OR IGNORE INTO sent (event, created) VALUES (?, ?)', event.key, now.getTime());
      if (firstRun && event.kind !== 'start') continue;
      for (const subscription of subscriptions) {
        if (!wantsEvent(subscription, event)) continue;
        await this.enqueue(subscription.endpoint, { title: event.title, body: event.body, tag: event.key,
          url: `?gara=${encodeURIComponent(event.matchId)}` }, event.ttl, now.getTime());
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
      this.sql.exec('DELETE FROM subscriptions WHERE endpoint = ?', item.endpoint);
      this.sql.exec('DELETE FROM queue WHERE endpoint = ?', item.endpoint);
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
      if (pathname === '/tick') await this.tick();
      else if (pathname === '/subscribe') await this.subscribe(await request.json());
      else if (pathname === '/unsubscribe') {
        const { endpoint } = await request.json();
        this.sql.exec('DELETE FROM subscriptions WHERE endpoint = ?', String(endpoint));
        this.sql.exec('DELETE FROM queue WHERE endpoint = ?', String(endpoint));
      }
      return Response.json({ ok: true });
    } catch (error) {
      console.error(pathname, error);
      return Response.json({ error: error instanceof Error ? error.message : 'Errore' }, { status: pathname === '/tick' ? 502 : 400 });
    }
  }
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
    const reading = request.method === 'GET' && (pathname === '/key' || pathname === '/status');
    const writing = pathname === '/subscribe' || pathname === '/unsubscribe';
    if (!reading && !writing) return new Response('Non trovato', { status: 404, headers });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    let body;
    if (writing) {
      if (request.method !== 'POST' || !origins.has(origin)) return new Response('Non consentito', { status: 403, headers });
      body = await request.text();
      if (body.length > 40000) return new Response('Richiesta troppo grande', { status: 413, headers });
    }
    const response = await hub(env).fetch(`https://hub${pathname}`, { method: request.method, body });
    return new Response(response.body, { status: response.status, headers: { ...headers, 'Content-Type': 'application/json' } });
  },
  async scheduled(_event, env) {
    const response = await hub(env).fetch('https://hub/tick', { method: 'POST' });
    if (!response.ok) throw new Error(await response.text());
  },
};
