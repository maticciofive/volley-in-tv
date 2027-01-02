import { romeDateTime } from './events.js';
import { readNotice } from './notice.js';

const MAX_TIMES = 30;
const MAX_WAITING = 200;
const MAX_DELAY = 2 * 3600000;
const KEEP = 60 * 86400000;

/** Date e orari italiani, come «2027-01-09T10:30». Il timer passa ogni 5 minuti. */
export function readTimes(times, now = new Date()) {
  if (!Array.isArray(times) || !times.length) throw new Error('Aggiungi almeno una data');
  if (times.length > MAX_TIMES) throw new Error(`Al massimo ${MAX_TIMES} date per volta`);
  const current = romeDateTime(now);
  const last = romeDateTime(new Date(now.getTime() + 366 * 86400000));
  return [...new Set(times)].map(time => {
    const date = typeof time === 'string' && /^\d{4}-\d{2}-\d{2}T([01]\d|2[0-3]):[0-5]\d$/.test(time) ? new Date(`${time}:00Z`) : undefined;
    if (!date || Number.isNaN(date.getTime()) || date.toISOString().slice(0, 16) !== time) throw new Error('Data o orario non valido');
    const label = `${time.slice(8, 10)}/${time.slice(5, 7)} alle ${time.slice(11)}`;
    if (Number(time.slice(14)) % 5) throw new Error(`${label}: scegli minuti multipli di 5`);
    if (time.slice(11) < '09:00' || time.slice(11) >= '22:00') throw new Error(`${label}: gli avvisi partono solo tra le 9 e le 22`);
    if (time <= current) throw new Error(`${label}: è già passato`);
    if (time > last) throw new Error(`${label}: al massimo un anno da oggi`);
    return time;
  }).sort();
}

/** Calendario degli avvisi programmati: ogni riga è un invio, così si può spostare o annullare da solo. */
export class Schedule {
  constructor(hub) {
    this.hub = hub;
    hub.sql.exec(`CREATE TABLE IF NOT EXISTS scheduled (id INTEGER PRIMARY KEY AUTOINCREMENT, time TEXT NOT NULL,
      notice TEXT NOT NULL, status TEXT NOT NULL, detail TEXT NOT NULL)`);
  }

  add(value, now = new Date()) {
    const notice = readNotice({ ...value, device: undefined });
    const times = readTimes(value.times, now);
    const { replaces } = value;
    if (replaces !== undefined && !this.waiting().some(item => item.id === replaces)) {
      throw new Error('Questo avviso è già partito o è stato annullato');
    }
    if (this.waiting().length + times.length > MAX_WAITING) throw new Error('Troppi avvisi in calendario: annullane qualcuno');
    if (replaces !== undefined) this.cancel(replaces);
    for (const time of times) {
      this.hub.sql.exec("INSERT INTO scheduled (time, notice, status, detail) VALUES (?, ?, 'attesa', '')", time, JSON.stringify(notice));
    }
    return times.length;
  }

  cancel(id) {
    if (!this.waiting().some(item => item.id === id)) throw new Error('Questo avviso è già partito o è stato annullato');
    this.hub.sql.exec("DELETE FROM scheduled WHERE id = ? AND status = 'attesa'", id);
  }

  waiting() {
    return this.hub.rows("SELECT id, time, notice FROM scheduled WHERE status = 'attesa' ORDER BY time, id")
      .map(row => ({ id: row.id, time: row.time, ...JSON.parse(row.notice) }));
  }

  state() {
    return {
      waiting: this.waiting(),
      skipped: this.hub.rows("SELECT time, notice, detail FROM scheduled WHERE status = 'saltato' ORDER BY time DESC LIMIT 5")
        .map(row => ({ time: row.time, title: JSON.parse(row.notice).title, detail: row.detail })),
    };
  }

  async sendDue(now = new Date()) {
    const current = romeDateTime(now);
    const oldest = romeDateTime(new Date(now.getTime() - MAX_DELAY));
    for (const [index, item] of this.waiting().filter(({ time }) => time <= current).entries()) {
      const mark = (status, detail = '') => this.hub.sql.exec('UPDATE scheduled SET status = ?, detail = ? WHERE id = ?', status, detail, item.id);
      // Si segna prima di spedire: in caso di errore meglio un avviso in meno che uno doppio.
      mark('inviato');
      if (item.time < oldest) {
        mark('saltato', 'Il servizio era fermo all\'orario previsto');
        continue;
      }
      try {
        const { id, time, ...notice } = item;
        await this.hub.broadcast({ ...notice, device: undefined }, now.getTime() + index, { planned: true });
      } catch (error) {
        console.warn('Avviso programmato non inviato:', String(error));
        mark('saltato', error instanceof Error ? error.message : 'Errore');
      }
    }
    this.hub.sql.exec("DELETE FROM scheduled WHERE status <> 'attesa' AND time < ?", romeDateTime(new Date(now.getTime() - KEEP)));
  }
}
