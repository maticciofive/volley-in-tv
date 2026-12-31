import { useEffect, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { readPendingLink } from './notice-link';

// Stessi nomi usati da public/sw.js.
const CACHE = 'avviso-link';
const KEY = 'link';

/** Link di un avviso toccato: alcuni telefoni aprono solo l'app, quindi il collegamento si completa da qui. */
export function NoticeLink() {
  const [link, setLink] = useState<ReturnType<typeof readPendingLink>>(null);
  const [copied, setCopied] = useState<boolean | null>(null);
  useEffect(() => {
    if (!('caches' in window) || !('serviceWorker' in navigator)) return;
    const load = async () => {
      if (!await caches.has(CACHE)) return;
      const cache = await caches.open(CACHE);
      const address = new URL(KEY, new URL(import.meta.env.BASE_URL, window.location.href)).href;
      const saved = await cache.match(address);
      if (!saved) return;
      const next = readPendingLink(await saved.json());
      await cache.delete(address);
      if (!next) return;
      setCopied(null);
      setLink(next);
    };
    const check = () => {
      if (document.visibilityState === 'visible') load().catch((error: unknown) => console.warn('Link dell\'avviso non leggibile:', error));
    };
    const receive = (event: MessageEvent) => {
      if ((event.data as { type?: unknown } | null)?.type === 'apri-link') check();
    };
    check();
    document.addEventListener('visibilitychange', check);
    navigator.serviceWorker.addEventListener('message', receive);
    return () => {
      document.removeEventListener('visibilitychange', check);
      navigator.serviceWorker.removeEventListener('message', receive);
    };
  }, []);
  if (!link) return null;
  const { code } = link;
  return (
    <div className="fixed inset-x-0 bottom-0 z-[70] p-3" role="dialog" aria-label="Avviso ricevuto">
      <div className="mx-auto max-w-md rounded-2xl border border-blue-200 bg-white p-4 text-slate-900 shadow-2xl">
        <div className="flex items-start gap-3">
          <p className="min-w-0 flex-1 break-words font-bold">{code ? 'Codice per la pagina avvisi' : link.title}</p>
          <button type="button" onClick={() => setLink(null)} aria-label="Chiudi" className="-m-2 p-3 text-slate-500"><X size={20} /></button>
        </div>
        {code
          ? <p className="mt-1 select-all text-3xl font-bold tracking-widest text-blue-900">{code}</p>
          : <p className="mt-1 break-all text-sm text-slate-600">{new URL(link.url).hostname}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={link.url} target="_blank" rel="noopener" className="flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-blue-700 px-3 font-bold text-white">
            {code ? 'Apri la pagina' : 'Apri il link'} <ExternalLink size={16} />
          </a>
          {code && (
            <button type="button" className="min-h-11 flex-1 rounded-xl border border-slate-300 px-4 font-bold text-blue-800"
              onClick={() => { navigator.clipboard.writeText(code).then(() => setCopied(true), () => setCopied(false)); }}>
              {copied ? 'Copiato ✓' : 'Copia codice'}
            </button>
          )}
        </div>
        {copied === false && <p className="mt-2 text-sm text-red-700">Copia non riuscita: tieni premuto sul codice.</p>}
      </div>
    </div>
  );
}
