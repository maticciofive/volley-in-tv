import { getRomeDateTime } from './forecast.ts';
import { CLOCK_SKEW_MS } from './live-score.ts';

export interface YoutubeVideo {
  id: string;
  checkedAt: string;
  scheduledAt?: string;
  channelId?: string;
  source?: 'league' | 'spike';
  sourceHandle?: string;
  unavailableInItaly?: boolean;
}

export interface YoutubeLiveStatus {
  checkedAt: string;
  ids: Set<string>;
  upcoming?: Map<string, string>;
}

export interface YoutubeHighlight {
  id: string;
  channel: string;
  sourceUrl: string;
  checkedAt: string;
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) &&
    Number.isFinite(Date.parse(value));
}

export function isYoutubeVideo(value: unknown): value is YoutubeVideo {
  if (!value || typeof value !== 'object' || !('id' in value) || !('checkedAt' in value)) return false;
  return typeof value.id === 'string' && /^[\w-]{11}$/.test(value.id) &&
    typeof value.checkedAt === 'string' && Number.isFinite(Date.parse(value.checkedAt)) &&
    (!('scheduledAt' in value) || isTimestamp(value.scheduledAt)) &&
    (!('channelId' in value) || (typeof value.channelId === 'string' && /^UC[\w-]{22}$/.test(value.channelId))) &&
    (!('source' in value) || value.source === 'league' || value.source === 'spike') &&
    (!('unavailableInItaly' in value) || typeof value.unavailableInItaly === 'boolean') &&
    (!('sourceHandle' in value) || (typeof value.sourceHandle === 'string' &&
      ['SpikeVolley_TV', 'SpikeVolley_TV1', 'SpikeVolley_TV2'].includes(value.sourceHandle)));
}

export function isYoutubeHighlight(value: unknown): value is YoutubeHighlight {
  if (!value || typeof value !== 'object' ||
      !('id' in value) || !('channel' in value) || !('sourceUrl' in value) || !('checkedAt' in value)) return false;
  return typeof value.id === 'string' && /^[\w-]{11}$/.test(value.id) &&
    typeof value.channel === 'string' && value.channel.length > 0 && value.channel.length <= 100 &&
    typeof value.sourceUrl === 'string' && /^https:\/\/www\.youtube\.com\/[^?#]+$/.test(value.sourceUrl) &&
    typeof value.checkedAt === 'string' && Number.isFinite(Date.parse(value.checkedAt));
}

/** Oltre questo periodo senza verifiche il link non viene più mostrato. */
export const HIGHLIGHT_MAX_AGE = 7 * 24 * 60 * 60 * 1000;

export function currentYoutubeHighlights(items: YoutubeHighlight[] | undefined, now: number): YoutubeHighlight[] {
  return (items ?? []).filter(item => {
    if (!isYoutubeHighlight(item)) return false;
    const age = now - Date.parse(item.checkedAt);
    return age >= -CLOCK_SKEW_MS && age <= HIGHLIGHT_MAX_AGE;
  }).slice(0, 1);
}

export function readYoutubeUpcoming(value: unknown): Map<string, string> {
  if (!Array.isArray(value)) throw new Error('Dirette programmate YouTube non valide');
  const result = new Map<string, string>();
  for (const entry of value) {
    if (!entry || typeof entry !== 'object' || typeof entry.id !== 'string' ||
        !/^[\w-]{11}$/.test(entry.id) || !isTimestamp(entry.scheduledAt) || result.has(entry.id)) {
      throw new Error('Diretta programmata YouTube non valida');
    }
    result.set(entry.id, entry.scheduledAt);
  }
  return result;
}

export function currentYoutubeVideo(video: YoutubeVideo | undefined, now: number): YoutubeVideo | undefined {
  if (!video || !isYoutubeVideo(video)) return undefined;
  const age = now - Date.parse(video.checkedAt);
  return age >= 0 && age <= 24 * 60 * 60 * 1000 ? video : undefined;
}

export function isYoutubeLive(video: YoutubeVideo, status: YoutubeLiveStatus | undefined, now: number): boolean {
  if (!status) return false;
  const age = now - Date.parse(status.checkedAt);
  return age >= -CLOCK_SKEW_MS && age <= 5 * 60 * 1000 && status.ids.has(video.id);
}

export function youtubeCountdown(
  video: YoutubeVideo, status: YoutubeLiveStatus | undefined, now: number,
  fixture: { date: string; time: string },
): string | undefined {
  if (!currentYoutubeVideo(video, now) || isYoutubeLive(video, status, now)) return undefined;
  const age = status ? now - Date.parse(status.checkedAt) : NaN;
  const fresh = age >= -CLOCK_SKEW_MS && age <= 5 * 60 * 1000;
  const scheduledAt = fresh && status?.upcoming ? status.upcoming.get(video.id) : video.scheduledAt;
  if (!isTimestamp(scheduledAt)) return undefined;
  const scheduled = Date.parse(scheduledAt);
  const local = getRomeDateTime(new Date(scheduled));
  const matchTime = /^(\d{2}):(\d{2})$/.exec(fixture.time);
  if (local.slice(0, 10) !== fixture.date || !matchTime ||
      Math.abs(Number(local.slice(11, 13)) * 60 + Number(local.slice(14, 16)) -
        Number(matchTime[1]) * 60 - Number(matchTime[2])) > 240) return undefined;
  const minutes = Math.ceil((scheduled - now) / 60000);
  if (minutes <= 0) return undefined;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor(minutes % 1440 / 60);
  const remaining = minutes % 60;
  const parts = [
    ...(days ? [`${days} ${days === 1 ? 'giorno' : 'giorni'}`] : []),
    ...(hours ? [`${hours} ${hours === 1 ? 'ora' : 'ore'}`] : []),
    ...(!days && remaining ? [`${remaining} ${remaining === 1 ? 'minuto' : 'minuti'}`] : []),
  ];
  return `Live tra ${parts.join(' e ')}`;
}

export function isYoutubeLabel(label: string): boolean {
  return ['youtube', 'youtube lvf', 'youtube legavolley', 'youtube spike volley'].includes(label.trim().toLowerCase());
}
