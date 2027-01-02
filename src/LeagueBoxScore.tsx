import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { BoxScorePanel, SetTabs } from './BoxScorePanel';
import { attackEfficiency, loadLeagueBoxScore, type LeagueBoxScore, type LeagueMatch, type LeaguePlayerStats, type LeagueTeamStats } from './league-box-score';

const percent = (value: number | undefined, attempts: number) => attempts && value !== undefined ? `${value}%` : '-';

const teamRows: [string, (stats: LeagueTeamStats) => number | string][] = [
  ['Attacchi vincenti', stats => stats.spikes],
  ['Efficacia in attacco', stats => percent(stats.spikePct, stats.attacks)],
  ['Efficienza in attacco', stats => percent(attackEfficiency(stats), stats.attacks)],
  ['Muri', stats => stats.blocks],
  ['Ace', stats => stats.aces],
  ['Errori in battuta', stats => stats.serveErrors],
  ['Ricezione positiva', stats => percent(stats.receptionPct, stats.receptions)],
  ['Ricezione perfetta', stats => percent(stats.perfectPct, stats.receptions)],
  ['Errori avversari', stats => stats.opponentErrors],
];

const playerColumns: [string, string, (player: LeaguePlayerStats) => number | string][] = [
  ['Pt', 'Punti', player => player.points],
  ['V-P', 'Punti vinti meno punti persi', player => player.balance],
  ['Att', 'Attacchi vincenti su attacchi totali', player => player.attacks ? `${player.spikes}/${player.attacks}` : '-'],
  ['Eff', 'Efficacia in attacco', player => percent(player.spikePct, player.attacks)],
  ['Effz', 'Efficienza in attacco', player => percent(attackEfficiency(player), player.attacks)],
  ['Mu', 'Muri', player => player.blocks],
  ['Ace', 'Battute vincenti', player => player.aces],
  ['ErrB', 'Errori in battuta', player => player.serveErrors],
  ['Ric', 'Palloni ricevuti', player => player.receptions || '-'],
  ['Ric+', 'Ricezione positiva', player => percent(player.receptionPct, player.receptions)],
  ['Prf', 'Ricezione perfetta', player => percent(player.perfectPct, player.receptions)],
];

function PlayerTable({ name, players }: { name: string; players: LeaguePlayerStats[] }) {
  return (
    <div className="mt-3">
      <h4 className="font-bold text-gray-900">{name}</h4>
      <div className="overflow-x-auto" tabIndex={0} role="region" aria-label={`Tabellino ${name}`}>
        <table className="w-full text-xs">
          <thead className="text-gray-600">
            <tr><th scope="col" className="sticky left-0 bg-white py-1 text-left">Atleta</th>{playerColumns.map(([short, long]) => (
              <th key={short} scope="col" className="whitespace-nowrap px-1.5 text-center"><abbr title={long} className="no-underline">{short}</abbr></th>))}</tr>
          </thead>
          <tbody>
            {players.map(player => (
              <tr key={`${player.number}${player.name}`} className="border-t border-gray-100">
                <th scope="row" className="sticky left-0 min-w-28 bg-white py-1 pr-1 text-left font-medium text-gray-900">
                  {player.number} {player.name}{player.libero && <span className="font-normal text-gray-500"> L</span>}
                </th>
                {playerColumns.map(([short, , value], index) => (
                  <td key={short} className={`whitespace-nowrap px-1.5 text-center ${index ? '' : 'font-bold'}`}>{value(player)}</td>))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function BoxScoreView({ box, match }: { box: LeagueBoxScore; match: LeagueMatch }) {
  const [set, setSet] = useState(0);
  const shown = set ? box.sets[set - 1] : box.total;
  const women = match.competition.endsWith('f');
  return (
    <>
      <SetTabs sets={box.sets.length} selected={set} onSelect={setSet} />
      <table className="mt-3 w-full text-sm">
        <thead className="text-xs text-gray-900"><tr><th scope="col" className="w-1/3 pb-1 text-left">{match.home}</th><td /><th scope="col" className="w-1/3 pb-1 text-right">{match.away}</th></tr></thead>
        <tbody>
          {teamRows.map(([label, value]) => (
            <tr key={label} className="border-t border-gray-100">
              <td className="py-1 text-left font-bold">{value(shown.home)}</td><th scope="row" className="text-center text-xs font-normal text-gray-600">{label}</th>
              <td className="text-right font-bold">{value(shown.away)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {set > 0 && <p className="mt-3 text-xs font-semibold text-gray-700">{women ? 'Le giocatrici' : 'I giocatori'} qui sotto: dati di tutta la gara.</p>}
      <p className="mt-3 text-xs text-gray-600 sm:hidden">Scorri le tabelle di lato per muri, battuta e ricezione.</p>
      <PlayerTable name={match.home} players={box.players.home} />
      <PlayerTable name={match.away} players={box.players.away} />
      <p className="mt-3 text-xs text-gray-600">
        {box.minutes ? `Durata: ${box.minutes} minuti. ` : ''}V-P = punti vinti meno persi. Eff = efficacia, punti su attacchi.
        Effz = efficienza, punti meno errori e murate su attacchi. ErrB = errori in battuta. Prf = ricezione perfetta.
      </p>
      <p className="mt-2 border-t border-gray-100 pt-2 text-xs">
        <a href={box.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-indigo-700 hover:underline">
          Fonte: {women ? 'Lega Volley Femminile' : 'Lega Pallavolo Serie A'} <ExternalLink size={12} />
        </a>
      </p>
    </>
  );
}

/** Statistiche e tabellino di una gara di Serie A, nella scheda della gara. */
export function LeagueBoxScorePanel({ match }: { match: LeagueMatch }) {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<{ box?: LeagueBoxScore | null; failed?: boolean }>({});
  const { id, date } = match;
  useEffect(() => {
    if (!open) return;
    let active = true;
    setState({});
    loadLeagueBoxScore(import.meta.env.BASE_URL, match).then(
      box => { if (active) setState({ box }); }, () => { if (active) setState({ failed: true }); });
    return () => { active = false; };
  }, [open, id, date]);
  return (
    <BoxScorePanel matchId={id} open={open} onToggle={() => setOpen(!open)}>
      {state.box ? <BoxScoreView box={state.box} match={match} /> : (
        <p role="status">{state.failed ? 'Statistiche non raggiungibili: riprova tra poco.'
          : state.box === null ? 'Le statistiche di questa gara non sono ancora disponibili.' : 'Caricamento delle statistiche…'}</p>
      )}
    </BoxScorePanel>
  );
}
