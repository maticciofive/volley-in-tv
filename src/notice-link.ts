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

/** Richiesta contenuta nell'indirizzo con cui il telefono apre l'app dopo il tocco di un avviso. */
export function linkFromAddress(address: string, now = Date.now()): PendingLink | null {
  const url = new URL(address).searchParams.get('link');
  return url ? readPendingLink({ url, title: 'Apri il link dell\'avviso', created: now }, now) : null;
}

export function requestedMatchId(address: string, app: string): string | null {
  return address.startsWith(app) ? new URL(address).searchParams.get('gara') : null;
}
