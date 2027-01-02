import { isInstalled } from './app-install.ts';
import { getWeekStartForDate } from './calendar-navigation.ts';
import { getRomeLocalDateTime } from './matchday-window.ts';
import { teamFromSearch, teamSlug } from './team-page.ts';

const API = 'https://volley-in-tv-push.reportvolley.workers.dev/visit';
const SITE = 'https://maticciofive.github.io';
export const VISITS_KEY = 'volley-in-tv-visits';

/** Resta nel dispositivo: date dell'ultima visita e squadre aperte oggi da un link. */
interface VisitMemory {
  day: string;
  week: string;
  teams: string[];
}

export function readVisitMemory(text: string | null): VisitMemory | undefined {
  try {
    const value = JSON.parse(text ?? 'null') as Partial<VisitMemory> | null;
    if (typeof value?.day === 'string' && typeof value.week === 'string' && Array.isArray(value.teams)) return value as VisitMemory;
  } catch {
    // Dato rovinato: vale come prima visita.
  }
  return undefined;
}

/** Cosa comunicare: nessun identificativo, solo se è la prima apertura del giorno e della settimana. */
export function nextVisit(memory: VisitMemory | undefined, today: string, installed: boolean, team?: string) {
  const week = getWeekStartForDate(today);
  const newDay = memory?.day !== today;
  const newWeek = memory?.week !== week;
  const teams = newDay ? [] : memory?.teams ?? [];
  const newTeam = team !== undefined && !teams.includes(team) ? team : undefined;
  if (!newDay && !newTeam) return undefined;
  return {
    message: {
      ...(newDay && { visit: { week: newWeek, returning: newWeek && memory !== undefined, installed } }),
      ...(newTeam && { team: newTeam }),
    },
    memory: { day: today, week, teams: newTeam ? [...teams, newTeam] : teams },
  };
}

let sending = false;

async function countVisit(team?: string): Promise<void> {
  if (sending || document.visibilityState !== 'visible') return;
  sending = true;
  try {
    const next = nextVisit(readVisitMemory(window.localStorage.getItem(VISITS_KEY)), getRomeLocalDateTime(Date.now()).slice(0, 10), isInstalled(), team);
    if (!next) return;
    const response = await fetch(API, { method: 'POST', body: JSON.stringify(next.message), keepalive: true, credentials: 'omit' });
    // Senza conferma si riprova alla prossima apertura.
    if (response.ok) window.localStorage.setItem(VISITS_KEY, JSON.stringify(next.memory));
  } catch (error) {
    console.info('Visita non contata:', error);
  } finally {
    sending = false;
  }
}

export function startVisitCount(): void {
  if (!import.meta.env.PROD || window.location.origin !== SITE) return;
  const team = teamFromSearch(window.location.search);
  void countVisit(team ? teamSlug(team) : undefined);
  // L'app installata può restare aperta per giorni.
  document.addEventListener('visibilitychange', () => void countVisit());
}
