import { useEffect, useMemo, useState } from 'react';
import { isAppleMobile, isInstalled } from './app-install';
import type { FavoriteTeam } from './favorite-teams';
import type { FollowedMatch } from './followed-matches';
import {
  areNotificationsActive, disableNotifications, enableNotifications, getNotificationSelection, NOTIFICATION_KINDS,
  notificationsSupported, readNotificationKinds, syncNotifications, writeNotificationKinds, type NotificationKind,
} from './notifications';

const labels: Record<NotificationKind, string> = {
  start: '15 minuti prima dell\'inizio',
  result: 'Risultato finale',
  highlights: 'Highlights disponibili',
};

export function NotificationSettings({ teams, matches, today }: {
  teams: FavoriteTeam[];
  matches: FollowedMatch[];
  today: string;
}) {
  const [supported] = useState(notificationsSupported);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kinds, setKinds] = useState<NotificationKind[]>(() =>
    typeof window === 'undefined' ? [...NOTIFICATION_KINDS] : readNotificationKinds(window.localStorage));
  const selection = useMemo(() => getNotificationSelection(teams, matches, kinds, today), [teams, matches, kinds, today]);

  useEffect(() => {
    if (!supported) return;
    void areNotificationsActive().then(setActive).catch((reason: unknown) => console.warn('Stato avvisi non leggibile:', reason));
  }, [supported]);

  useEffect(() => {
    if (!active) return;
    const timer = window.setTimeout(() => {
      syncNotifications(selection).then(() => setError(null)).catch((reason: unknown) => {
        console.warn('Avvisi non aggiornati:', reason);
        setError('Le ultime scelte non sono ancora arrivate al servizio avvisi: riproverò alla prossima apertura.');
      });
    }, 1500);
    return () => window.clearTimeout(timer);
  }, [active, selection]);

  const change = async (run: () => Promise<void>, next: boolean) => {
    setBusy(true);
    setError(null);
    try {
      await run();
      setActive(next);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Operazione non riuscita');
      setActive(await areNotificationsActive().catch(() => false));
    } finally {
      setBusy(false);
    }
  };

  const needsInstall = !supported && isAppleMobile() && !isInstalled();
  if (!supported && !needsInstall) return null;
  return (
    <div className="mt-3 border-t border-amber-100 pt-3 text-sm text-gray-700">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-bold text-gray-900">🔔 Avvisi {active && <span className="font-normal text-green-700">attivi</span>}</h3>
        {supported && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void change(active ? disableNotifications : () => enableNotifications(selection), !active)}
            className={`min-h-9 rounded-lg px-3 py-1.5 font-semibold disabled:opacity-50 ${active
              ? 'border border-gray-300 text-gray-700 hover:bg-gray-50' : 'bg-blue-700 text-white hover:bg-blue-800'}`}
          >
            {busy ? 'Attendi…' : active ? 'Disattiva' : 'Attiva avvisi'}
          </button>
        )}
      </div>
      <p className="mt-1 text-gray-600">
        {needsInstall
          ? 'Su iPhone e iPad gli avvisi funzionano dopo aver aggiunto l\'app alla schermata Home: tocca «Installa app sul telefono» in alto.'
          : 'Per le squadre preferite e le gare che segui, senza registrazione.'}
      </p>
      {active && (
        <fieldset className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          <legend className="sr-only">Tipi di avviso</legend>
          {NOTIFICATION_KINDS.map(kind => (
            <label key={kind} className="flex min-h-8 items-center gap-2">
              <input
                type="checkbox"
                checked={kinds.includes(kind)}
                onChange={event => {
                  const next = NOTIFICATION_KINDS.filter(item => item === kind ? event.target.checked : kinds.includes(item));
                  setKinds(next);
                  try {
                    writeNotificationKinds(window.localStorage, next);
                  } catch (reason) {
                    console.warn('Tipi di avviso non salvati:', reason);
                  }
                }}
              />
              {labels[kind]}
            </label>
          ))}
        </fieldset>
      )}
      {active && teams.length === 0 && selection.matches.length === 0 && (
        <p className="mt-1 text-amber-800">Aggiungi una squadra preferita o segui una gara per ricevere gli avvisi.</p>
      )}
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
    </div>
  );
}
