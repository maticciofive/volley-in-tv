import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import type { LiveScore } from './live-score';

export interface LiveTickerItem {
  id: string;
  home: string;
  away: string;
  competition: string;
  group?: string;
  bgColor: string;
  borderColor: string;
  color: string;
  score: LiveScore;
}

/** Nelle coppe mostra il nome del torneo, senza la stagione dei tornei CEV ("... 2027 | Men"). */
export function getLiveCompetitionLabel(shortName: string, tournament?: string): string {
  return tournament?.replace(/\s+\d{4}\s*\|.*$/, '').trim() || shortName;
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
  const firstCycleRef = useRef<HTMLDivElement>(null);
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
    const firstCycle = firstCycleRef.current;
    if (!viewport || !content || !firstCycle) return;
    const gap = parseFloat(getComputedStyle(content).gap) || 0;
    const measure = () => setOverflow(Math.max(0, firstCycle.scrollWidth + gap));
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
              <div ref={firstCycleRef} className="live-ticker-cycle">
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
              <div className="live-ticker-cycle" aria-hidden="true">
              {visibleMatches.map(({ id, home, away, competition, bgColor, borderColor, score }) => (
                <button key={`loop-${id}`} type="button" tabIndex={-1} aria-hidden="true"
                  onClick={() => onSelect(id)}
                  className={`live-ticker-match rounded-lg border ${borderColor} ${bgColor} px-3 py-1.5 text-left text-xs text-gray-900`}>
                  <span className="font-semibold uppercase">{home} - {away}</span>
                  <span className="ml-2 font-black text-red-800 inline-block">{score.homeSets} - {score.awaySets}</span>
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

export function LiveMatchCards({ matches, onSelect }: {
  matches: LiveTickerItem[];
  onSelect: (id: string) => void;
}) {
  const initials = (name: string) => name
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(word => word[0])
    .join('')
    .toUpperCase();
  const shortName = (name: string) => name
    .replace(/\b(?:Volley|Pallavolo|Academy|SSD|SRL|Società|C\d+)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(word => word.length > 0)
    .slice(0, 3)
    .join(' ');
  if (matches.length === 0) return null;
  return (
    <div className="grid grid-cols-2 gap-2 border-t border-red-100 py-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6" aria-label="Schede gare in diretta">
      {matches.map(({ id, home, away, competition, group, bgColor, borderColor, score }) => (
        <button key={id} type="button" onClick={() => onSelect(id)}
          className={`min-h-24 rounded-xl border ${borderColor} ${bgColor} px-2 py-2 text-center text-gray-900 shadow-sm hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-red-700`}
          aria-label={`Gara live ${home} contro ${away}, set ${score.homeSets} a ${score.awaySets}`}>
          <span className="block truncate text-[10px] font-bold uppercase text-gray-600">
            {competition}{group && group !== 'U' ? ` · ${group}` : ''}
          </span>
          <span className="mt-1 flex items-center justify-center gap-2">
            <span className="flex min-w-0 flex-1 flex-col items-center">
              <span title={home} className="grid h-8 w-8 place-items-center rounded-full bg-white/80 text-xs font-black text-gray-800 ring-1 ring-gray-200">{initials(home)}</span>
              <span className="mt-1 max-w-full truncate text-[9px] font-bold text-gray-700">{shortName(home)}</span>
            </span>
            <span className="text-xs font-bold text-gray-400">vs</span>
            <span className="flex min-w-0 flex-1 flex-col items-center">
              <span title={away} className="grid h-8 w-8 place-items-center rounded-full bg-white/80 text-xs font-black text-gray-800 ring-1 ring-gray-200">{initials(away)}</span>
              <span className="mt-1 max-w-full truncate text-[9px] font-bold text-gray-700">{shortName(away)}</span>
            </span>
          </span>
          <span className="mt-1 block text-[10px] font-black uppercase text-red-700 motion-safe:animate-pulse">In diretta</span>
          {score.currentSet && (
            <span className="block text-[10px] font-bold uppercase text-gray-600">Set {score.currentSet.number}</span>
          )}
          {score.currentSet ? (
            <span className="block text-lg font-black leading-tight text-gray-900">
              {score.currentSet.homePoints}-{score.currentSet.awayPoints}
            </span>
          ) : (
            <span className="block text-[10px] text-gray-500">Punteggio set non disponibile</span>
          )}
          <span className="block motion-safe:animate-[live-score-pulse_1.5s_ease-in-out_infinite] text-xl font-black leading-tight text-red-800">
            {score.homeSets} - {score.awaySets}
          </span>
        </button>
      ))}
    </div>
  );
}
