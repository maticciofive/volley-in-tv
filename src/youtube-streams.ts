export interface YoutubeVideo {
  id: string;
  checkedAt: string;
}

export interface YoutubeLiveStatus {
  checkedAt: string;
  ids: Set<string>;
}

export function isYoutubeVideo(value: unknown): value is YoutubeVideo {
  if (!value || typeof value !== 'object' || !('id' in value) || !('checkedAt' in value)) return false;
  return typeof value.id === 'string' && /^[\w-]{11}$/.test(value.id) &&
    typeof value.checkedAt === 'string' && Number.isFinite(Date.parse(value.checkedAt));
}

export function currentYoutubeVideo(video: YoutubeVideo | undefined, now: number): YoutubeVideo | undefined {
  if (!video || !isYoutubeVideo(video)) return undefined;
  const age = now - Date.parse(video.checkedAt);
  return age >= 0 && age <= 24 * 60 * 60 * 1000 ? video : undefined;
}

export function isYoutubeLive(video: YoutubeVideo, status: YoutubeLiveStatus | undefined, now: number): boolean {
  if (!status) return false;
  const age = now - Date.parse(status.checkedAt);
  return age >= 0 && age <= 5 * 60 * 1000 && status.ids.has(video.id);
}

export function isYoutubeLabel(label: string): boolean {
  return ['youtube', 'youtube lvf', 'youtube legavolley'].includes(label.trim().toLowerCase());
}
