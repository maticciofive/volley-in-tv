import type { FavoriteTeam } from './favorite-teams.ts';
import { leagueKey, type FollowedLeague } from './followed-leagues.ts';
import type { FollowedMatch } from './followed-matches.ts';

export const NOTIFICATION_KINDS = ['start', 'result', 'highlights', 'news'] as const;
export type NotificationKind = typeof NOTIFICATION_KINDS[number];

// Le notizie non riguardano le gare scelte: partono solo se la persona le seleziona.
const DEFAULT_KINDS: NotificationKind[] = ['start', 'result', 'highlights'];
const NEWS_INVITE_KEY = 'volley-in-tv-news-invite';
const API = 'https://volley-in-tv-push.reportvolley.workers.dev';
const EVENTS_KEY = 'volley-in-tv-notifications';
const SYNC_KEY = 'volley-in-tv-notifications-sync';
const SYNC_INTERVAL = 7 * 24 * 60 * 60 * 1000;

export function readNotificationKinds(storage: Pick<Storage, 'getItem'>): NotificationKind[] {
  try {
    const value: unknown = JSON.parse(storage.getItem(EVENTS_KEY) ?? 'null');
    if (Array.isArray(value)) return NOTIFICATION_KINDS.filter(kind => value.includes(kind));
  } catch {
    // Dato rovinato: si riparte dalla scelta iniziale.
  }
  return [...DEFAULT_KINDS];
}

export function isNewsInviteClosed(storage: Pick<Storage, 'getItem'>): boolean {
  return storage.getItem(NEWS_INVITE_KEY) !== null;
}

export function closeNewsInvite(storage: Pick<Storage, 'setItem'>): void {
  storage.setItem(NEWS_INVITE_KEY, 'chiuso');
}

export function writeNotificationKinds(storage: Pick<Storage, 'setItem'>, kinds: NotificationKind[]): void {
  storage.setItem(EVENTS_KEY, JSON.stringify(kinds));
}

/** Solo codici di squadre, campionati e gare: nessun nome, email o altro dato della persona. */
export function getNotificationSelection(teams: FavoriteTeam[], matches: FollowedMatch[], kinds: NotificationKind[], today: string, leagues: FollowedLeague[] = []) {
  return {
    teams: [...new Set(teams.map(team => `${team.competition}:${team.id}`))].sort().slice(0, 100),
    matches: [...new Set(matches.filter(match => match.date >= today).map(match => match.id))].sort().slice(0, 200),
    events: kinds,
    leagues: leagues.map(leagueKey).sort().slice(0, 60),
  };
}

export type NotificationSelection = ReturnType<typeof getNotificationSelection>;

export function notificationsSupported(): boolean {
  return typeof window !== 'undefined' && import.meta.env.PROD &&
    'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
}

async function call(path: string, body?: unknown): Promise<unknown> {
  const response = await fetch(`${API}${path}`, {
    ...(body !== undefined && {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    }),
    cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Servizio avvisi non disponibile (HTTP ${response.status})`);
  return response.json();
}

function decodeKey(value: string): Uint8Array<ArrayBuffer> {
  const text = atob(value.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(text, char => char.charCodeAt(0));
}

async function send(subscription: PushSubscription, selection: NotificationSelection): Promise<void> {
  await call('/subscribe', { subscription: subscription.toJSON(), ...selection });
  try {
    window.localStorage.setItem(SYNC_KEY, JSON.stringify({ at: Date.now(), sent: JSON.stringify([subscription.endpoint, selection]) }));
  } catch {
    // Senza memoria locale la selezione viene solo inviata di nuovo alla prossima apertura.
  }
}

export async function areNotificationsActive(): Promise<boolean> {
  if (!notificationsSupported() || Notification.permission !== 'granted') return false;
  const registration = await navigator.serviceWorker.getRegistration();
  return Boolean(await registration?.pushManager.getSubscription());
}

/** Da chiamare al tocco del pulsante: i browser accettano la richiesta solo in quel momento. */
export async function enableNotifications(selection: NotificationSelection): Promise<void> {
  if (await Notification.requestPermission() !== 'granted') {
    throw new Error('Permesso non concesso: puoi cambiarlo nelle impostazioni del telefono o del browser');
  }
  const registration = await navigator.serviceWorker.ready;
  const key = await call('/key');
  if (!key || typeof key !== 'object' || !('publicKey' in key) || typeof key.publicKey !== 'string') {
    throw new Error('Risposta del servizio avvisi non valida');
  }
  await (await registration.pushManager.getSubscription())?.unsubscribe();
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: decodeKey(key.publicKey),
  });
  try {
    await send(subscription, selection);
  } catch (error) {
    await subscription.unsubscribe();
    throw error;
  }
}

export async function disableNotifications(): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  await subscription.unsubscribe();
  await call('/unsubscribe', { endpoint: subscription.endpoint });
}

/** Aggiorna il servizio quando cambiano squadre, gare o tipi di avviso. */
export async function syncNotifications(selection: NotificationSelection): Promise<void> {
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;
  try {
    const last = JSON.parse(window.localStorage.getItem(SYNC_KEY) ?? 'null') as { at?: number; sent?: string } | null;
    if (last?.sent === JSON.stringify([subscription.endpoint, selection]) && Date.now() - (last.at ?? 0) < SYNC_INTERVAL) return;
  } catch {
    // Dato rovinato: si invia di nuovo.
  }
  await send(subscription, selection);
}

/** Codice breve del dispositivo, uguale a quello calcolato dal servizio avvisi (workers/push/worker.js). */
export async function readDeviceCode(): Promise<string | undefined> {
  const registration = await navigator.serviceWorker.getRegistration();
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return undefined;
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(subscription.endpoint)));
  return [...digest.slice(0, 5)].map(byte => byte.toString(16).padStart(2, '0')).join('').toUpperCase();
}
