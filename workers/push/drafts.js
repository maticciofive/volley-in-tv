import { readNotice } from './notice.js';

const MAX_DRAFTS = 100;

/** Messaggi pronti, senza data: restano qui anche dopo l'invio, così si possono riusare. */
export class Drafts {
  constructor(hub) {
    this.hub = hub;
    hub.sql.exec('CREATE TABLE IF NOT EXISTS drafts (id INTEGER PRIMARY KEY AUTOINCREMENT, updated INTEGER NOT NULL, notice TEXT NOT NULL)');
  }

  save(value, now = Date.now()) {
    const notice = JSON.stringify(readNotice({ ...value, device: undefined }, { draft: true }));
    if (value.id !== undefined) {
      this.find(value.id);
      this.hub.sql.exec('UPDATE drafts SET notice = ?, updated = ? WHERE id = ?', notice, now, value.id);
      return;
    }
    if (this.hub.rows('SELECT COUNT(*) AS total FROM drafts')[0].total >= MAX_DRAFTS) throw new Error('Troppi messaggi pronti: eliminane qualcuno');
    this.hub.sql.exec('INSERT INTO drafts (updated, notice) VALUES (?, ?)', now, notice);
  }

  find(id) {
    if (!Number.isInteger(id) || !this.hub.rows('SELECT id FROM drafts WHERE id = ?', id).length) throw new Error('Questo messaggio non c\'è più');
  }

  remove(id) {
    this.find(id);
    this.hub.sql.exec('DELETE FROM drafts WHERE id = ?', id);
  }

  list() {
    return this.hub.rows('SELECT id, notice FROM drafts ORDER BY updated DESC, id DESC').map(row => ({ id: row.id, ...JSON.parse(row.notice) }));
  }
}
