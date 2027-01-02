import { toBase64Url } from './web-push.js';

const REQUEST_MINUTES = 15;
const MAX_REQUESTS = 500;
// Senza 0/O e 1/I, facili da confondere.
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const SESSION_DAYS = 180;

async function hash(text) {
  return toBase64Url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
}

/**
 * Accesso alla pagina di invio. Il browser riceve un segreto (cookie) e mostra un codice breve:
 * si apre solo quando quel codice è approvato dal modulo GitHub. Il codice da solo non dà accesso.
 */
export class AdminAccess {
  constructor(hub) {
    this.hub = hub;
    hub.sql.exec('DROP TABLE IF EXISTS sessions');
    hub.sql.exec(`CREATE TABLE IF NOT EXISTS access (token TEXT PRIMARY KEY, code TEXT, expires INTEGER NOT NULL)`);
  }

  /** Stato di questo browser: già aperto, in attesa, oppure nuovo codice. */
  async start(token, now = Date.now()) {
    this.hub.sql.exec('DELETE FROM access WHERE expires <= ?', now);
    const [current] = typeof token === 'string' && token
      ? this.hub.rows('SELECT code FROM access WHERE token = ?', await hash(token)) : [];
    if (current) return current.code ? { code: current.code } : { open: true };
    this.hub.sql.exec(`DELETE FROM access WHERE code IS NOT NULL AND token NOT IN
      (SELECT token FROM access WHERE code IS NOT NULL ORDER BY expires DESC LIMIT ?)`, MAX_REQUESTS - 1);
    const code = [...crypto.getRandomValues(new Uint8Array(8))].map(byte => LETTERS[byte % 32]).join('');
    const secret = toBase64Url(crypto.getRandomValues(new Uint8Array(32)));
    this.hub.sql.exec('INSERT INTO access (token, code, expires) VALUES (?, ?, ?)', await hash(secret), code, now + REQUEST_MINUTES * 60000);
    return { code, token: secret };
  }

  /** Chiamato solo dal modulo GitHub, dopo la verifica della sua identità firmata. */
  approve(value, now = Date.now()) {
    const code = String(value ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    const found = code.length === 8 ? this.hub.rows('SELECT token FROM access WHERE code = ? AND expires > ?', code, now) : [];
    if (found.length !== 1) throw new Error('Codice non trovato o scaduto: copia quello che vedi ora nella pagina');
    this.hub.sql.exec('UPDATE access SET code = NULL, expires = ? WHERE token = ?', now + SESSION_DAYS * 86400000, found[0].token);
  }

  async isOpen(token, now = Date.now()) {
    if (typeof token !== 'string' || !token) return false;
    return this.hub.rows('SELECT 1 AS found FROM access WHERE token = ? AND code IS NULL AND expires > ?', await hash(token), now).length > 0;
  }

  async logout(token) {
    this.hub.sql.exec('DELETE FROM access WHERE token = ?', await hash(String(token)));
  }

  /** Quanti hanno gli avvisi attivi adesso. */
  numbers(today) {
    const events = this.hub.rows('SELECT events FROM subscriptions').map(row => JSON.parse(row.events));
    return {
      devices: events.length,
      news: events.filter(kinds => kinds.includes('news')).length,
      ...this.hub.visits.alerts(today),
    };
  }

  state(today) {
    return {
      alerts: this.numbers(today),
      history: this.hub.rows('SELECT created, title, body, audience, recipients FROM broadcasts ORDER BY created DESC LIMIT 20'),
    };
  }
}

