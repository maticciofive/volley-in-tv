import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { LiveScore } from './live-score';

export interface LiveTickerItem {
  id: string;
  home: string;
  away: string;
  competition: string;
  score: LiveScore;
}

export function LiveTicker({ matches, onSelect }: {
  matches: LiveTickerItem[];
  onSelect: (id: string) => void;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    const viewport = viewportRef.current;
    const content = contentRef.current;
    if (!viewport || !content) return;
    const measure = () => setOverflow(Math.max(0, content.scrollWidth - viewport.clientWidth));
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(viewport);
    observer.observe(content);
    return () => observer.disconnect();
  }, [matches]);

  const animationStyle: CSSProperties & { '--ticker-distance': string; '--ticker-duration': string } = {
    '--ticker-distance': `${overflow}px`,
    '--ticker-duration': `${Math.max(12, overflow / 40 + 4)}s`,
  };

  return (
    <section aria-label="Gare in diretta" className="flex items-center gap-2 border-t border-red-100 py-2">
      <span className="shrink-0 rounded-full bg-red-700 px-2 py-1 text-xs font-bold text-white">LIVE</span>
      {matches.length === 0 ? (
        <p className="text-xs text-gray-600">Nessuna gara in diretta rilevata</p>
      ) : (
        <div ref={viewportRef} className={`live-ticker-viewport min-w-0 flex-1${paused ? ' live-ticker-paused' : ''}`}>
          <div ref={contentRef} className={`live-ticker-content${overflow > 0 ? ' live-ticker-moving' : ''}`} style={animationStyle}>
            {matches.map(({ id, home, away, competition, score }) => (
              <button key={id} type="button" onClick={() => onSelect(id)}
                className="live-ticker-match rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-left text-xs text-gray-900 hover:bg-red-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-700">
                <span className="font-semibold">{home} - {away}</span>
                <span className="ml-2 font-black text-red-800 motion-safe:animate-pulse inline-block">{score.homeSets} - {score.awaySets}</span>
                {score.currentSet && <span className="ml-1 text-gray-600">(set {score.currentSet.number}: {score.currentSet.homePoints}-{score.currentSet.awayPoints})</span>}
                <span className="ml-2 text-gray-500">{competition}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {matches.length > 0 && overflow > 0 && (
        <button type="button" onClick={() => setPaused(previous => !previous)}
          aria-label={paused ? 'Riprendi scorrimento gare in diretta' : 'Pausa scorrimento gare in diretta'}
          className="shrink-0 rounded px-2 py-1 text-xs font-semibold text-red-800 hover:bg-red-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-700">
          {paused ? 'Riprendi' : 'Pausa'}
        </button>
      )}
    </section>
  );
}
