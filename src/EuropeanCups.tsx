import { useEffect, useState, type ReactNode } from 'react';
import { ChevronDown, ChevronUp, ExternalLink } from 'lucide-react';
import { getCupPath, loadEuropeanCups, type BoxScore, type EuropeanCups, type PlayerStats, type TeamStats } from './european-cups';

export function useEuropeanCups(enabled: boolean): { cups?: EuropeanCups; failed: boolean } {
  const [state, setState] = useState<{ cups?: EuropeanCups; failed: boolean }>({ failed: false });
  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setState(old => ({ ...old, failed: false }));
    loadEuropeanCups(import.meta.env.BASE_URL).then(cups => { if (active) setState({ cups, failed: false }); },
      () => { if (active) setState(old => ({ ...old, failed: true })); });
    return () => { active = false; };
  }, [enabled]);
  return state;
}

export const cupName = (tournament: string) => tournament.replace(/\s*\|\s*(?:Men|Women)\s*$/i, '');

type PathMatches = Parameters<typeof getCupPath>[0];

/** Coppe europee nella pagina squadra: classifica del girone e turni a eliminazione. */
export function TeamEuropeanCups({ matches, teamId, competition, onMatch, renderPlayed }: {
  matches: PathMatches; teamId: string; competition: string; onMatch: (id: string) => void;
  /** Gare già giocate nel girone di una coppa, mostrate sotto la sua classifica. */
  renderPlayed: (tournament: string) => ReactNode;
}) {
  const plays = matches.some(match => match.id.startsWith('cev-') && match.competition === competition &&
    (match.homeTeamId === teamId || match.awayTeamId === teamId));
  const { cups, failed } = useEuropeanCups(plays);
  if (!plays) return null;
  const hasPool = matches.some(match => match.id.startsWith('cev-') && /\bPool\b/i.test(match.round) &&
    match.competition === competition && (match.homeTeamId === teamId || match.awayTeamId === teamId));
  const pools = (cups?.pools ?? []).filter(pool => pool.competition === competition && pool.teams.some(team => team.id === teamId));
  return (
    <>
      {hasPool && !pools.length && (
        <section className="rounded-2xl border border-gray-200 bg-white px-3 py-3">
          <h3 className="font-bold text-blue-900">Classifica di coppa</h3>
          <p role="status" className="mt-1 text-sm text-gray-600">
            {cups || failed ? 'Classifica non disponibile in questo momento.' : 'Caricamento della classifica…'}
          </p>
        </section>
      )}
      {pools.map(pool => (
        <section key={`${pool.tournament}${pool.name}`} className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
          <h3 className="border-b border-gray-100 px-3 py-3 font-bold text-blue-900">
            {cupName(pool.tournament)} <span className="font-normal text-gray-600">· {pool.name.replace(/^Pool\b/i, 'Girone')}</span>
          </h3>
          <table className="w-full text-sm">
            <thead className="text-xs text-gray-600">
              <tr><th scope="col" className="py-2 pl-3 text-left">#</th><th scope="col" className="text-left">Squadra</th>
                <th scope="col" className="px-1.5" title="Punti">Pt</th><th scope="col" className="px-1.5" title="Giocate">G</th>
                <th scope="col" className="px-1.5" title="Vinte">V</th><th scope="col" className="px-1.5" title="Perse">P</th>
                <th scope="col" className="px-1.5 pr-3" title="Set vinti e persi">Set</th></tr>
            </thead>
            <tbody>
              {pool.teams.map(team => (
                <tr key={team.name} aria-current={team.id === teamId || undefined}
                  className={`border-t border-gray-100 ${team.id === teamId ? 'bg-amber-100 font-bold' : ''}`}>
                  <td className="py-2 pl-3 pr-2">{team.position}</td><td className="break-words text-gray-900">{team.name}</td>
                  <td className="px-1.5 text-center font-bold">{team.points}</td><td className="px-1.5 text-center">{team.played}</td>
                  <td className="px-1.5 text-center">{team.won}</td><td className="px-1.5 text-center">{team.lost}</td>
                  <td className="whitespace-nowrap px-1.5 pr-3 text-center">{team.setsWon}-{team.setsLost}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {renderPlayed(pool.tournament)}
          <OfficialLink url={pool.url} />
        </section>
      ))}
      {getCupPath(matches, teamId, competition).map(({ tournament, ties }) => (
        <section key={tournament} className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
          <h3 className="border-b border-gray-100 px-3 py-3 font-bold text-blue-900">
            {cupName(tournament)} <span className="font-normal text-gray-600">· eliminazione diretta</span>
          </h3>
          <ul className="divide-y divide-gray-100">
            {ties.map(tie => (
              <li key={`${tie.round}${tie.opponent}`} className="px-3 py-3 text-sm">
                <p className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-gray-900"><b>{tie.round}</b> · {tie.opponent}</span>
                  {tie.outcome && (
                    <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${tie.outcome === 'avanti' ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                      {tie.outcome === 'avanti' ? 'Turno superato' : 'Eliminata'}
                    </span>
                  )}
                </p>
                {tie.games.map(game => (
                  <button key={game.id} type="button" onClick={() => onMatch(game.id)}
                    className="flex min-h-9 w-full items-center justify-between gap-3 text-left text-gray-700 hover:text-blue-700 hover:underline">
                    <span className="min-w-0">{new Date(`${game.date}T12:00:00`).toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })} · {game.homeTeamId === teamId ? 'in casa' : 'in trasferta'}</span>
                    <span className="shrink-0 font-bold">{game.result
                      ? (game.homeTeamId === teamId ? `${game.result.homeSets}-${game.result.awaySets}` : `${game.result.awaySets}-${game.result.homeSets}`)
                      : game.time}</span>
                  </button>
                ))}
              </li>
            ))}
          </ul>
          <p className="border-t border-gray-100 px-3 py-2 text-xs text-gray-600">I set della squadra sono sempre scritti per primi.</p>
        </section>
      ))}
    </>
  );
}

function OfficialLink({ url }: { url: string }) {
  return (
    <p className="border-t border-gray-100 px-3 py-2 text-xs">
      <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:underline">
        Fonte: CEV <ExternalLink size={12} />
      </a>
    </p>
  );
}

const teamRows: [keyof TeamStats, string][] = [['spikes', 'Attacchi vincenti'], ['blocks', 'Muri'], ['aces', 'Ace'], ['opponentErrors', 'Errori avversari']];

function PlayerTable({ name, players }: { name: string; players: PlayerStats[] }) {
  return (
    <div className="mt-3">
      <h4 className="font-bold text-gray-900">{name}</h4>
      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead className="text-gray-600">
            <tr><th scope="col" className="py-1 text-left">Giocatore</th>{[['Pt', 'Punti'], ['Att', 'Attacchi vincenti'], ['Eff', 'Efficacia in attacco'], ['Mu', 'Muri'],
              ['Ace', 'Battute vincenti'], ['Err', 'Errori'], ['Ric+', 'Ricezione positiva']].map(([short, long]) => (
              <th key={short} scope="col" className="px-1 text-center"><abbr title={long} className="no-underline">{short}</abbr></th>))}</tr>
          </thead>
          <tbody>
            {players.map(player => (
              <tr key={`${player.number}${player.name}`} className="border-t border-gray-100">
                <th scope="row" className="py-1 pr-1 text-left font-medium text-gray-900">{player.number} {player.name}{player.role && <span className="font-normal text-gray-500"> {player.role}</span>}</th>
                <td className="px-1 text-center font-bold">{player.points}</td><td className="px-1 text-center">{player.spikes}</td>
                <td className="px-1 text-center">{player.spikePct ? `${player.spikePct}%` : '-'}</td><td className="px-1 text-center">{player.blocks}</td>
                <td className="px-1 text-center">{player.aces}</td><td className="px-1 text-center">{player.errors}</td>
                <td className="px-1 text-center">{player.receptionPct ? `${player.receptionPct}%` : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function BoxScoreView({ box, home, away }: { box: BoxScore; home: string; away: string }) {
  const [set, setSet] = useState(0);
  const shown = set ? box.sets[set - 1] : box.total;
  return (
    <>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Statistiche per set">
        {['Gara', ...box.sets.map((_, index) => `Set ${index + 1}`)].map((label, index) => (
          <button key={label} type="button" aria-pressed={set === index} onClick={() => setSet(index)}
            className={`min-h-9 rounded-full border px-3 text-xs font-semibold ${set === index ? 'border-blue-700 bg-blue-700 text-white' : 'border-gray-200 bg-white text-blue-700'}`}>{label}</button>
        ))}
      </div>
      <table className="mt-3 w-full text-sm">
        <thead className="text-xs text-gray-900"><tr><th scope="col" className="w-1/3 pb-1 text-left">{home}</th><td /><th scope="col" className="w-1/3 pb-1 text-right">{away}</th></tr></thead>
        <tbody>
          {teamRows.map(([key, label]) => (
            <tr key={key} className="border-t border-gray-100">
              <td className="py-1 text-left font-bold">{shown.home[key]}</td><th scope="row" className="text-center text-xs font-normal text-gray-600">{label}</th>
              <td className="text-right font-bold">{shown.away[key]}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {box.players && <><PlayerTable name={home} players={box.players.home} /><PlayerTable name={away} players={box.players.away} /></>}
      <p className="mt-3 text-xs text-gray-600">
        {box.minutes ? `Durata: ${box.minutes} minuti. ` : ''}Eff = efficacia, punti su attacchi. La CEV non pubblica errori e murate in attacco: l'efficienza non si può calcolare.
        I giocatori senza alcun dato non compaiono.
      </p>
      <OfficialLink url={box.url} />
    </>
  );
}

/** Statistiche e tabellino di una gara di coppa europea, nella scheda della gara. */
export function EuropeanBoxScore({ matchId, home, away }: { matchId: string; home: string; away: string }) {
  const [open, setOpen] = useState(false);
  const { cups, failed } = useEuropeanCups(open);
  const box = cups?.boxScores[matchId];
  const panel = `tabellino-${matchId}`;
  return (
    <>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls={panel}
        className="mt-3 flex w-full items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-left text-sm font-semibold text-blue-900 hover:bg-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
        {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />} Statistiche e tabellino
      </button>
      {open && (
        <div id={panel} className="mt-2 rounded-lg border border-blue-100 bg-white px-3 py-3 text-sm text-gray-700">
          {box ? <BoxScoreView box={box} home={home} away={away} /> : (
            <p role="status">{failed ? 'Statistiche non raggiungibili: riprova tra poco.'
              : cups ? 'La CEV non ha ancora pubblicato le statistiche di questa gara.' : 'Caricamento delle statistiche…'}</p>
          )}
        </div>
      )}
    </>
  );
}
