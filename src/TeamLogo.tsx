import { useState } from 'react';
import { getOriginalLogoUrl, getTeamInitials, getTeamLogoUrl } from './team-logos';

/** Logo della squadra. Le iniziali tengono il posto durante il caricamento e se l'immagine non arriva. */
export function TeamLogo({ competition, teamId, name, size = 'md' }: {
  competition: string;
  teamId: string | undefined;
  name: string;
  size?: 'sm' | 'md';
}) {
  const url = getTeamLogoUrl(competition, teamId);
  const [loadedUrl, setLoadedUrl] = useState<string>();
  const [failed, setFailed] = useState<string[]>([]);
  if (!url) return null;
  const source = [url, getOriginalLogoUrl(url)].find(item => item && !failed.includes(item));
  const loaded = source !== undefined && loadedUrl === source;
  const box = size === 'sm' ? 'h-4 w-4 text-[7px]' : 'h-6 w-6 text-[10px]';
  return (
    <span aria-hidden="true" className={`relative inline-grid shrink-0 place-items-center ${box} ${loaded
      ? '' : 'rounded-full bg-white font-black leading-none text-gray-700 ring-1 ring-gray-300'}`}>
      {!loaded && getTeamInitials(name)}
      {source && (
        <img
          key={source}
          src={source}
          alt=""
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          // Un'immagine già in memoria può essere pronta prima che React ascolti l'evento.
          ref={image => { if (image?.complete && image.naturalWidth > 0) setLoadedUrl(source); }}
          onLoad={() => setLoadedUrl(source)}
          onError={() => setFailed(previous => [...previous, source])}
          className={`absolute inset-0 h-full w-full object-contain ${loaded ? 'logo-squadra' : 'opacity-0'}`}
        />
      )}
    </span>
  );
}
