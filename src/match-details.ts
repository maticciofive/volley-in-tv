export function getOfficialMatchDetailUrl(value: string | undefined): string | undefined {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return undefined;
    if (url.hostname === 'www.legavolleyfemminile.it' && /^\/match-center\/\d+\/?$/.test(url.pathname)) return url.href;
    if (url.hostname === 'ww2.legavolley.it' && /^\/Tabellino(?:Gara)?\.asp$/i.test(url.pathname) &&
        /^\d+$/.test(url.searchParams.get('IdGara') ?? '')) return url.href;
    if (url.hostname === 'www.legavolley.it' && /^\/match\/\d+\/?$/.test(url.pathname)) return url.href;
    return undefined;
  } catch {
    return undefined;
  }
}
