import { fromBase64Url } from './web-push.js';

const issuer = 'https://token.actions.githubusercontent.com';
export const AUDIENCE = 'volley-in-tv-push';
const branch = 'refs/heads/television-broadcast-of-volleyball-479ff';
const repository = 'maticciofive/volley-in-tv';

const readJson = part => JSON.parse(new TextDecoder().decode(fromBase64Url(part)));

/**
 * Accetta solo i moduli della repo avviati a mano («Invia avviso», «Entra nella pagina avvisi»). GitHub firma l'identità di ogni
 * esecuzione, quindi non esiste una password da custodire o che possa essere copiata.
 */
export async function verifyWorkflow(token, { now = Date.now(), loadKeys, workflow = 'avviso.yml' } = {}) {
  const parts = typeof token === 'string' ? token.split('.') : [];
  if (parts.length !== 3) throw new Error('Identità mancante');
  const [head, claims] = [readJson(parts[0]), readJson(parts[1])];
  if (head.alg !== 'RS256') throw new Error('Firma non ammessa');
  const { keys } = await (loadKeys ?? (async () => {
    const response = await fetch(`${issuer}/.well-known/jwks`, { signal: AbortSignal.timeout(10000) });
    if (!response.ok) throw new Error(`Chiavi GitHub non disponibili: HTTP ${response.status}`);
    return response.json();
  }))();
  const jwk = keys.find(key => key.kid === head.kid && key.kty === 'RSA');
  if (!jwk) throw new Error('Chiave di firma sconosciuta');
  const key = await crypto.subtle.importKey('jwk', { kty: 'RSA', n: jwk.n, e: jwk.e },
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromBase64Url(parts[2]),
    new TextEncoder().encode(`${parts[0]}.${parts[1]}`))) throw new Error('Firma non valida');
  const seconds = now / 1000;
  const expected = {
    iss: issuer, aud: AUDIENCE, repository, repository_id: '1509832740', repository_owner_id: '22580654',
    ref: branch, event_name: 'workflow_dispatch', workflow_ref: `${repository}/.github/workflows/${workflow}@${branch}`,
  };
  for (const [name, value] of Object.entries(expected)) {
    if (claims[name] !== value) throw new Error(`Identità non autorizzata: ${name}`);
  }
  if (!(claims.exp > seconds - 30) || !(claims.nbf <= seconds + 30) || typeof claims.jti !== 'string') {
    throw new Error('Identità scaduta');
  }
  return claims.jti;
}
