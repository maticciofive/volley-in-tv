/** Codice breve mostrato nell'app: serve a riconoscere un solo telefono. */
export async function deviceCode(endpoint) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint)));
  return [...digest.slice(0, 5)].map(byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
}

export function readAudience({ competition, team } = {}) {
  if (competition !== undefined && !/^[a-z0-9]{2,12}$/.test(competition)) throw new Error('Campionato non valido');
  if (team !== undefined && !/^[a-z0-9]{2,12}:[\w-]{1,40}$/.test(team)) throw new Error('Squadra non valida');
  return { competition, team };
}

/** Chi riceve una notizia: solo chi ha scelto le notizie, con l'eventuale squadra o campionato. */
export function wantsNews(row, { competition, team }) {
  if (!JSON.parse(row.events).includes('news')) return false;
  const teams = JSON.parse(row.teams);
  if (team) return teams.includes(team);
  return !competition || [...teams, ...JSON.parse(row.leagues ?? '[]')].some(item => item.startsWith(`${competition}:`));
}

/** Con `draft` il testo può ancora mancare. */
export function readNotice(value, { draft = false } = {}) {
  const { title, body, url = '', device, audience } = value ?? {};
  const text = (item, max, name) => {
    if (typeof item !== 'string' || !item.trim()) throw new Error(`${name} mancante`);
    if (item.trim().length > max) throw new Error(`${name} troppo lungo: massimo ${max} caratteri`);
    return item.trim();
  };
  if (typeof url !== 'string' || url.length > 500 ||
      (url && (!URL.canParse(url) || new URL(url).protocol !== 'https:'))) throw new Error('Il link deve iniziare con https://');
  if (device !== undefined && !/^[0-9A-F]{10}$/.test(device)) throw new Error('Codice del telefono non valido');
  return { title: text(title, 60, 'Titolo'), body: draft && !body?.trim?.() ? '' : text(body, 180, 'Testo'), url, device,
    ...readAudience(value ?? {}), audience: typeof audience === 'string' ? audience.slice(0, 80) : '' };
}
