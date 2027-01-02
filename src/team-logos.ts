// Loghi della Lega maschile: versioni da 300 pixel pubblicate dallo stesso sito. Gli originali arrivano a 5900×8300.
const superlega: Record<string, string> = {
  '8138': 'https://www.legavolley.it/wp-content/uploads/2021/09/PWM_Logo_fondo-blu-no-profilo-1-300x163.png',
  '3711': 'https://www.legavolley.it/wp-content/uploads/2018/07/LUBEVolley-2018-OK-positivo.jpg',
  '10868': 'https://www.legavolley.it/wp-content/uploads/2022/09/1_Cuneo_Volley_PNG-237x300.png',
  '7506': 'https://volleybox.net/media/upload/teams/1743939683pf6Wj.png',
  '10433': 'https://www.legavolley.it/wp-content/uploads/2023/09/Logo-Cisterna-300x300.jpg',
  '7646': 'https://volleybox.net/media/upload/teams/1685893526V3RE2.png',
  '7647': 'https://www.legavolley.it/wp-content/uploads/2025/10/Monza_COLORE_PNG-300x240.png',
  '7290': 'https://www.legavolley.it/wp-content/uploads/2025/11/Perugia_COLORE_AI-300x229.png',
  '8616': 'https://www.legavolley.it/wp-content/uploads/2026/11/Piacenza_COLORE_ROSSO_BLU_verticale-300x300.png',
  '1669': 'https://www.legavolley.it/wp-content/uploads/2024/09/trebto-1-300x123.jpg',
  '9159': 'https://www.legavolley.it/wp-content/uploads/2023/10/VErona-300x300.png',
  '11472': 'https://volleybox.net/media/upload/teams/1637850230dG0Ni.png',
};

const a2m: Record<string, string> = {
  '11605': 'https://www.legavolley.it/wp-content/uploads/2026/07/BELLUNO-VOLLEY-vert.png',
  '7652': 'https://www.legavolley.it/wp-content/uploads/2019/09/1Atlantide_Logo2019_scudoNuovo-240x300.png',
  '10550': 'https://www.legavolley.it/wp-content/uploads/2026/01/Logo-Essence-Hotels-Fano-Virtus-1-300x79.png',
  '11657': 'https://www.legavolley.it/wp-content/uploads/2026/10/Gioia-300x212.png',
  '10874': 'https://www.legavolley.it/wp-content/uploads/2018/07/1NuovoLagonegro.png',
  '10027': 'https://www.legavolley.it/wp-content/uploads/2025/07/PRC-nuovo-logo-25-300x225.png',
  '11466': 'https://www.legavolley.it/wp-content/uploads/2019/10/1LOGOSociet%C3%A0-MG-VIDEX-PALLAVOLO-2016-277x300.png',
  '10549': 'https://www.legavolley.it/wp-content/uploads/2026/07/A2_Macerata-300x296.jpeg',
  '10439': 'https://www.legavolley.it/wp-content/uploads/2026/07/A2_Napoli-300x193.png',
  '11658': 'https://www.legavolley.it/wp-content/uploads/2026/07/A2_Palmi-300x300.png',
  '11660': 'https://www.legavolley.it/wp-content/uploads/2026/07/A2_Pineto_2026-267x300.png',
  '11659': 'https://www.legavolley.it/wp-content/uploads/2026/07/A2_PortoViro-260x300.png',
  '11476': 'https://www.legavolley.it/wp-content/uploads/2026/07/A2_ReggioEmilia-264x300.png',
  '11474': 'https://www.legavolley.it/wp-content/uploads/2025/07/REGGIO-CALABRIA.png',
};

const a3m: Record<string, string> = {
  '10296': 'https://www.legavolley.it/wp-content/uploads/2024/08/logo-Pallavolo-La-Bollente-sfondo-scuro-300x300.png',
  '10546': 'https://www.legavolley.it/wp-content/uploads/2026/10/AgroPontino-212x300.jpg',
  '10195': 'https://www.legavolley.it/wp-content/uploads/2026/07/A3_Altotevere-150x300.png',
  '11606': 'https://www.legavolley.it/wp-content/uploads/2026/07/A3_Brugherio-300x300.png',
  '10295': 'https://www.legavolley.it/wp-content/uploads/2024/10/cagliari-236x300.png',
  '10559': 'https://www.legavolley.it/wp-content/uploads/2026/07/A3_CapoDiLeuca-300x300.png',
  '11479': 'https://www.legavolley.it/wp-content/uploads/2026/07/A3_Ciri%C3%A8-300x267.png',
  '11609': 'https://www.legavolley.it/wp-content/uploads/2026/07/A3_Corigliano.jpg',
  '10753': 'https://www.legavolley.it/wp-content/uploads/2026/07/A3_Galatone-1-285x300.png',
  '10457': 'https://www.legavolley.it/wp-content/uploads/2026/07/A3_Mantova-300x273.png',
  '11471': 'https://www.legavolley.it/wp-content/uploads/2019/09/1-libertasBRIANZA-267x300.jpg',
  '11482': 'https://www.legavolley.it/wp-content/uploads/2026/07/A3_Sassuolo-300x258.png',
  '10158': 'https://www.legavolley.it/wp-content/uploads/2026/07/A3_Savigliano-300x213.png',
  '10751': 'https://www.legavolley.it/wp-content/uploads/2025/10/Trebaseleghe-170x300.jpg',
  '11483': 'https://www.legavolley.it/wp-content/uploads/2026/07/A3_Taviano-300x300.png',
  '11608': 'https://www.legavolley.it/wp-content/uploads/2025/09/Terni-300x300.png',
  '11480': 'https://www.legavolley.it/wp-content/uploads/2026/07/A3_ViboValentia-300x233.png',
  '11607': 'https://www.legavolley.it/wp-content/uploads/2025/10/Folgore-Positivo-293x300.png',
  '10291': 'https://www.legavolley.it/wp-content/uploads/2026/07/A3_Sarroch-300x300.png',
  '8708': 'https://www.legavolley.it/wp-content/uploads/2026/09/Modica-203x300.png',
  '10456': 'https://www.legavolley.it/wp-content/uploads/2026/10/AgroPontino-212x300.jpg',
  '8614': 'https://www.legavolley.it/wp-content/uploads/2026/07/A3_CapoDiLeuca-300x300.png',
};

const a1f: Record<string, string> = {
  '11467': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710972',
  '10865': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710945',
  '11469': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710971',
  '9160': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710944',
  '11655': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710947',
  '7447': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710948',
  '7650': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710949',
  '10895': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710946',
  '9005': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710950',
  '8026': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710951',
  '10863': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710952',
  '7300': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710953',
  '8442': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710954',
  '7706': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710955',
};

const a2f: Record<string, string> = {
  '11465': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710973',
  '10665': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710956',
  '10721': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710959',
  '10566': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710957',
  '10876': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710958',
  '10064': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710961',
  '8632': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710960',
  '11690': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710968',
  '10537': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710962',
  '10274': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710964',
  '10673': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710965',
  '10762': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710966',
  '10932': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710967',
  '10939': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710963',
  '10929': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710969',
  '11656': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710970',
  '11464': 'https://ww5.legavolleyfemminile.it/imgSocietaSquadra.aspx?idImg=710974',
};

const volleybox: Record<string, string> = {
  '10411': 'https://volleybox.net/media/upload/teams/16396707652PjBS.png',
  '10920': 'https://volleybox.net/media/upload/teams/1786089838l69sW.png',
  '11523': 'https://volleybox.net/media/upload/teams/1752069676caO9d.png',
  '10945': 'https://volleybox.net/media/upload/teams/1796819065KATb1.png',
  '11614': 'https://volleybox.net/media/upload/teams/1752839589zr1Sg.png',
  '11686': 'https://volleybox.net/media/upload/teams/1784977650C6iNe.png',
  '11527': 'https://volleybox.net/media/upload/teams/1796822852KRU7w.png',
  '10788': 'https://volleybox.net/media/upload/teams/1796818919Khu8e.png',
  '25531': 'https://volleybox.net/media/upload/teams/1767693510d7e6x.png',
  '6410': 'https://volleybox.net/media/upload/teams/1752665270CBB6F.png',
  '8273': 'https://volleybox.net/media/upload/teams/1796818974DB9Wl.png',
  '16272': 'https://volleybox.net/media/upload/teams/1751892380l3Byl.png',
  '39679': 'https://volleybox.net/media/upload/teams/1796822852KRU7w.png',
  '25629': 'https://volleybox.net/media/upload/teams/1741844272m1Vjs.png',
  '21202': 'https://volleybox.net/media/upload/teams/17968192281DVDJ.png',
  '13350': 'https://volleybox.net/media/upload/teams/1796822242NSz5K.png',
};

export function getTeamLogoUrl(competition: string, teamId: string | undefined): string | undefined {
  if (!teamId) return undefined;
  const map = competition === 'superlega' ? superlega
    : competition === 'a2m' ? a2m
      : competition === 'a3m' ? a3m
        : competition === 'a1f' ? a1f
          : competition === 'a2f' ? a2f
            : competition === 'bm' || competition === 'b1f' || competition === 'b2f' || competition === 'a3f'
              ? volleybox
              : undefined;
  return map?.[teamId];
}

/** Il logo originale, se la versione ridotta non è più disponibile. */
export function getOriginalLogoUrl(url: string): string | undefined {
  const original = url.replace(/-\d{2,3}x\d{2,3}(\.\w+)$/, '$1');
  return original === url ? undefined : original;
}

export function getTeamInitials(name: string): string {
  return name
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(word => word[0])
    .join('')
    .toUpperCase();
}

export function getShortTeamName(name: string, maxLength = 24): string {
  if (name.length <= maxLength) return name;
  const words = name
    .replace(/\b(?:Voley|Volleyball|Volley|Pallavolo|Pallavolo\s+Femminile|SSD|SRL|ASD)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);
  const compact = words.length > 1
    ? `${words[0]} ${words.slice(1).map(word => word[0] ?? '').join('').slice(0, 5)}`
    : words[0] ?? name;
  return compact.length <= maxLength ? compact : `${compact.slice(0, maxLength - 1)}…`;
}
