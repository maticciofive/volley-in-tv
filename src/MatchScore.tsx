import { ExternalLink } from 'lucide-react';
import { getOfficialMatchDetailUrl } from './match-details';
import type { LiveScore } from './live-score';

interface MatchScoreProps {
  result?: { homeSets: number; awaySets: number; setPoints?: { home: number; away: number }[] };
  liveScore?: LiveScore;
  detailUrl?: string;
}

export function MatchScore({ result, liveScore, detailUrl }: MatchScoreProps) {
  if (result) {
    const officialUrl = getOfficialMatchDetailUrl(detailUrl);
    return (
      <div className="mt-2 flex flex-col items-center gap-1 text-center">
        <span className="inline-flex items-center rounded-lg bg-green-100 border border-green-300 px-4 py-1 text-2xl sm:text-3xl font-black text-green-800">
          {result.homeSets} - {result.awaySets}
        </span>
        {result.setPoints && result.setPoints.length > 0 && (
          <span className="text-xs text-gray-600">
            Set: {result.setPoints.map(set => `${set.home}-${set.away}`).join(', ')}
          </span>
        )}
        {officialUrl && (
          <a href={officialUrl} target="_blank" rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:underline">
            Dettagli partita <ExternalLink size={12} />
          </a>
        )}
      </div>
    );
  }
  if (!liveScore) return null;
  return (
    <div className="mt-2 flex flex-col items-center gap-1 text-center" aria-live="polite">
      <span className="text-xs font-bold text-red-700">● IN DIRETTA</span>
      <span className="inline-flex items-center rounded-lg border border-red-300 bg-red-100 px-4 py-1 text-2xl sm:text-3xl font-black text-red-800 motion-safe:animate-[live-score-pulse_1.5s_ease-in-out_infinite]">
        {liveScore.homeSets} - {liveScore.awaySets}
      </span>
      {liveScore.setPoints && liveScore.setPoints.length > 0 && (
        <span className="text-xs text-gray-600">
          Set: {liveScore.setPoints.map(set => `${set.home}-${set.away}`).join(', ')}
        </span>
      )}
      {liveScore.currentSet && (
        <span className="text-lg font-semibold text-gray-700">
          Set {liveScore.currentSet.number}: {liveScore.currentSet.homePoints} - {liveScore.currentSet.awayPoints}
        </span>
      )}
    </div>
  );
}
