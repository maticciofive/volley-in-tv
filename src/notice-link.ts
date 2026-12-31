export interface PendingLink {
  url: string;
  title: string;
  created: number;
}

export function readPendingLink(value: unknown, now = Date.now()): (PendingLink & { code?: string }) | null {
  if (!value || typeof value !== 'object') return null;
  const { url, title, created } = value as Partial<PendingLink>;
  if (typeof url !== 'string' || typeof title !== 'string' || typeof created !== 'number') return null;
  if (!URL.canParse(url) || new URL(url).protocol !== 'https:') return null;
  const code = /#codice=(\d{8})$/.exec(url)?.[1];
  // Il codice di accesso vale 10 minuti, una notizia resta utile per un giorno.
  if (now - created > (code ? 10 * 60_000 : 86_400_000)) return null;
  return { url, title, created, code };
}
