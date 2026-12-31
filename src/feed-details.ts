import { isForecastSnapshot, type ForecastSnapshot } from './forecast-snapshots.ts';
import { isTeamSnapshot, type TeamSnapshot } from './team-snapshots.ts';

export interface MatchDetails {
  forecastSnapshot?: ForecastSnapshot;
  teamSnapshot?: TeamSnapshot;
}

/** Dettagli già scaricati di un mese; `matches` vuoto se il download non è riuscito. */
export interface MonthDetails {
  revision: string;
  matches: Record<string, MatchDetails>;
  failed?: boolean;
}

export type DetailRevisions = Record<string, string>;
export type LoadedDetails = Record<string, MonthDetails>;

export function readDetailRevisions(value: unknown): DetailRevisions {
  if (!value || typeof value !== 'object') return {};
  return Object.fromEntries(Object.entries(value).filter(([month, revision]) =>
    /^\d{4}-\d{2}$/.test(month) && typeof revision === 'string' && /^[a-f0-9]{16}$/.test(revision)));
}

export function readMonthDetails(value: unknown): Record<string, MatchDetails> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Dettagli gare non validi');
  return Object.fromEntries(Object.entries(value).flatMap(([id, item]) => {
    if (!item || typeof item !== 'object') return [];
    const { forecastSnapshot, teamSnapshot } = item as Record<string, unknown>;
    const details: MatchDetails = {
      ...(isForecastSnapshot(forecastSnapshot) && { forecastSnapshot }),
      ...(isTeamSnapshot(teamSnapshot) && { teamSnapshot }),
    };
    return [[id, details] as const];
  }));
}

/** Vero se i dati della gara stanno in un file mensile non ancora scaricato. */
export function areDetailsPending(date: string, revisions: DetailRevisions, loaded: LoadedDetails): boolean {
  const month = date.slice(0, 7);
  return month in revisions && !(month in loaded);
}

/** Aggiunge alle gare i dettagli scaricati, senza sostituire quelli già presenti nel calendario. */
export function applyDetails<T extends { id: string; date: string } & MatchDetails>(
  matches: T[], loaded: LoadedDetails,
): T[] {
  if (!Object.keys(loaded).length) return matches;
  return matches.map(match => {
    const details = loaded[match.date.slice(0, 7)]?.matches[match.id];
    if (!details || ((match.forecastSnapshot || !details.forecastSnapshot) &&
        (match.teamSnapshot || !details.teamSnapshot))) return match;
    return { ...details, ...match };
  });
}

export async function loadMonthDetails(baseUrl: string, month: string, revision: string): Promise<MonthDetails> {
  const url = new URL(`details/${month}.json?v=${revision}`, new URL(baseUrl, window.location.href));
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(url, { credentials: 'omit', signal: controller.signal });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return { revision, matches: readMonthDetails(await response.json()) };
  } finally {
    window.clearTimeout(timeout);
  }
}
