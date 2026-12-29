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

export async function loadVerifiedFeed<T>(
  baseUrl: string,
  validate: (value: unknown) => value is T,
  branch = 'television-broadcast-of-volleyball-479ff',
): Promise<LoadedFeed<T>> {
  const base = new URL(baseUrl, window.location.href);
  const githubPagesBase = new URL(base.pathname, base.origin);
  const pagesManifest = new URL('feed-manifest.json', githubPagesBase).toString();
  const pagesFeed = new URL('matches.json', githubPagesBase).toString();
  const rawBase = `https://raw.githubusercontent.com/maticciofive/volley-in-tv/${encodeURIComponent(branch)}/public/`;
  let commitBase: string | undefined;
  try {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10000);
    try {
      const response = await fetch(
        `https://api.github.com/repos/maticciofive/volley-in-tv/commits/${encodeURIComponent(branch)}`,
        { cache: 'no-store', credentials: 'omit', signal: controller.signal, headers: { Accept: 'application/vnd.github+json' } },
      );
      if (response.ok) {
        const resolved: unknown = await response.json();
        if (resolved && typeof resolved === 'object' && 'sha' in resolved &&
            typeof resolved.sha === 'string' && /^[a-f0-9]{40}$/i.test(resolved.sha)) {
          commitBase = `https://raw.githubusercontent.com/maticciofive/volley-in-tv/${resolved.sha}/public/`;
        }
      }
    } finally {
      window.clearTimeout(timeout);
    }
  } catch {
    commitBase = undefined;
  }
  const sources = [
    { manifest: pagesManifest, feed: pagesFeed, name: 'GitHub Pages' },
    ...(commitBase ? [{
      manifest: `${commitBase}feed-manifest.json`,
      feed: `${commitBase}matches.json`,
      name: 'GitHub commit',
    }] : []),
    { manifest: `${rawBase}feed-manifest.json`, feed: `${rawBase}matches.json`, name: 'GitHub raw' },
  ];
  let lastError: unknown;
  for (const source of sources) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 15000);
      try {
        const manifestText = await fetchText(source.manifest, controller.signal);
        const manifestValue: unknown = JSON.parse(manifestText);
        if (!manifestValue || typeof manifestValue !== 'object') throw new Error('Manifesto non valido');
        const manifest = manifestValue as Partial<FeedManifest>;
        if (!manifest.revision || !/^[a-f0-9]{16}$/i.test(manifest.revision) ||
            typeof manifest.generatedAt !== 'string' || !Number.isFinite(Date.parse(manifest.generatedAt)) ||
            !Number.isInteger(manifest.matches) || manifest.matches! <= 0) {
          throw new Error('Struttura manifesto non valida');
        }
        const rawText = await fetchText(source.feed, controller.signal);
        if (rawText.length > MAX_FEED_CHARACTERS) throw new Error('Feed troppo grande');
        const revision = await sha256(rawText);
        if (revision !== manifest.revision.toLowerCase()) {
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
        await new Promise(resolve => window.setTimeout(resolve, attempt * 250));
      } finally {
        window.clearTimeout(timeout);
      }
    }
  }
  throw lastError instanceof Error ? lastError : new Error('Feed calendario non disponibile');
}
