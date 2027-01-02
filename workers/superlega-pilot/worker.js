const sourceUrl = 'https://www.legavolley.it/livescore/';

async function inspectSource(source) {
  const found = { liveScore: false, superlega: false, finishedMatches: 0 };
  const rewriter = new HTMLRewriter()
    .on('[data-lvsa-livescore]', { element() { found.liveScore = true; } })
    .on('section#serie_1', { element() { found.superlega = true; } })
    .on('section#serie_1 li.livescore-riga.stato-finita', { element() { found.finishedMatches++; } });
  const body = rewriter.transform(source).body;
  if (!body) throw new Error('Risposta della fonte senza contenuto');
  let bytes = 0;
  await body.pipeTo(new WritableStream({
    write(chunk) {
      bytes += chunk.byteLength;
      if (bytes > 2_000_000) throw new Error('Risposta della fonte troppo grande');
    },
  }));
  return found;
}

export default {
  async fetch(request) {
    if (request.method !== 'GET') return new Response('Metodo non consentito', { status: 405 });
    if (new URL(request.url).pathname !== '/status') return new Response('Non trovato', { status: 404 });

    const cache = caches.default;
    const cacheKey = new Request(new URL('/internal/source-check-v2', request.url));
    const cached = await cache.match(cacheKey);
    if (cached) return cached;

    let response;
    try {
      const source = await fetch(sourceUrl);
      const details = source.ok ? await inspectSource(source) : undefined;
      if (!source.ok) await source.body?.cancel();
      const available = Boolean(source.ok && details?.liveScore);
      response = Response.json({
        source: sourceUrl,
        available,
        sourceStatus: source.status,
        ...(details && { details }),
        checkedAt: new Date().toISOString(),
      }, { status: available ? 200 : 502, headers: { 'Cache-Control': 'public, max-age=600' } });
    } catch (error) {
      console.error(JSON.stringify({ message: 'Controllo fonte SuperLega fallito', error: String(error) }));
      response = Response.json({ error: 'Fonte SuperLega non raggiungibile' }, {
        status: 502,
        headers: { 'Cache-Control': 'public, max-age=600' },
      });
    }
    await cache.put(cacheKey, response.clone());
    return response;
  },
};
