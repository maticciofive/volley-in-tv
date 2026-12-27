export const BACKUP_SCHEDULE = '17 9,21 * * *';

export function shouldRefreshFeed(schedule, generatedAt, now) {
  if (schedule !== BACKUP_SCHEDULE) return true;
  if (typeof generatedAt !== 'string') return true;
  const age = now - Date.parse(generatedAt);
  return !Number.isFinite(age) || age < 0 || age > 60 * 60 * 1000;
}
