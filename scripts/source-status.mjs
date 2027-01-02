/**
 * Con `allowMissing` una fonte senza dati precedenti non blocca l'aggiornamento: a inizio stagione
 * i campionati pubblicano i calendari in momenti diversi.
 */
export function createSourceTracker(previous, { allowMissing = false } = {}) {
  const statuses = {};
  const previousStatuses = previous?.sourceStatus ?? {};

  async function load(key, label, fetchSource, fallback, empty = []) {
    try {
      const value = await fetchSource();
      statuses[key] = { label, updatedAt: new Date().toISOString(), stale: false };
      return value;
    } catch (error) {
      if (fallback === undefined && allowMissing) {
        console.warn(`${label}: non ancora disponibile. ${error instanceof Error ? error.message : String(error)}`);
        statuses[key] = { label: `${label} (non ancora pubblicato)`, updatedAt: new Date().toISOString(), stale: true };
        return empty;
      }
      if (fallback === undefined) throw error;
      const updatedAt = previousStatuses[key]?.updatedAt ?? previous?.generatedAt ??
        (allowMissing ? new Date().toISOString() : undefined);
      if (!updatedAt || !Number.isFinite(Date.parse(updatedAt))) throw error;
      console.warn(`${label}: aggiornamento non riuscito; mantengo i dati del ${updatedAt}. ${error instanceof Error ? error.message : String(error)}`);
      statuses[key] = { label, updatedAt, stale: true };
      return fallback;
    }
  }

  return { load, statuses };
}
