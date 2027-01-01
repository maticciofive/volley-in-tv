import { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import type { LiveScore } from './live-score';
import { getShortTeamName } from './team-logos';
import { TeamLogo } from './TeamLogo';

export interface SummaryMatch {
  id: string;
  date: string;
  time: string;
  home: string;
  away: string;
  homeTeamId?: string;
  awayTeamId?: string;
  competition: string;
  competitionKey?: string;
  descriptor?: string;
  color?: string;
  bgColor?: string;
  borderColor?: string;
  result?: { homeSets: number; awaySets: number; setPoints?: { home: number; away: number }[] };
  liveScore?: LiveScore;
  forecast?: string;
}

type SummaryFilter = 'TUTTE' | 'LIVE' | 'CONCLUSI' | 'PROGRAMMA';

function formatDateHeading(date: string) {
  const value = new Date(`${date}T12:00:00`);
  return new Intl.DateTimeFormat('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(value).replace(/^\w/, letter => letter.toUpperCase());
}

export function MatchSummary({ matches, onSelect }: {
  matches: SummaryMatch[];
  onSelect: (id: string) => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState<SummaryFilter>('TUTTE');
  const today = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Rome',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

  const visibleMatches = useMemo(() => matches.filter(match => {
    if (filter === 'LIVE') return Boolean(match.liveScore);
    if (filter === 'CONCLUSI') return Boolean(match.result);
    if (filter === 'PROGRAMMA') return !match.result && !match.liveScore;
    return true;
  }).sort((a, b) => a.date.localeCompare(b.date) || a.time.localeCompare(b.time)), [matches, filter]);

  const matchesByDate = useMemo(() => {
    const grouped = new Map<string, Map<string, { label: string; color?: string; bgColor?: string; borderColor?: string; matches: SummaryMatch[] }>>();
    for (const match of visibleMatches) {
      const days = grouped.get(match.date) ?? new Map();
      const key = match.descriptor
        ? `${match.competition}:${match.descriptor}`
        : match.competition;
      const category = days.get(key) ?? { label: match.descriptor
        ? `${match.competition} · ${match.descriptor}`
        : match.competition,
        color: match.color,
        bgColor: match.bgColor,
        borderColor: match.borderColor,
        matches: [] };
      category.matches.push(match);
      days.set(key, category);
      grouped.set(match.date, days);
    }
    return [...grouped.entries()].map(([date, categories]) => ({
      date,
      categories: [...categories.values()],
    }));
  }, [visibleMatches]);

  const filters: SummaryFilter[] = ['TUTTE', 'LIVE', 'CONCLUSI', 'PROGRAMMA'];

  return (
    <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm" aria-label="Riepilogo generale gare">
      <button
        type="button"
        onClick={() => setExpanded(value => !value)}
        aria-expanded={expanded}
        className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left hover:bg-gray-50"
      >
        <span className="font-bold text-gray-900">Riepilogo generale</span>
        {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </button>
      {expanded && (
        <div className="border-t border-gray-100">
          <div className="flex items-center gap-2 p-3">
            <div className="flex flex-wrap gap-2">
              {filters.map(item => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setFilter(item)}
                  aria-pressed={filter === item}
                  className={`rounded-full px-3 py-1.5 text-xs font-bold ${
                    item === 'LIVE' && filter === item
                      ? 'bg-pink-600 text-white'
                      : filter === item
                        ? 'bg-gray-800 text-white'
                        : 'bg-gray-100 text-gray-700'
                  }`}
                >
                  {item}
                </button>
              ))}
              </div>
          </div>
          {matchesByDate.length === 0 ? (
            <p className="px-4 pb-4 text-sm text-gray-500">Nessuna gara in questa sezione.</p>
          ) : (
            matchesByDate.map(({ date, categories }) => (
              <section key={date} className="border-t border-gray-100">
                <h3 className={`px-4 py-2 text-sm font-bold ${
                  date === today
                    ? 'border-y border-amber-300 bg-amber-100 text-amber-800'
                    : 'text-gray-700'
                }`}>
                  {date === today && <span className="mr-2">📍</span>}
                  {formatDateHeading(date)}
                </h3>
                {categories.map(category => (
                  <div key={category.label}>
                    <h4 className={`border-t border-gray-100 px-4 py-1.5 text-xs font-bold ${category.color ?? 'text-gray-600'}`}>
                      <span className={`inline-flex rounded-full border px-2 py-1 ${category.bgColor ?? 'bg-gray-50'} ${category.borderColor ?? 'border-gray-200'} ${category.color ?? 'text-gray-600'}`}>
                        {category.label}
                      </span>
                    </h4>
                    {category.matches.map(match => (
                    <button
                      key={match.id}
                      type="button"
                      onClick={() => onSelect(match.id)}
                      className="grid w-full grid-cols-[50px_minmax(0,1fr)_auto] items-center gap-2 border-t border-gray-100 px-3 py-3 text-left hover:bg-gray-50 sm:grid-cols-[46px_58px_minmax(180px,1fr)_110px]"
                    >
                      {/* In verticale LIVE sta sotto l'orario e le squadre su due righe; da tablet tutto su una riga. */}
                      <span className="flex flex-col items-start gap-1 sm:contents">
                      <span className="text-xs font-bold text-gray-500">{match.time}</span>
                      {match.liveScore ? (
                        <span className="justify-self-center text-center">
                          <span className="block rounded-full bg-pink-100 px-2 py-1 text-[12px] font-black text-pink-700 motion-safe:animate-pulse">LIVE</span>
                          {match.liveScore.currentSet && (
                            <span className="mt-1 block rounded-full bg-pink-100 px-2 py-1 text-[12px] font-black text-pink-700 motion-safe:animate-pulse">
                              Set {match.liveScore.currentSet.number}
                            </span>
                          )}
                        </span>
                      ) : <span />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm text-gray-800 sm:truncate sm:text-xs sm:text-gray-600">
                          <span className="flex flex-col gap-1.5 sm:inline-flex sm:flex-row sm:items-center sm:gap-1">
                            <span className="flex min-w-0 items-center gap-1.5 sm:gap-1">
                              <TeamLogo competition={match.competitionKey ?? match.competition} teamId={match.homeTeamId} name={match.home} size="sm" />
                              <span className="min-w-0 break-words sm:hidden">{match.home}</span>
                              <span className="hidden sm:inline">{getShortTeamName(match.home, 18)}</span>
                            </span>
                            <span className="sr-only sm:not-sr-only">vs</span>
                            <span className="flex min-w-0 items-center gap-1.5 sm:gap-1">
                              <TeamLogo competition={match.competitionKey ?? match.competition} teamId={match.awayTeamId} name={match.away} size="sm" />
                              <span className="min-w-0 break-words sm:hidden">{match.away}</span>
                              <span className="hidden sm:inline">{getShortTeamName(match.away, 18)}</span>
                            </span>
                          </span>
                          <span className="mt-1.5 block whitespace-nowrap text-[11px] font-black text-indigo-700 sm:ml-2 sm:mt-0 sm:inline sm:text-[10px]">
                            PRON. {match.forecast ?? '—'}
                            {!match.liveScore && !match.result && <span className="font-semibold text-gray-500 sm:hidden"> · In programma</span>}
                          </span>
                        </span>
                      </span>
                      {match.liveScore ? (
                        <span className="shrink-0 text-right">
                          {match.liveScore.currentSet && (
                            <>
                            <span className="block text-[12px] font-black text-pink-700 motion-safe:animate-pulse">
                              {match.liveScore.homeSets}-{match.liveScore.awaySets}
                            </span>
                            </>
                          )}
                        </span>
                      ) : match.result ? (
                        <span className="text-center">
                          <span className="block rounded-lg bg-green-100 px-3 py-1 text-sm font-black text-green-800">
                            {match.result.homeSets}-{match.result.awaySets}
                          </span>
                          {match.result.setPoints && match.result.setPoints.length > 0 && (
                            <span className="mt-1 flex max-w-[76px] flex-wrap justify-center gap-x-1.5 text-[10px] sm:max-w-none leading-4 text-gray-600">
                              {match.result.setPoints.map((set, index) => (
                                <span key={index} className="whitespace-nowrap">{set.home}-{set.away}</span>
                              ))}
                            </span>
                          )}
                        </span>
                      ) : (
                        <span className="hidden shrink-0 text-xs font-semibold text-gray-500 sm:block">In programma</span>
                      )}
                    </button>
                  ))}
                </div>
                ))}
              </section>
            ))
          )}
        </div>
      )}
    </section>
  );
}
