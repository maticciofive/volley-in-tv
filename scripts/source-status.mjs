export function createSourceTracker(previous) {
  const statuses = {};
  const previousStatuses = previous?.sourceStatus ?? {};

  async function load(key, label, fetchSource, fallback) {
    try {
      const value = await fetchSource();
      statuses[key] = { label, updatedAt: new Date().toISOString(), stale: false };
      return value;
    } catch (error) {
      if (fallback === undefined) throw error;
      const updatedAt = previousStatuses[key]?.updatedAt ?? previous?.generatedAt;
      if (!updatedAt || !Number.isFinite(Date.parse(updatedAt))) throw error;
      console.warn(`${label}: aggiornamento non riuscito; mantengo i dati del ${updatedAt}. ${error instanceof Error ? error.message : String(error)}`);
      statuses[key] = { label, updatedAt, stale: true };
      return fallback;
    }
  }

  return { load, statuses };
}
