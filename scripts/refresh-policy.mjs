export const BACKUP_SCHEDULE = '17 9,21 * * *';
export const INTERVAL_SCHEDULE = '*/15 * * * *';
export const CALENDAR_RETRY_COOLDOWN_MS = 60 * 60 * 1000;

export function shouldRefreshFeed(schedule, generatedAt, now, lastCalendarAttemptAt) {
  if (schedule !== BACKUP_SCHEDULE && schedule !== INTERVAL_SCHEDULE) return true;
  if (typeof generatedAt !== 'string') return true;
  const age = now - Date.parse(generatedAt);
  if (!Number.isFinite(age) || age < 0 || age > CALENDAR_RETRY_COOLDOWN_MS) {
    const lastAttempt = typeof lastCalendarAttemptAt === 'string'
      ? Date.parse(lastCalendarAttemptAt) : Number.NaN;
    const sinceLastAttempt = now - lastAttempt;
    return !Number.isFinite(sinceLastAttempt) || sinceLastAttempt < 0 ||
      sinceLastAttempt >= CALENDAR_RETRY_COOLDOWN_MS;
  }
  return false;
}

/** Ricerche YouTube complete: al massimo ogni 6 ore, con un margine per i giri automatici. */
const YOUTUBE_CHECK_INTERVAL = (6 * 60 - 10) * 60 * 1000;

export function youtubeCheckDue(updatedAt, now) {
  return !Number.isFinite(updatedAt) || updatedAt > now || now - updatedAt >= YOUTUBE_CHECK_INTERVAL;
}
