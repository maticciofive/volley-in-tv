import { useEffect, useState } from 'react';
import { isAppleMobile, isInstalled } from './app-install';

interface InstallPrompt extends Event {
  prompt: () => Promise<unknown>;
}

const HIDDEN_KEY = 'volley-in-tv-install-hidden';
const HIDDEN_FOR = 180 * 86_400_000;

function isHidden(): boolean {
  try {
    return Date.now() - Number(window.localStorage.getItem(HIDDEN_KEY) ?? 0) < HIDDEN_FOR;
  } catch {
    return false;
  }
}

/** Pulsante «Installa app»: visibile solo dove l'installazione è possibile e non già fatta. */
export function InstallApp() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [showSteps, setShowSteps] = useState(false);
  const [installed, setInstalled] = useState(isInstalled);
  // Safari su iPhone non dice se l'app è già nella schermata Home: lo indica la persona.
  const [hidden, setHidden] = useState(isHidden);
  useEffect(() => {
    const available = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const done = () => setInstalled(true);
    window.addEventListener('beforeinstallprompt', available);
    window.addEventListener('appinstalled', done);
    return () => {
      window.removeEventListener('beforeinstallprompt', available);
      window.removeEventListener('appinstalled', done);
    };
  }, []);
  const apple = isAppleMobile();
  if (installed || (!prompt && (!apple || hidden))) return null;
  return (
    <div className="mt-3 text-center text-sm sm:text-left">
      <button
        type="button"
        aria-expanded={prompt ? undefined : showSteps}
        onClick={() => {
          if (!prompt) {
            setShowSteps(!showSteps);
            return;
          }
          void prompt.prompt().catch((error: unknown) => console.warn('Installazione non avviata:', error));
          setPrompt(null);
        }}
        className="min-h-10 rounded-xl bg-white/10 px-3 py-2 font-medium transition-colors hover:bg-white/20"
      >
        📲 Installa app sul telefono
      </button>
      {!prompt && (
        <button
          type="button"
          onClick={() => {
            setHidden(true);
            try {
              window.localStorage.setItem(HIDDEN_KEY, String(Date.now()));
            } catch (error) {
              console.warn('Scelta non salvata:', error);
            }
          }}
          className="ml-1 min-h-10 px-3 py-2 text-blue-200 underline underline-offset-4 hover:text-white"
        >
          Ce l'ho già
        </button>
      )}
      {showSteps && !prompt && (
        <ol className="mt-2 list-inside list-decimal space-y-1 rounded-xl bg-white/10 p-3 text-left">
          <li>Apri questa pagina in Safari e tocca il pulsante Condividi (quadrato con la freccia in su).</li>
          <li>Scegli «Aggiungi alla schermata Home».</li>
          <li>Conferma con «Aggiungi» e apri l'app dalla nuova icona.</li>
        </ol>
      )}
    </div>
  );
}
