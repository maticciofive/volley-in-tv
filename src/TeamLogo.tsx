import { useState } from 'react';
import { getTeamInitials, getTeamLogoUrl } from './team-logos';

/** Logo della squadra; se l'immagine non si carica, mostra le iniziali. */
export function TeamLogo({ competition, teamId, name, size = 'md' }: {
  competition: string;
  teamId: string | undefined;
  name: string;
  size?: 'sm' | 'md';
}) {
  const url = getTeamLogoUrl(competition, teamId);
  const [failedUrl, setFailedUrl] = useState<string>();
  if (!url) return null;
  if (failedUrl === url) {
    return (
      <span
        aria-hidden="true"
        className={`grid shrink-0 place-items-center rounded-full bg-white font-black leading-none text-gray-700 ring-1 ring-gray-300 ${size === 'sm' ? 'h-4 w-4 text-[7px]' : 'h-6 w-6 text-[10px]'}`}
      >
        {getTeamInitials(name)}
      </span>
    );
  }
  return (
    <img
      src={url}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailedUrl(url)}
      className={`shrink-0 object-contain ${size === 'sm' ? 'h-4 w-4' : 'h-6 w-6'}`}
    />
  );
}
