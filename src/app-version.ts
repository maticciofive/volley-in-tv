/** Il file principale cambia nome a ogni pubblicazione: basta per riconoscere una versione nuova. */
export function readAppScript(html: string): string | undefined {
  return /<script[^>]+src="([^"]*\/assets\/[^"]+\.js)"/.exec(html)?.[1];
}

/** Icona della scheda: può cambiare anche quando il file principale resta uguale. */
export function readAppIcon(html: string): string | undefined {
  return /<link[^>]+rel="icon"[^>]+href="([^"]+)"/.exec(html)?.[1];
}

export async function isNewVersionAvailable(): Promise<boolean> {
  const current = document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/"]')?.getAttribute('src');
  if (!current) return false;
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(import.meta.env.BASE_URL, { cache: 'no-store', credentials: 'omit', signal: controller.signal });
    const html = response.ok ? await response.text() : '';
    const latest = readAppScript(html);
    const icon = document.querySelector('link[rel="icon"]')?.getAttribute('href');
    return latest !== undefined && (latest !== current || readAppIcon(html) !== icon);
  } catch {
    // Senza rete si continua con la versione già aperta.
    return false;
  } finally {
    window.clearTimeout(timeout);
  }
}

const AWAY_BEFORE_RELOAD = 10 * 60_000;

/** L'app salvata in Home può restare in memoria per giorni: al ritorno, dopo una pausa, si carica la versione nuova. */
export function reloadWhenOutdated(): void {
  let hiddenAt = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      hiddenAt = Date.now();
      return;
    }
    if (!hiddenAt || Date.now() - hiddenAt < AWAY_BEFORE_RELOAD) return;
    void isNewVersionAvailable().then(available => { if (available) window.location.reload(); });
  });
}
