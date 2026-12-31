export interface PendingLink {
  url: string;
  title: string;
  created: number;
}

export function readPendingLink(value: unknown, now = Date.now()): PendingLink | null {
  if (!value || typeof value !== 'object') return null;
  const { url, title, created } = value as Partial<PendingLink>;
  if (typeof url !== 'string' || typeof title !== 'string' || typeof created !== 'number') return null;
  if (!URL.canParse(url) || new URL(url).protocol !== 'https:') return null;
  // Una notizia resta utile per un giorno.
  if (now - created > 86_400_000) return null;
  return { url, title, created };
}
