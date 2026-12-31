export type SourceStatus = Record<string, { label: string; updatedAt: string; stale: boolean }>;

interface MatchSource {
  id: string;
  competition: string;
  group?: string;
  tournament?: string;
  detailUrl?: string;
}

const competitionSources: Record<string, [string, string]> = {
  superlega: ['A1', 'M'],
  a1f: ['A1', 'F'],
  a2m: ['A2', 'M'],
  a2f: ['A2', 'F'],
  a3m: ['A3', 'M'],
  a3f: ['A3', 'F'],
  bm: ['B', 'M'],
  b1f: ['B1', 'F'],
  b2f: ['B2', 'F'],
};

export function getMatchUpdate(match: MatchSource, statuses: SourceStatus): string | undefined {
  let keys: string[];
  if (match.tournament) {
    const key = match.id.startsWith('fipav-CIB') ? 'cups:fipav'
      : match.id.startsWith('legavolley-cup-') ? 'cups:lega-m'
        : match.id.startsWith('lvf-') ? 'cups:lega-f'
          : match.id.startsWith('cev-champions-league-') ? 'cups:cev-champions'
            : match.id.startsWith('cev-cev-volleyball-') ? 'cups:cev-other'
              : undefined;
    keys = key ? [key] : [];
    const legacyCup = match.id.match(/^legavolley-cup-(1015|1016|1017)-/);
    if (legacyCup && (match.id.includes('-legacy-') || match.detailUrl?.startsWith('https://ww2.legavolley.it/'))) {
      keys.push(`cups:lega-m-legacy:${legacyCup[1]}`);
    }
  } else {
    const source = competitionSources[match.competition];
    if (!source || !match.group) return undefined;
    const [series, gender] = source;
    const group = match.group;
    keys = [`calendar:${series}:${gender}:${group}`];
    if (match.competition === 'a1f' || match.competition === 'a2f') {
      keys.push(`league:${match.competition}`);
    } else if (gender === 'M' && ['A1', 'A2', 'A3'].includes(series)) {
      keys.push(`league:${series}:${gender}:${group}`);
      if (match.detailUrl?.startsWith('https://ww2.legavolley.it/')) {
        keys.push(`league-legacy:${series}:${gender}:${group}`);
      }
    } else if (['B', 'B1', 'B2'].includes(series)) {
      keys.push(`pallavolo-calendar:${series}:${gender}:${group}`);
    }
  }
  const updates = keys.map(key => statuses[key]?.updatedAt).filter((value): value is string =>
    Boolean(value) && Number.isFinite(Date.parse(value))
  );
  // In Serie B la seconda fonte sostituisce la prima quando non risponde: vale la lettura più recente.
  const replaces = !match.tournament && ['bm', 'b1f', 'b2f'].includes(match.competition);
  return updates.length ? updates.reduce((chosen, value) =>
    (Date.parse(value) < Date.parse(chosen)) !== replaces ? value : chosen
  ) : undefined;
}

export function formatMatchUpdate(updatedAt: string): string {
  const parts = new Intl.DateTimeFormat('it-IT', {
    timeZone: 'Europe/Rome',
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(updatedAt));
  const value = (type: Intl.DateTimeFormatPartTypes) => parts.find(part => part.type === type)?.value;
  return `${value('day')}/${value('month')}/${value('year')} - ${value('hour')}:${value('minute')}`;
}
