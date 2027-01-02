interface FeedManifest {
  revision: string;
  generatedAt: string;
  matches: number;
}

export const MAX_FEED_CHARACTERS = 32_000_000;

export interface LoadedFeed<T = unknown> {
  revision: string;
  data: T;
  rawText: string;
  source: string;
}

async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest)).map(byte => byte.toString(16).padStart(2, '0')).join('').slice(0, 16);
}

async function fetchText(url: string, signal: AbortSignal): Promise<string> {
  const response = await fetch(url, { cache: 'no-store', credentials: 'omit', signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  if (!/^application\/json\b|^text\/plain\b/i.test(response.headers.get('content-type') ?? 'application/json')) {
    throw new Error('Tipo di contenuto feed non valido');
  }
  return response.text();
}

async function withTimeout<T>(milliseconds: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), milliseconds);
  try {
    return await run(controller.signal);
  } finally {
    window.clearTimeout(timeout);
  }
}

async function resolveCommitBase(branch: string): Promise<string | undefined> {
  try {
    return await withTimeout(10000, async signal => {
      const response = await fetch(
        `https://api.github.com/repos/maticciofive/volley-in-tv/commits/${encodeURIComponent(branch)}`,
        { cache: 'no-store', credentials: 'omit', signal, headers: { Accept: 'application/vnd.github+json' } },
      );
      if (!response.ok) return undefined;
      const resolved: unknown = await response.json();
      return resolved && typeof resolved === 'object' && 'sha' in resolved &&
        typeof resolved.sha === 'string' && /^[a-f0-9]{40}$/i.test(resolved.sha)
        ? `https://raw.githubusercontent.com/maticciofive/volley-in-tv/${resolved.sha}/public/` : undefined;
    });
  } catch {
    return undefined;
  }
}

async function loadManifest(url: string): Promise<FeedManifest> {
  const value: unknown = JSON.parse(await withTimeout(15000, signal => fetchText(url, signal)));
  if (!value || typeof value !== 'object') throw new Error('Manifesto non valido');
  const { revision, generatedAt, matches } = value as Partial<FeedManifest>;
  if (typeof revision !== 'string' || !/^[a-f0-9]{16}$/i.test(revision) ||
      typeof generatedAt !== 'string' || !Number.isFinite(Date.parse(generatedAt)) ||
      typeof matches !== 'number' || !Number.isInteger(matches) || matches <= 0) {
    throw new Error('Struttura manifesto non valida');
  }
  return { revision: revision.toLowerCase(), generatedAt, matches };
}

/**
 * Carica il feed verificandone la revisione. Restituisce undefined, senza scaricare
 * il calendario, quando il manifesto coincide con la revisione già in cache.
 */
export async function loadVerifiedFeed<T>(
  baseUrl: string,
  validate: (value: unknown) => value is T,
  { cachedRevision, folder = '', branch = 'television-broadcast-of-volleyball-479ff' }:
    { cachedRevision?: string; folder?: string; branch?: string } = {},
): Promise<LoadedFeed<T> | undefined> {
  const base = new URL(folder, new URL(baseUrl, window.location.href));
  const full = { manifest: 'feed-manifest.json', calendar: 'matches.json' };
  const sources: {
    name: string; manifest: string; calendar: string;
    resolve: () => string | undefined | Promise<string | undefined>;
  }[] = [
    // Versione leggera generata dalla build; le altre sono il calendario completo, come riserva.
    ...(import.meta.env?.DEV ? [] : [{
      name: 'GitHub Pages leggero', manifest: 'calendar-manifest.json', calendar: 'calendar.json',
      resolve: () => new URL(base.pathname, base.origin).toString(),
    }]),
    { ...full, name: 'GitHub Pages', resolve: () => new URL(base.pathname, base.origin).toString() },
    { ...full, name: 'GitHub commit', resolve: async () => {
      const commit = await resolveCommitBase(branch);
      return commit && `${commit}${folder}`;
    } },
    {
      ...full,
      name: 'GitHub raw',
      resolve: () => `https://raw.githubusercontent.com/maticciofive/volley-in-tv/${encodeURIComponent(branch)}/public/${folder}`,
    },
  ];
  let lastError: unknown;
  for (const source of sources) {
    const sourceBase = await source.resolve();
    if (!sourceBase) continue;
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const manifest = await loadManifest(new URL(source.manifest, sourceBase).toString());
        if (manifest.revision === cachedRevision) return undefined;
        const rawText = await withTimeout(60000, signal =>
          fetchText(new URL(source.calendar, sourceBase).toString(), signal));
        if (rawText.length > MAX_FEED_CHARACTERS) throw new Error('Feed troppo grande');
        const revision = await sha256(rawText);
        if (revision !== manifest.revision) {
          throw new Error('Revisioni feed e manifesto non coincidono');
        }
        const data: unknown = JSON.parse(rawText);
        if (!validate(data)) throw new Error('Feed calendario non valido');
        if (typeof data === 'object' && data !== null && 'matches' in data &&
            Array.isArray(data.matches) && data.matches.length !== manifest.matches) {
          throw new Error('Conteggio gare incoerente');
        }
        return { revision, data, rawText, source: source.name };
      } catch (error) {
        lastError = error;
        if (error instanceof Error && error.message === 'HTTP 404') break;
        await new Promise(resolve => window.setTimeout(resolve, attempt * 250));
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Feed calendario non disponibile');
}
