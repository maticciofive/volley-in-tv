import { useEffect, useState } from 'react';
import { isAppleMobile, isInstalled } from './app-install';

interface InstallPrompt extends Event {
  prompt: () => Promise<unknown>;
}

/** Pulsante «Installa app»: visibile solo dove l'installazione è possibile e non già fatta. */
export function InstallApp() {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [showSteps, setShowSteps] = useState(false);
  const [installed, setInstalled] = useState(isInstalled);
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
  if (installed || (!prompt && !apple)) return null;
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
