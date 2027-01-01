import { ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { isAppleMobile, isInstalled } from './app-install';
import type { FavoriteTeam } from './favorite-teams';
import type { FollowedLeague } from './followed-leagues';
import type { FollowedMatch } from './followed-matches';
import {
  areNotificationsActive, closeNewsInvite, disableNotifications, enableNotifications, getNotificationSelection, isNewsInviteClosed,
  NOTIFICATION_KINDS, notificationsSupported, readDeviceCode, readNotificationKinds, syncNotifications, writeNotificationKinds, type NotificationKind,
} from './notifications';

const labels: Record<NotificationKind, string> = {
  start: '15 minuti prima dell\'inizio',
  result: 'Risultato finale',
  highlights: 'Highlights disponibili',
  news: 'Notizie di pallavolo',
};

export function NotificationSettings({ teams, leagues, matches, today }: {
  teams: FavoriteTeam[];
  leagues: FollowedLeague[];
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
    typeof window === 'undefined' ? [] : readNotificationKinds(window.localStorage));
  const [inviteClosed, setInviteClosed] = useState(() =>
    typeof window === 'undefined' || isNewsInviteClosed(window.localStorage));
  const [deviceCode, setDeviceCode] = useState<string>();
  const selection = useMemo(() => getNotificationSelection(teams, matches, kinds, today, leagues), [teams, matches, kinds, today, leagues]);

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

  useEffect(() => {
    if (!active || !open) return;
    void readDeviceCode().then(setDeviceCode)
      .catch((reason: unknown) => console.warn('Codice dispositivo non disponibile:', reason));
  }, [active, open]);

  const saveKinds = (next: NotificationKind[]) => {
    setKinds(next);
    try {
      writeNotificationKinds(window.localStorage, next);
    } catch (reason) {
      console.warn('Tipi di avviso non salvati:', reason);
    }
  };
  const answerInvite = (accepted: boolean) => {
    if (accepted) saveKinds(NOTIFICATION_KINDS.filter(kind => kind === 'news' || kinds.includes(kind)));
    setInviteClosed(true);
    try {
      closeNewsInvite(window.localStorage);
    } catch (reason) {
      console.warn('Risposta all\'invito non salvata:', reason);
    }
  };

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
      {active && !inviteClosed && !kinds.includes('news') && (
        <div className="mx-4 mb-3 rounded-xl bg-blue-50 p-3 text-blue-950">
          <p>Vuoi ricevere anche le <strong>notizie di pallavolo</strong>? Eventi, sorteggi e novità dell'app.</p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => answerInvite(true)} className="min-h-9 rounded-lg bg-blue-700 px-3 py-1.5 font-semibold text-white hover:bg-blue-800">Sì, ricevile</button>
            <button type="button" onClick={() => answerInvite(false)} className="min-h-9 rounded-lg border border-blue-200 bg-white px-3 py-1.5 font-semibold text-blue-900 hover:bg-blue-100">No, grazie</button>
          </div>
        </div>
      )}
      {open && <div id="notification-settings" className="px-4 pb-4">
      <p className="mt-1 text-gray-600">
        {needsInstall
          ? 'Su iPhone e iPad gli avvisi funzionano dopo aver aggiunto l\'app alla schermata Home: tocca «Installa app sul telefono» in alto.'
          : 'Per le squadre preferite, i campionati e le gare che segui, senza registrazione.'}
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
                onChange={event => saveKinds(NOTIFICATION_KINDS.filter(item =>
                  item === kind ? event.target.checked : kinds.includes(item)))}
              />
              {labels[kind]}
            </label>
          ))}
        </fieldset>
      )}
      {active && leagues.length > 0 && (
        <p className="mt-2 text-gray-600">Per i campionati ricevi un solo riepilogo al giorno con le gare e uno con i risultati. Gli highlights restano per le squadre e le gare.</p>
      )}
      {active && teams.length === 0 && leagues.length === 0 && selection.matches.length === 0 && (
        <p className="mt-1 text-amber-800">Aggiungi una squadra preferita, oppure segui un campionato o una gara, per ricevere gli avvisi.</p>
      )}
      {error && <p role="alert" className="mt-2 text-red-700">{error}</p>}
      <p className="mt-3 text-xs text-gray-500">
        <a href={`${import.meta.env.BASE_URL}privacy.html`} className="underline">Informativa privacy</a>
        {active && deviceCode && <> · Codice di questo dispositivo: <span className="select-all font-mono">{deviceCode}</span></>}
      </p>
      </div>}
    </div>
  );
}
