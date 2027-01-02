/** Il file principale cambia nome a ogni pubblicazione: basta per riconoscere una versione nuova. */
export function readAppScript(html: string): string | undefined {
  return /<script[^>]+src="([^"]*\/assets\/[^"]+\.js)"/.exec(html)?.[1];
}

/** Icona della scheda: può cambiare anche quando il file principale resta uguale. */
export function readAppIcon(html: string): string | undefined {
  return /<link[^>]+rel="icon"[^>]+href="([^"]+)"/.exec(html)?.[1];
}

function isOtherVersion(html: string): boolean {
  const current = document.querySelector('script[type="module"][src*="/assets/"]')?.getAttribute('src');
  const latest = readAppScript(html);
  const icon = document.querySelector('link[rel="icon"]')?.getAttribute('href');
  return Boolean(current) && latest !== undefined && (latest !== current || readAppIcon(html) !== icon);
}

export async function isNewVersionAvailable(): Promise<boolean> {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(import.meta.env.BASE_URL, { cache: 'no-store', credentials: 'omit', signal: controller.signal });
    return response.ok && isOtherVersion(await response.text());
  } catch {
    // Senza rete si continua con la versione già aperta.
    return false;
  } finally {
    window.clearTimeout(timeout);
  }
}

/**
 * Il service worker apre la copia salvata: si ricarica solo quando ha quella nuova.
 * Restituisce false se non è riuscito a prepararla: la pagina aperta resta com'è.
 */
export async function reloadWithNewVersion(): Promise<boolean> {
  const worker = navigator.serviceWorker?.controller;
  const ready = !worker || await new Promise<boolean>(resolve => {
    const channel = new MessageChannel();
    channel.port1.onmessage = event => resolve(event.data === 'fatto');
    window.setTimeout(() => resolve(false), 10_000);
    worker.postMessage({ type: 'aggiorna' }, [channel.port2]);
  });
  if (ready) window.location.reload();
  return ready;
}

const JUST_OPENED = 10_000;
const RELOADED_KEY = 'volley-in-tv-ricaricata';
let untouched = true;

/** Da chiamare quando la pagina mostra qualcosa che ricaricando si perderebbe. */
export function keepPageOpen(): void {
  untouched = false;
}

/**
 * L'app si apre subito con la copia salvata. Se intanto arriva una versione nuova si passa a quella,
 * ma solo appena aperta e non ancora toccata; altrimenti comparirà alla prossima apertura.
 */
export function switchToNewVersionAtOpening(): void {
  if (!('serviceWorker' in navigator)) return;
  // Un indirizzo con una gara o una squadra viene consumato dall'app: ricaricando si perderebbe.
  if (window.location.search) keepPageOpen();
  for (const type of ['pointerdown', 'touchstart', 'wheel', 'keydown', 'click']) {
    window.addEventListener(type, keepPageOpen, { once: true, passive: true, capture: true });
  }
  navigator.serviceWorker.addEventListener('message', event => {
    const message = event.data as { type?: unknown; html?: unknown } | null;
    if (message?.type !== 'nuova-versione' || typeof message.html !== 'string' || !isOtherVersion(message.html)) return;
    if (!untouched || performance.now() > JUST_OPENED || document.visibilityState !== 'visible') return;
    try {
      // Mai due volte di seguito, anche se i server rispondono con versioni diverse.
      if (Date.now() - Number(window.sessionStorage.getItem(RELOADED_KEY) ?? 0) < 60_000) return;
      window.sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
    } catch {
      return;
    }
    window.location.reload();
  });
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
    void isNewVersionAvailable().then(available => { if (available) void reloadWithNewVersion(); });
  });
}
