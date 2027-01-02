const workflowUrl = 'https://api.github.com/repos/maticciofive/volley-in-tv/actions/workflows/deploy.yml/dispatches';
const branch = 'television-broadcast-of-volleyball-479ff';

/** Avvia l'aggiornamento su GitHub Actions: i cron di GitHub possono essere saltati per ore. */
export async function startRefresh(token) {
  if (!token) throw new Error('Segreto GITHUB_TOKEN non configurato');
  const response = await fetch(workflowUrl, {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'volley-in-tv-timer',
    },
    body: JSON.stringify({ ref: branch, inputs: { automatico: 'true' } }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    throw new Error(`Avvio aggiornamento rifiutato da GitHub: HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
  }
  await response.body?.cancel();
}

export default {
  async fetch() {
    return new Response('Non trovato', { status: 404 });
  },
  async scheduled(_event, env) {
    await startRefresh(env.GITHUB_TOKEN);
  },
};
