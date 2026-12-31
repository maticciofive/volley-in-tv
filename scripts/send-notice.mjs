import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { AUDIENCE } from '../workers/push/github-auth.js';

const API = 'https://volley-in-tv-push.reportvolley.workers.dev';
const competitions = {
  SuperLega: 'superlega', 'A1 femminile': 'a1f', 'A2 maschile': 'a2m', 'A2 femminile': 'a2f', 'A3 maschile': 'a3m',
  'A3 femminile': 'a3f', 'B maschile': 'bm', 'B1 femminile': 'b1f', 'B2 femminile': 'b2f',
};

export function readNotice(env) {
  const test = env.DESTINATARI === 'Solo il mio telefono (prova)';
  const device = (env.CODICE ?? '').trim().toUpperCase();
  if (test && !device) throw new Error('Per la prova serve il codice del telefono: lo trovi nell\'app, aprendo «Avvisi».');
  if (!test && (env.CONFERMA ?? '').trim().toUpperCase() !== 'INVIA') {
    throw new Error('Invio a tutti non confermato: scrivi INVIA nell\'ultima casella.');
  }
  const competition = competitions[env.CAMPIONATO];
  return {
    title: (env.TITOLO ?? '').trim(), body: (env.TESTO ?? '').trim(), url: (env.LINK ?? '').trim(),
    ...(test ? { device } : competition && { competition }),
  };
}

async function main() {
  const access = process.argv[2] === 'accesso';
  const notice = access ? { device: (process.env.CODICE ?? '').trim().toUpperCase() } : readNotice(process.env);
  const identity = await fetch(`${process.env.ACTIONS_ID_TOKEN_REQUEST_URL}&audience=${AUDIENCE}`, {
    headers: { Authorization: `Bearer ${process.env.ACTIONS_ID_TOKEN_REQUEST_TOKEN}` },
  });
  if (!identity.ok) throw new Error(`Identità GitHub non disponibile: HTTP ${identity.status}`);
  const { value } = await identity.json();
  const response = await fetch(`${API}/${access ? 'access' : 'broadcast'}`, {
    method: 'POST', headers: { Authorization: `Bearer ${value}`, 'Content-Type': 'application/json' }, body: JSON.stringify(notice),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.error ?? `Servizio avvisi: HTTP ${response.status}`);
  const text = access ? 'Codice inviato al tuo telefono: scrivilo in https://volley-in-tv-push.reportvolley.workers.dev/invia' : notice.device ? 'Prova inviata al tuo telefono.' : `Avviso inviato a ${result.recipients} dispositivi.`;
  console.log(text);
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `## ${text}\n`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(error => {
    console.log(`::error::${error.message}`);
    process.exitCode = 1;
  });
}
