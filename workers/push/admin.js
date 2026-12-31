import { toBase64Url } from './web-push.js';

const CODE_MINUTES = 10;
const CODE_ATTEMPTS = 5;
export const SESSION_DAYS = 180;

async function hash(text) {
  return toBase64Url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

/** Accesso alla pagina di invio: codice monouso sul telefono indicato dal modulo GitHub, poi sessione nel browser. */
export class AdminAccess {
  constructor(hub) {
    this.hub = hub;
    hub.sql.exec(`CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER NOT NULL)`);
  }

  async requestCode(device, page = 'https://volley-in-tv-push.reportvolley.workers.dev/invia', now = Date.now()) {
    if (typeof device !== 'string' || !/^[0-9A-F]{10}$/.test(device)) throw new Error('Codice del telefono non valido');
    const endpoint = await this.hub.findDevice(device);
    if (!endpoint) throw new Error('Nessun telefono con questo codice: controllalo nell\'app, aprendo «Avvisi»');
    const [number] = crypto.getRandomValues(new Uint32Array(1));
    const code = String(number % 100000000).padStart(8, '0');
    this.hub.saveSetting('login', { code: await hash(code), device, expires: now + CODE_MINUTES * 60000, attempts: 0 });
    await this.hub.enqueue(endpoint, { title: `Codice di accesso: ${code.slice(0, 4)} ${code.slice(4)}`, tag: 'accesso', url: `${page}#codice=${code}`,
      body: `Tocca per aprire la pagina con il codice già inserito. Vale ${CODE_MINUTES} minuti. Se non l'hai chiesto tu, ignoralo.` }, CODE_MINUTES * 60, now);
  }

  async login(code, now = Date.now()) {
    const login = this.hub.setting('login');
    if (!login || login.expires < now) throw new Error('Codice scaduto o non richiesto: chiedine uno nuovo');
    if (login.attempts >= CODE_ATTEMPTS) throw new Error('Troppi tentativi: chiedi un codice nuovo');
    // Il tentativo si conta prima della verifica, così le richieste contemporanee non lo aggirano.
    this.hub.saveSetting('login', { ...login, attempts: login.attempts + 1 });
    if (await hash(String(code ?? '').replace(/\D/g, '')) !== login.code) throw new Error('Codice non corretto');
    if (this.hub.setting('login')?.code !== login.code) throw new Error('Codice già usato');
    this.hub.saveSetting('login', null);
    this.hub.saveSetting('adminDevice', login.device);
    const token = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
    this.hub.sql.exec('DELETE FROM sessions WHERE expires < ?', now);
    this.hub.sql.exec('INSERT INTO sessions (token, expires) VALUES (?, ?)', await hash(token), now + SESSION_DAYS * 86400000);
    return token;
  }

  async isOpen(token, now = Date.now()) {
    if (typeof token !== 'string' || !token) return false;
    return this.hub.rows('SELECT 1 AS found FROM sessions WHERE token = ? AND expires > ?', await hash(token), now).length > 0;
  }

  async logout(token) {
    this.hub.sql.exec('DELETE FROM sessions WHERE token = ?', await hash(String(token)));
  }

  state() {
    const events = this.hub.rows('SELECT events FROM subscriptions').map(row => JSON.parse(row.events));
    return {
      devices: events.length,
      news: events.filter(kinds => kinds.includes('news')).length,
      history: this.hub.rows('SELECT created, title, body, audience, recipients FROM broadcasts ORDER BY created DESC LIMIT 20'),
    };
  }
}

