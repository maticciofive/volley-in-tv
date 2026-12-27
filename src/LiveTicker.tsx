import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { LiveScore } from './live-score';

export interface LiveTickerItem {
  id: string;
  home: string;
  away: string;
  competition: string;
  bgColor: string;
  borderColor: string;
  color: string;
  score: LiveScore;
}

export function toggleTickerCategory(previous: string[] | null, category: string, categories: string[]): string[] | null {
  const active = previous?.filter(item => categories.includes(item)) ?? [];
  if (active.length === 0) return [category];
  const next = active.includes(category) ? active.filter(item => item !== category) : [...active, category];
  return next.length === 0 || next.length === categories.length ? null : next;
}

export function LiveTicker({ matches, onSelect }: {
  matches: LiveTickerItem[];
  onSelect: (id: string) => void;
}) {
  const viewportRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [overflow, setOverflow] = useState(0);
  const [paused, setPaused] = useState(false);
  const [selectedCategories, setSelectedCategories] = useState<string[] | null>(null);
  const categoryStyles = useMemo(() => new Map(matches.map(match => [
    match.competition, { bgColor: match.bgColor, borderColor: match.borderColor, color: match.color },
  ])), [matches]);
  const categories = useMemo(() => [...categoryStyles.keys()], [categoryStyles]);
  const activeSelection = selectedCategories?.filter(category => categories.includes(category)) ?? [];
  const showAll = activeSelection.length === 0;
  const visibleMatches = showAll ? matches : matches.filter(match => activeSelection.includes(match.competition));

  useEffect(() => {
    setSelectedCategories(previous => {
      if (!previous) return null;
      const active = previous.filter(category => categories.includes(category));
      if (active.length === previous.length) return previous;
      return active.length ? active : null;
    });
  }, [categories]);

  const toggleCategory = (category: string) => {
    setSelectedCategories(previous => toggleTickerCategory(previous, category, categories));
  };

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
    <section aria-label="Gare in diretta" className="border-t border-red-100">
      <div className="flex items-center gap-2 py-2">
        <span className="shrink-0 rounded-full bg-red-700 px-2 py-1 text-xs font-bold text-white">LIVE</span>
        {matches.length === 0 ? (
          <p className="text-xs text-gray-600">Nessuna gara in diretta rilevata</p>
        ) : (
          <div ref={viewportRef} className={`live-ticker-viewport min-w-0 flex-1${paused ? ' live-ticker-paused' : ''}`}>
            <div ref={contentRef} className={`live-ticker-content${overflow > 0 ? ' live-ticker-moving' : ''}`} style={animationStyle}>
              {visibleMatches.map(({ id, home, away, competition, bgColor, borderColor, score }) => (
                <button key={id} type="button" onClick={() => onSelect(id)}
                  className={`live-ticker-match rounded-lg border ${borderColor} ${bgColor} px-3 py-1.5 text-left text-xs text-gray-900 hover:shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-700`}>
                  <span className="font-semibold uppercase">{home} - {away}</span>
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
      </div>
      {categories.length > 0 && (
        <div role="group" aria-label="Categorie nel ticker" className="flex items-center gap-1.5 overflow-x-auto pb-2">
          <span className="shrink-0 text-xs font-medium text-gray-600">Categorie:</span>
          <button type="button" onClick={() => setSelectedCategories(null)} aria-pressed={showAll}
            className={`shrink-0 rounded-full border px-2.5 py-1 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-700 ${showAll ? 'border-red-700 bg-red-700 text-white' : 'border-gray-300 bg-white text-gray-700'}`}>
            Tutte
          </button>
          {[...categoryStyles].map(([category, { bgColor, borderColor, color }]) => {
            const selected = showAll || activeSelection.includes(category);
            return (
              <button key={category} type="button" onClick={() => toggleCategory(category)} aria-pressed={selected}
                className={`shrink-0 whitespace-nowrap rounded-full border px-2.5 py-1 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-700 ${selected ? `${borderColor} ${bgColor} ${color}` : 'border-gray-300 bg-white text-gray-700'}`}>
                {category}
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
