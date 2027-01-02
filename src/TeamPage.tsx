import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Link2, MapPin, Star } from 'lucide-react';
import { formatMatchUpdate, type SourceStatus } from './match-update';
import { getTeamGames, getTeamSeason, getTeamUpdate, isTeamWin, teamShareUrl, type TeamRef } from './team-page';
import { TeamLogo } from './TeamLogo';
import { cupName, TeamEuropeanCups, useEuropeanCups } from './EuropeanCups';

const APP = 'https://maticciofive.github.io/volley-in-tv/';
const FIRST_GAMES = 5;

interface PageMatch {
  id: string;
  date: string;
  time: string;
  home: string;
  away: string;
  homeTeamId?: string;
  awayTeamId?: string;
  competition: string;
  group?: string;
  tournament?: string;
  detailUrl?: string;
  restingTeam?: string;
  venue: string;
  round: string;
  tv?: string;
  streaming?: string[];
  result?: { homeSets: number; awaySets: number; setPoints?: { home: number; away: number }[] };
}

interface PageTable {
  competition: string;
  group: string;
  url: string;
  teams: { id: string; name: string; position: number; points: number; played: number; won: number; lost: number }[];
}

export interface TeamPageProps {
  team: TeamRef;
  competitionName?: string;
  matches: PageMatch[];
  standings: PageTable[];
  sourceStatus: SourceStatus;
  today: string;
  loading: boolean;
  favorite: boolean;
  onFavorite: (team: { id: string; name: string; group?: string }) => void;
  onMatch: (id: string) => void;
  onTeam: (team: TeamRef) => void;
  onClose: () => void;
}

function formatDay(date: string): string {
  return new Date(`${date}T12:00:00`).toLocaleDateString('it-IT', { weekday: 'short', day: 'numeric', month: 'short' });
}

function GameRow({ match, teamId, onMatch }: { match: PageMatch; teamId: string; onMatch: (id: string) => void }) {
  const win = isTeamWin(match, teamId);
  const name = (id: string | undefined, text: string) =>
    <span className={`flex min-w-0 items-center gap-1.5 ${id === teamId ? 'font-bold' : ''}`}>
      <TeamLogo competition={match.competition} teamId={id} name={text} size="sm" />
      <span className="min-w-0 break-words">{text}</span>
    </span>;
  return (
    <li>
      <button type="button" onClick={() => onMatch(match.id)}
        className="flex w-full items-center gap-3 px-3 py-3 text-left hover:bg-blue-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
        <span className="w-[4.75rem] shrink-0 text-xs text-gray-600">
          <span className="block whitespace-nowrap font-semibold text-gray-800">{formatDay(match.date)}</span>{match.time}
        </span>
        <span className="min-w-0 flex-1 space-y-1 text-sm text-gray-900">
          {name(match.homeTeamId, match.home)}
          {name(match.awayTeamId, match.away)}
          {match.tournament && <span className="block text-xs text-purple-700">{match.tournament}</span>}
          {match.result?.setPoints && match.result.setPoints.length > 0 && (
            <span className="block text-xs text-gray-500">{match.result.setPoints.map(set => `${set.home}-${set.away}`).join(', ')}</span>
          )}
        </span>
        {match.result ? (
          <span className={`shrink-0 rounded-lg px-2.5 py-1 text-base font-black ${win ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}
            aria-label={`${win ? 'Vittoria' : 'Sconfitta'} ${match.result.homeSets} a ${match.result.awaySets}`}>
            {match.result.homeSets}-{match.result.awaySets}
          </span>
        ) : <span className="shrink-0 text-xs text-gray-500">{match.homeTeamId === teamId ? 'Casa' : 'Trasferta'}</span>}
      </button>
    </li>
  );
}

function GameList({ title, games, empty, teamId, onMatch }: {
  title: string; games: PageMatch[]; empty: string; teamId: string; onMatch: (id: string) => void;
}) {
  const [all, setAll] = useState(false);
  return (
    <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
      <h3 className="border-b border-gray-100 px-3 py-3 font-bold text-blue-900">{title} ({games.length})</h3>
      {games.length ? (
        <ul className="divide-y divide-gray-100">
          {(all ? games : games.slice(0, FIRST_GAMES)).map(match => <GameRow key={match.id} match={match} teamId={teamId} onMatch={onMatch} />)}
        </ul>
      ) : <p className="px-3 py-3 text-sm text-gray-600">{empty}</p>}
      {games.length > FIRST_GAMES && (
        <button type="button" onClick={() => setAll(!all)} aria-expanded={all}
          className="min-h-11 w-full border-t border-gray-100 text-sm font-semibold text-blue-700 hover:bg-blue-50">
          {all ? 'Mostra meno' : `Mostra tutte (${games.length})`}
        </button>
      )}
    </section>
  );
}

/** Pagina di una sola squadra, con un link proprio da condividere. Sta sopra al calendario, che resta dov'era. */
export function TeamPage({ team, competitionName, matches, standings, sourceStatus, today, loading, favorite, onFavorite, onMatch, onTeam, onClose }: TeamPageProps) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const page = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const before = document.activeElement;
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    page.current?.focus({ preventScroll: true });
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') close.current(); };
    window.addEventListener('keydown', escape);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener('keydown', escape);
      if (before instanceof HTMLElement) before.focus({ preventScroll: true });
    };
  }, []);

  const { upcoming, played } = getTeamGames(matches, team, today);
  const table = standings.find(item => item.competition === team.competition && item.teams.some(row => row.id === team.id));
  const row = table?.teams.find(item => item.id === team.id);
  const anyGame = upcoming[0] ?? played[0];
  const name = row?.name ?? (anyGame && (anyGame.homeTeamId === team.id ? anyGame.home : anyGame.away));
  const next = upcoming[0];
  const season = getTeamSeason(played, team.id, row);
  const { cups } = useEuropeanCups([...played, ...upcoming].some(match => match.id.startsWith('cev-')));
  const otherCups = [...new Set(played.filter(match => match.tournament && !match.id.startsWith('cev-')).map(match => match.tournament!))];
  const update = getTeamUpdate([...played, ...upcoming], sourceStatus);
  const group = table?.group ?? anyGame?.group;
  const where = next && [...new Set([next.tv, ...(next.streaming ?? [])].filter(Boolean))].join(', ');
  const link = teamShareUrl(team, APP);
  const message = `${name}: gare, risultati e classifica\n${link}`;

  return (
    <div ref={page} tabIndex={-1} role="dialog" aria-modal="true" aria-label={name ?? 'Squadra'}
      className="fixed inset-0 z-[60] overflow-y-auto overscroll-contain bg-gray-50 outline-none">
      <header className="bg-gradient-to-r from-blue-900 via-indigo-900 to-purple-900 px-4 pb-5 pt-[max(0.75rem,env(safe-area-inset-top))] text-white">
        <div className="mx-auto max-w-3xl">
          <button type="button" onClick={onClose} className="-ml-2 inline-flex min-h-11 items-center gap-2 px-2 text-sm font-semibold text-blue-100 hover:text-white">
            <ArrowLeft size={18} /> Tutto il calendario
          </button>
          {name && (
            <>
              <h2 className="mt-1 break-words text-2xl font-extrabold">{name}</h2>
              <p className="mt-1 text-sm text-blue-200">{competitionName}{group && group !== 'U' ? ` · Girone ${group}` : ''}</p>
              {season.competitions.length > 1 ? (
                <div className="mt-3">
                  <h3 className="text-xs font-bold uppercase tracking-wide text-blue-200">Totale stagione</h3>
                  <p className="mt-1 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                    <span><b className="text-xl">{season.total.played}</b> giocate</span>
                    <span><b className="text-xl">{season.total.won}</b> vinte</span>
                    <span><b className="text-xl">{season.total.lost}</b> perse</span>
                  </p>
                  <ul className="mt-3 divide-y divide-white/15 border-t border-white/15">
                    {season.competitions.map(record => {
                      const pool = record.tournament ? cups?.pools.find(item => item.tournament === record.tournament &&
                        item.competition === team.competition && item.teams.some(item => item.id === team.id)) : undefined;
                      const place = record.tournament ? pool?.teams.find(item => item.id === team.id) : row;
                      return (
                        <li key={record.tournament ?? ''} className="py-2 text-sm">
                          <span className="block font-semibold">{record.tournament ? cupName(record.tournament) : competitionName}
                            {pool && <span className="font-normal text-blue-200"> · {pool.name.replace(/^Pool\b/i, 'Girone')}</span>}</span>
                          <span className="mt-0.5 flex flex-wrap gap-x-4">
                            {place && <><span><b>{place.position}°</b> posto</span><span><b>{place.points}</b> {place.points === 1 ? 'punto' : 'punti'}</span></>}
                            <span><b>{record.won}</b> {record.won === 1 ? 'vinta' : 'vinte'}</span>
                            <span><b>{record.lost}</b> {record.lost === 1 ? 'persa' : 'perse'}</span>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ) : row && (
                <p className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm">
                  <span><b className="text-xl">{row.position}°</b> posto</span>
                  <span><b className="text-xl">{row.points}</b> punti</span>
                  <span><b className="text-xl">{row.won}</b> vinte</span>
                  <span><b className="text-xl">{row.lost}</b> perse</span>
                </p>
              )}
              <div className="mt-4 flex flex-wrap gap-2 text-sm font-bold">
                <a href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener"
                  className="inline-flex min-h-11 items-center rounded-xl bg-green-700 px-4 text-white hover:bg-green-800">Condividi su WhatsApp</a>
                <button type="button" onClick={() => { navigator.clipboard.writeText(link).then(() => setCopied(true), () => setCopied(false)); }}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/15 px-4 hover:bg-white/25">
                  {copied ? <Check size={16} /> : <Link2 size={16} />} {copied ? 'Link copiato' : 'Copia link'}
                </button>
                <button type="button" aria-pressed={favorite} onClick={() => onFavorite({ id: team.id, name, group })}
                  className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white/15 px-4 hover:bg-white/25">
                  <Star size={16} fill={favorite ? 'currentColor' : 'none'} /> {favorite ? 'Tra le preferite' : 'Aggiungi alle preferite'}
                </button>
              </div>
              {copied === false && <p role="alert" className="mt-2 select-all break-all text-sm">Copia non riuscita. Il link è: {link}</p>}
            </>
          )}
        </div>
      </header>
      <div className="mx-auto max-w-3xl space-y-4 px-4 py-4 pb-[max(2rem,env(safe-area-inset-bottom))]">
        {!name ? (
          <p role="status" className="py-10 text-center text-gray-700">
            {loading ? 'Caricamento della squadra…' : 'Squadra non trovata in questo anno sportivo. Il link potrebbe essere di una stagione precedente.'}
          </p>
        ) : (
          <>
            {next && (
              <section className="rounded-2xl border-2 border-blue-300 bg-white p-4">
                <h3 className="text-xs font-bold uppercase tracking-wide text-blue-700">Prossima gara</h3>
                <p className="mt-1 text-lg font-bold text-gray-900">{next.home} - {next.away}</p>
                <p className="mt-1 text-sm text-gray-700">{formatDay(next.date)}, ore {next.time} · {next.tournament ?? next.round}</p>
                {next.venue && <p className="mt-1 flex items-start gap-1 text-sm text-gray-700"><MapPin size={15} className="mt-0.5 shrink-0" /> {next.venue}</p>}
                {where && <p className="mt-1 text-sm text-gray-700">Dove vederla: {where}</p>}
                <button type="button" onClick={() => onMatch(next.id)} className="mt-3 min-h-11 rounded-xl bg-blue-700 px-4 text-sm font-bold text-white hover:bg-blue-800">Apri la scheda della gara</button>
              </section>
            )}
            <GameList key={`p-${team.id}`} title="Risultati" games={played} empty="Nessuna gara disputata." teamId={team.id} onMatch={onMatch} />
            <GameList key={`u-${team.id}`} title="Prossime gare" games={upcoming} empty="Nessuna gara in programma." teamId={team.id} onMatch={onMatch} />
            {table && (
              <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
                <h3 className="border-b border-gray-100 px-3 py-3 font-bold text-blue-900">Classifica</h3>
                <table className="w-full text-sm">
                  <thead className="text-xs text-gray-600">
                    <tr><th scope="col" className="py-2 pl-3 text-left">#</th><th scope="col" className="text-left">Squadra</th>
                      <th scope="col" className="px-1.5" title="Punti">Pt</th><th scope="col" className="px-1.5" title="Giocate">G</th>
                      <th scope="col" className="px-1.5" title="Vinte">V</th><th scope="col" className="px-1.5 pr-3" title="Perse">P</th></tr>
                  </thead>
                  <tbody>
                    {table.teams.map(item => (
                      <tr key={item.id} aria-current={item.id === team.id || undefined}
                        className={`border-t border-gray-100 ${item.id === team.id ? 'bg-amber-100 font-bold' : ''}`}>
                        <td className="py-1 pl-3 pr-2">{item.position}</td>
                        <td><button type="button" onClick={() => onTeam({ competition: team.competition, id: item.id })}
                          className="min-h-9 break-words text-left text-gray-900 hover:text-blue-700 hover:underline">{item.name}</button></td>
                        <td className="px-1.5 text-center font-bold">{item.points}</td><td className="px-1.5 text-center">{item.played}</td>
                        <td className="px-1.5 text-center">{item.won}</td><td className="px-1.5 pr-3 text-center">{item.lost}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
            <TeamEuropeanCups key={`c-${team.id}`} matches={matches} teamId={team.id} competition={team.competition} onMatch={onMatch}
              renderPlayed={tournament => {
                const games = played.filter(match => match.tournament === tournament && /\bPool\b/i.test(match.round));
                return games.length > 0 && (
                  <div className="border-t border-gray-200">
                    <h4 className="px-3 pt-3 text-sm font-bold text-blue-900">Gare giocate ({games.length})</h4>
                    <ul className="divide-y divide-gray-100">
                      {games.map(match => <GameRow key={match.id} match={match} teamId={team.id} onMatch={onMatch} />)}
                    </ul>
                  </div>
                );
              }} />
            {otherCups.map(tournament => (
              <GameList key={`${tournament}-${team.id}`} title={`${tournament} · gare giocate`} empty="" teamId={team.id} onMatch={onMatch}
                games={played.filter(match => match.tournament === tournament)} />
            ))}
            {update && <p className="text-center text-xs text-gray-600">Dati aggiornati al {formatMatchUpdate(update)}</p>}
          </>
        )}
      </div>
    </div>
  );
}
