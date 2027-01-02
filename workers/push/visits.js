const DAY = 86400000;
const KEEP_DAYS = 400;
const MAX_TEAMS_PER_DAY = 500;

const shift = (day, days) => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY).toISOString().slice(0, 10);
const monday = day => shift(day, -((new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7));

/**
 * Conteggio delle visite: solo somme per giorno. Il dispositivo dice se è la sua prima apertura del giorno
 * o della settimana; non invia identificativi, e qui non si salvano indirizzi IP né dati del browser.
 */
export class Visits {
  constructor(hub) {
    this.hub = hub;
    hub.sql.exec('CREATE TABLE IF NOT EXISTS visits (day TEXT NOT NULL, metric TEXT NOT NULL, count INTEGER NOT NULL, PRIMARY KEY (day, metric))');
  }

  add(value, today) {
    const { visit, team } = value ?? {};
    const metrics = [];
    if (visit !== undefined) {
      if (!visit || typeof visit !== 'object') throw new Error('Visita non valida');
      metrics.push('day');
      if (visit.week === true) {
        metrics.push('week', visit.returning === true ? 'returning' : 'new');
        if (visit.installed === true) metrics.push('installed');
      }
    }
    if (team !== undefined) {
      if (typeof team !== 'string' || !/^[a-z0-9]{2,12}-[\w-]{1,40}$/.test(team)) throw new Error('Squadra non valida');
      const [{ total }] = this.hub.rows("SELECT COUNT(*) AS total FROM visits WHERE day = ? AND metric LIKE 'team:%' AND metric <> ?", today, `team:${team}`);
      if (total < MAX_TEAMS_PER_DAY) metrics.push(`team:${team}`);
    }
    for (const metric of metrics) this.increase(metric, today);
    this.hub.sql.exec('DELETE FROM visits WHERE day < ?', shift(today, -KEEP_DAYS));
  }

  increase(metric, today) {
    this.hub.sql.exec('INSERT INTO visits (day, metric, count) VALUES (?, ?, 1) ON CONFLICT (day, metric) DO UPDATE SET count = count + 1', today, metric);
  }

  /** Attivazioni e disattivazioni degli avvisi: somme per giorno, come le visite. */
  alerts(today) {
    const rows = this.hub.rows("SELECT day, metric, count FROM visits WHERE day > ? AND metric IN ('alerts-on', 'alerts-off')", shift(today, -7));
    const sum = (metric, from) => rows.filter(row => row.metric === metric && row.day >= from).reduce((total, row) => total + row.count, 0);
    return { today: sum('alerts-on', today), week: sum('alerts-on', ''), left: sum('alerts-off', '') };
  }

  summary(today) {
    const firstWeek = shift(monday(today), -35);
    const rows = this.hub.rows("SELECT day, metric, count FROM visits WHERE day >= ? AND metric NOT LIKE 'team:%'", firstWeek);
    const sum = (metric, from, to) => rows.filter(row => row.metric === metric && row.day >= from && row.day <= to)
      .reduce((total, row) => total + row.count, 0);
    return {
      days: Array.from({ length: 14 }, (_, index) => shift(today, index - 13)).map(day => ({ day, people: sum('day', day, day) })),
      weeks: Array.from({ length: 6 }, (_, index) => shift(monday(today), -7 * index)).map(start => {
        const end = shift(start, 6);
        return { start, people: sum('week', start, end), returning: sum('returning', start, end), installed: sum('installed', start, end) };
      }),
      teams: this.hub.rows(`SELECT metric, SUM(count) AS opened FROM visits WHERE day > ? AND metric LIKE 'team:%'
        GROUP BY metric ORDER BY opened DESC, metric LIMIT 10`, shift(today, -30)).map(row => ({ team: row.metric.slice(5), opened: row.opened })),
    };
  }
}
