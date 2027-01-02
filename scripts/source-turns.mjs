/**
 * Pallavolo.it accetta poche richieste: ne facciamo poche per giro, distanziate, e ci fermiamo
 * appena il sito lo chiede (429) o non risponde. I gironi si aggiornano a turno.
 */
export function createLimitedFetch(fetchPage, { max = 4, pauseMs = 3000, sleep = ms => new Promise(resolve => setTimeout(resolve, ms)) } = {}) {
  let requests = 0;
  let answered = 0;
  let stopped;
  return {
    get answered() { return answered; },
    async fetch(url) {
      if (stopped) throw new Error('richieste sospese fino al prossimo giro');
      if (requests >= max) throw new Error('in attesa del proprio turno');
      if (requests++ > 0) await sleep(pauseMs);
      try {
        const page = await fetchPage(url);
        answered++;
        return page;
      } catch (error) {
        // Senza stato HTTP la connessione è stata rifiutata o interrotta.
        if (error.status === 429 || error.status === undefined) stopped = error;
        else answered++;
        throw error;
      }
    },
  };
}

/** Prima i gironi che aspettano da più tempo; a parità resta l'ordine ufficiale. */
export function orderByTurn(groups, keyOf, statuses = {}) {
  const lastTurn = group => {
    const status = statuses[keyOf(group)];
    return Date.parse(status?.attemptedAt ?? status?.updatedAt ?? '') || 0;
  };
  return [...groups].sort((a, b) => lastTurn(a) - lastTurn(b));
}
