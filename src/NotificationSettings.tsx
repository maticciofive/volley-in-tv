import { ChevronDown, ChevronUp } from 'lucide-react';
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
  // Finché lo stato non è noto non si segnala nulla, per non far lampeggiare chi ha già gli avvisi attivi.
  const [checked, setChecked] = useState(!supported);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [kinds, setKinds] = useState<NotificationKind[]>(() =>
    typeof window === 'undefined' ? [...NOTIFICATION_KINDS] : readNotificationKinds(window.localStorage));
  const selection = useMemo(() => getNotificationSelection(teams, matches, kinds, today), [teams, matches, kinds, today]);

  useEffect(() => {
    if (!supported) return;
    void areNotificationsActive().then(setActive).catch((reason: unknown) => console.warn('Stato avvisi non leggibile:', reason))
      .finally(() => setChecked(true));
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
    <div className={`mt-3 rounded-2xl border text-sm shadow-sm text-gray-700 ${checked && !active
      ? `border-amber-400 bg-amber-50 ${open ? '' : 'notice-pulse'}` : 'border-gray-200 bg-white'}`}>
      <h2>
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-controls="notification-settings"
          className="flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl px-4 py-2 text-left text-lg font-bold text-gray-900"
        >
          <span>
            🔔 Avvisi
            {checked && <span className={`ml-2 text-sm font-normal ${active ? 'text-green-700' : 'text-amber-800'}`}>{active ? 'attivi' : 'da attivare'}</span>}
          </span>
          {open ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
        </button>
      </h2>
      {open && <div id="notification-settings" className="px-4 pb-4">
      <p className="mt-1 text-gray-600">
        {needsInstall
          ? 'Su iPhone e iPad gli avvisi funzionano dopo aver aggiunto l\'app alla schermata Home: tocca «Installa app sul telefono» in alto.'
          : 'Per le squadre preferite e le gare che segui, senza registrazione.'}
      </p>
      {supported && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void change(active ? disableNotifications : () => enableNotifications(selection), !active)}
          className={`mt-2 min-h-9 rounded-lg px-3 py-1.5 font-semibold disabled:opacity-50 ${active
            ? 'border border-gray-300 bg-white text-gray-700 hover:bg-gray-100' : 'bg-blue-700 text-white hover:bg-blue-800'}`}
        >
          {busy ? 'Attendi…' : active ? 'Disattiva' : 'Attiva avvisi'}
        </button>
      )}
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
      </div>}
    </div>
  );
}
