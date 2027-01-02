import { ChevronDown, ChevronUp, X } from 'lucide-react';
import { useState } from 'react';
import { ALL_GROUPS, leagueKey, type FollowedLeague } from './followed-leagues';

export interface LeagueOption {
  competition: string;
  name: string;
  /** Vuoto se il campionato ha un girone unico. */
  groups: { id: string; label: string }[];
  european?: boolean;
}

export function FollowedLeagues({ leagues, options, error, only, opened, onAdd, onRemove, onOnly, onOpen }: {
  leagues: FollowedLeague[];
  options: LeagueOption[];
  error: string | null;
  only: boolean;
  opened: string | null;
  onAdd: (league: FollowedLeague) => void;
  onRemove: (league: FollowedLeague) => void;
  onOnly: (only: boolean) => void;
  onOpen: (league: FollowedLeague | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [competition, setCompetition] = useState('');
  const [group, setGroup] = useState(ALL_GROUPS);
  const option = options.find(item => item.competition === competition);
  const followed = leagues.some(item => item.competition === competition && (item.group === ALL_GROUPS || item.group === group));
  const describe = (league: FollowedLeague) => {
    const found = options.find(item => item.competition === league.competition);
    const label = league.group === ALL_GROUPS
      ? found?.groups.length ? 'tutti i gironi' : '' : found?.groups.find(item => item.id === league.group)?.label ?? `Girone ${league.group}`;
    return [found?.name ?? league.competition, label].filter(Boolean).join(' · ');
  };
  return (
    <section aria-labelledby="leagues-heading" className="mt-3 rounded-2xl border border-blue-200 bg-white shadow-sm">
      <h2 id="leagues-heading" className="text-lg font-bold text-gray-900">
        <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="leagues-panel"
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl px-4 py-2 text-left">
          <span>🏆 Campionati che seguo ({leagues.length})</span>
          {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
      </h2>
      {error && <p role="alert" className="px-4 pb-2 text-sm text-red-700">{error}</p>}
      {open && (
        <div id="leagues-panel" className="px-4 pb-4 text-sm text-gray-700">
          <div className="grid gap-2 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <label className="block font-semibold text-gray-900">
              Categoria
              <select value={competition} onChange={event => { setCompetition(event.target.value); setGroup(ALL_GROUPS); }}
                className="mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 font-normal text-gray-800">
                <option value="">Scegli…</option>
                {[{ label: 'Campionati', european: false }, { label: 'Coppe europee', european: true }].map(({ label, european }) => (
                  <optgroup key={label} label={label}>
                    {options.filter(item => Boolean(item.european) === european).map(item => <option key={item.competition} value={item.competition}>{item.name}</option>)}
                  </optgroup>
                ))}
              </select>
            </label>
            <label className={`block font-semibold text-gray-900 ${option?.groups.length ? '' : 'hidden sm:invisible sm:block'}`}>
              Girone
              <select value={group} onChange={event => setGroup(event.target.value)}
                className="mt-1 w-full rounded-xl border border-gray-300 bg-white px-3 py-2.5 font-normal text-gray-800">
                <option value={ALL_GROUPS}>Tutti i gironi</option>
                {option?.groups.map(item => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            <button type="button" disabled={!option || followed} onClick={() => { onAdd({ competition, group }); setCompetition(''); setGroup(ALL_GROUPS); }}
              className="min-h-11 rounded-xl bg-blue-700 px-5 font-bold text-white hover:bg-blue-800 disabled:opacity-50">
              {option && followed ? 'Già seguito' : 'Segui'}
            </button>
          </div>
          {option?.european && <p className="mt-2 text-xs text-gray-600">Delle coppe europee trovi le gare delle squadre italiane.</p>}
          {leagues.length > 0 && (
            <>
              <ul className="mt-3 space-y-2">
                {leagues.map(league => {
                  const key = leagueKey(league);
                  const name = describe(league);
                  return (
                    <li key={key} className="flex items-center gap-1 rounded-xl border border-gray-200 bg-gray-50 pl-3">
                      <span className="min-w-0 flex-1 break-words py-2 font-medium text-gray-900">{name}</span>
                      <button type="button" aria-pressed={opened === key} aria-label={`${opened === key ? 'Chiudi' : 'Apri'} ${name}`} onClick={() => onOpen(opened === key ? null : league)}
                        className="min-h-11 px-3 font-semibold text-blue-700 hover:underline">{opened === key ? 'Chiudi' : 'Apri'}</button>
                      <button type="button" aria-label={`Non seguire più ${name}`} onClick={() => onRemove(league)}
                        className="flex h-11 w-11 shrink-0 items-center justify-center text-gray-500 hover:text-red-700"><X size={18} /></button>
                    </li>
                  );
                })}
              </ul>
              <label className="mt-3 flex min-h-11 items-center gap-3 font-medium text-gray-900">
                <input type="checkbox" checked={only} onChange={event => onOnly(event.target.checked)} className="h-5 w-5" />
                Nel calendario mostra solo questi
              </label>
            </>
          )}
          <p className="mt-2 text-xs text-gray-600">
            Con gli avvisi attivi ricevi un riepilogo per ogni campionato: le gare del giorno e i risultati, non un avviso per ogni gara.
          </p>
        </div>
      )}
    </section>
  );
}
