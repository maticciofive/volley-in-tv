export async function fetchText(url, { encoding } = {}) {
  const headers = {
    accept: 'text/html,application/json,*/*',
    'accept-language': 'it-IT,it;q=0.9',
    'user-agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 ' +
      '(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  };
  if (new URL(url).hostname !== 'media.myvolley.net') {
    headers.referer = 'https://www.myvolley.net/';
    headers.origin = 'https://www.myvolley.net';
  }
  const response = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) {
    const details = ['cf-ray', 'cf-mitigated', 'retry-after', 'server']
      .map(name => [name, response.headers.get(name)])
      .filter(([, value]) => value)
      .map(([name, value]) => `${name}=${value}`);
    const error = new Error(
      `${response.status} ${response.statusText}: ${url}` +
      (details.length ? ` (${details.join(', ')})` : '')
    );
    error.status = response.status;
    error.challenge = response.headers.get('cf-mitigated') === 'challenge';
    throw error;
  }
  return encoding ? new TextDecoder(encoding).decode(await response.arrayBuffer()) : response.text();
}
