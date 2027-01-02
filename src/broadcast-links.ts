const broadcasterUrls: Record<string, string> = {
  dazn: 'https://www.dazn.com/it-IT',
  'rai sport': 'https://www.raiplay.it/dirette/raisport',
  raiplay: 'https://www.raiplay.it/dirette/raisport',
  vbtv: 'https://tv.volleyballworld.com/',
  'volleyball world tv': 'https://tv.volleyballworld.com/',
  'youtube legavolley': 'https://www.youtube.com/@LegaVolley',
  'youtube lvf': 'https://www.youtube.com/@legavolleyfemminile/streams',
  'tiktok-lvf': 'https://www.tiktok.com/@legavolleyfemminile',
  awsn: 'https://www.awsn.tv/',
  sportcast: 'https://sportcast.com.tw/',
  'tv start': 'https://tvstart.ru/',
  a3live: 'https://a3live.federvolley.it/',
  'spike volley': 'https://www.spikevolley.it/',
};

export function getBroadcastUrl(label: string, matchId: string, competition: string): string | undefined {
  const name = label.trim().toLowerCase();
  if (name === 'youtube' && matchId.startsWith('lvf-') && (competition === 'a1f' || competition === 'a2f')) {
    return broadcasterUrls['youtube lvf'];
  }
  return Object.prototype.hasOwnProperty.call(broadcasterUrls, name) ? broadcasterUrls[name] : undefined;
}
