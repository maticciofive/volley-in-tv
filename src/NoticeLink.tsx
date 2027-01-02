import { useEffect, useRef, useState } from 'react';
import { ExternalLink, X } from 'lucide-react';
import { keepPageOpen } from './app-version';
import { readLeagueSlug, type FollowedLeague } from './followed-leagues';
import { linkFromAddress, readPendingLink, requestedMatchId } from './notice-link';

// Stessi nomi usati da public/sw.js.
const CACHE = 'avviso-link';
const KEY = 'link';

/** Link di un avviso toccato: alcuni telefoni aprono solo l'app, quindi il collegamento si completa da qui. */
export function NoticeLink({ onMatch, onLeague }: { onMatch: (id: string) => void; onLeague: (league: FollowedLeague) => void }) {
  const [link, setLink] = useState(() => typeof window !== 'undefined' && window.location ? linkFromAddress(window.location.href) : null);
  const openMatch = useRef(onMatch);
  openMatch.current = onMatch;
  const openLeague = useRef(onLeague);
  openLeague.current = onLeague;
  useEffect(() => {
    if (new URLSearchParams(window.location.search).has('link')) window.history.replaceState(null, '', window.location.pathname);
  }, []);
  useEffect(() => {
    if (!('caches' in window) || !('serviceWorker' in navigator)) return;
    const load = async () => {
      if (!await caches.has(CACHE)) return;
      const cache = await caches.open(CACHE);
      const app = new URL(import.meta.env.BASE_URL, window.location.href).href;
      const address = new URL(KEY, app).href;
      const saved = await cache.match(address);
      if (!saved) return;
      // Da qui il link esiste solo in questa pagina.
      keepPageOpen();
      const next = readPendingLink(await saved.json());
      await cache.delete(address);
      if (!next) return;
      const match = requestedMatchId(next.url, app);
      const league = next.url.startsWith(app) ? readLeagueSlug(new URL(next.url).searchParams.get('campionato')) : null;
      if (match) openMatch.current(match);
      else if (league) openLeague.current(league);
      else if (!next.url.startsWith(app)) setLink(next);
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
  return (
    <div className="fixed inset-x-0 bottom-0 z-[70] p-3" role="dialog" aria-label="Avviso ricevuto">
      <div className="mx-auto max-w-md rounded-2xl border border-blue-200 bg-white p-4 text-slate-900 shadow-2xl">
        <div className="flex items-start gap-3">
          <p className="min-w-0 flex-1 break-words font-bold">{link.title}</p>
          <button type="button" onClick={() => setLink(null)} aria-label="Chiudi" className="-m-2 p-3 text-slate-500"><X size={20} /></button>
        </div>
        <p className="mt-1 break-all text-sm text-slate-600">{new URL(link.url).hostname}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <a href={link.url} target="_blank" rel="noopener" className="flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-blue-700 px-3 font-bold text-white">
            Apri il link <ExternalLink size={16} />
          </a>
        </div>
      </div>
    </div>
  );
}
