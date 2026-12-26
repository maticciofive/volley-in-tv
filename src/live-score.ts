interface LiveScoreMatch {
  competition: string;
  date: string;
  time: string;
  tournament?: string;
  restingTeam?: string;
  result?: { homeSets: number; awaySets: number };
}

const sources = new Map<string, string>([
  ['superlega', 'https://www.legavolley.it/livescore/'],
  ['a2m', 'https://www.legavolley.it/livescore/'],
  ['a3m', 'https://www.legavolley.it/livescore/'],
  ['a1f', 'https://ww2.legavolleyfemminile.it/MobileRisultatiOnline.asp?id=1'],
  ['a2f', 'https://ww2.legavolleyfemminile.it/MobileRisultatiOnline.asp?id=2'],
  ['a3f', 'https://a3live.federvolley.it/'],
  ['bm', 'https://www.federvolley.it/livescore-serieb'],
  ['b1f', 'https://www.federvolley.it/livescore-serieb'],
  ['b2f', 'https://www.federvolley.it/livescore-serieb'],
]);

export function getOfficialLiveScoreUrl(match: LiveScoreMatch, now: string): string | undefined {
  if (match.result || match.restingTeam || match.tournament ||
      !/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d$/.test(now) ||
      !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(match.time) ||
      match.date !== now.slice(0, 10) || match.time > now.slice(11)) return undefined;
  return sources.get(match.competition);
}
