import { createContext, memo, useContext, useDeferredValue, useId, useState, useMemo, useEffect, useCallback, useRef } from 'react';
import {
  Tv, Calendar, ExternalLink, Monitor, Filter,
  ChevronDown, ChevronUp, Search, ChevronLeft, ChevronRight, RefreshCw, Star, X
} from 'lucide-react';
import { getRosterUrl } from './rosters';
import { scheduleCalendarRefresh } from './calendar-refresh';
import { getClubChannelUrl } from './club-channels';
import { formatMatchUpdate, getMatchUpdate, type SourceStatus } from './match-update';
import { buildTeamCatalog, findSelectedTeam, searchTeamCatalog, teamKey } from './team-search';
import { getRecentMatchDates, getUpcomingMatchDates } from './calendar-history';
import { formatDateKey, generateDateRange, getCalendarCounts, getCalendarWeekStarts, getWeekStartForDate, isCalendarDate } from './calendar-navigation';
import { getBroadcastUrl } from './broadcast-links';
import { getRepresentativeScore, getRomeDateTime, roundForecastProbabilities } from './forecast';
import { getOfficialMatchDetailUrl } from './match-details';
import { getCurrentLiveScore, getLiveMatches, getOfficialLiveScoreUrl, isLiveScore, type LiveScore } from './live-score';
import { getForecastSnapshot, isForecastSnapshot, type ForecastSnapshot } from './forecast-snapshots';
import { getTeamSnapshot, isTeamSnapshot, saveTeamSnapshots, type TeamSnapshot } from './team-snapshots';
import { MatchScore } from './MatchScore';
import { LiveMatchCards, LiveTicker } from './LiveTicker';
import { MatchSummary } from './MatchSummary';
import { getShortTeamName, getTeamLogoUrl } from './team-logos';
import { associateLiveScores, readFipavEvents, readMenEvents, readWomenEvents } from './live-feed';
import { readCachedFeed, writeCachedFeed } from './feed-cache';
import { loadVerifiedFeed } from './feed-loader';
import { isMatchdayControlActive } from './matchday-window';
import { followedMatchKey, readFollowedMatches, writeFollowedMatches, type FollowedMatch } from './followed-matches';
import { getFavoritePlayedMatches, getFavoriteUpcomingMatches, readFavoriteTeams, writeFavoriteTeams, type FavoriteTeam } from './favorite-teams';
import { currentYoutubeHighlights, currentYoutubeVideo, isYoutubeHighlight, isYoutubeLabel, isYoutubeLive, isYoutubeVideo, readYoutubeUpcoming, youtubeCountdown, type YoutubeHighlight, type YoutubeLiveStatus, type YoutubeVideo } from './youtube-streams';

// ==================== TYPES ====================
interface Match {
  id: string;
  date: string;
  time: string;
  home: string;
  away: string;
  homeTeamId?: string;
  awayTeamId?: string;
  venue: string;
  competition: CompetitionKey;
  group?: string;
  round: string;
  tournament?: string;
  restingTeam?: string;
  tv?: string;
  streaming?: string[];
  detailUrl?: string;
  forecastSnapshot?: ForecastSnapshot;
  teamSnapshot?: TeamSnapshot;
  liveScore?: LiveScore;
  youtube?: YoutubeVideo;
  youtubeAlternates?: YoutubeVideo[];
  youtubeHighlights?: YoutubeHighlight[];
  result?: {
    homeSets: number;
    awaySets: number;
    setPoints?: { home: number; away: number }[];
  };
}

interface RecentResult {
  date: string;
  time: string;
  opponent: string;
  teamSets: number;
  opponentSets: number;
  isHome: boolean;
}

interface StandingTeam {
  id: string;
  name: string;
  position: number;
  points: number;
  played: number;
  won: number;
  lost: number;
  recent: RecentResult[];
}

interface StandingsTable {
  competition: CompetitionKey;
  series: string;
  gender: 'M' | 'F';
  group: string;
  groupName: string;
  title: string;
  url: string;
  teams: StandingTeam[];
}

type CompetitionKey =
  | 'superlega'
  | 'a1f'
  | 'a2m'
  | 'a2f'
  | 'a3m'
  | 'a3f'
  | 'bm'
  | 'b1f'
  | 'b2f';

interface TeamSelection {
  competition: CompetitionKey;
  group?: string;
  id: string;
  name: string;
}

interface Competition {
  key: CompetitionKey;
  name: string;
  shortName: string;
  gender: 'M' | 'F';
  level: string;
  color: string;
  bgColor: string;
  borderColor: string;
  broadcastSummary: string;
  broadcastLinks: { label: string; url: string }[];
  federvolleyUrl: string;
  groups: string[];
}

interface CalendarFeed {
  generatedAt: string;
  matches: Match[];
  standings: StandingsTable[];
  sourceStatus?: SourceStatus;
}

const ForecastContext = createContext<{
  now: string;
  liveScores: Map<string, LiveScore>;
  clockNow: number;
  youtubeLive?: YoutubeLiveStatus;
  teamSnapshots: Map<string, TeamSnapshot>;
} | null>(null);

const FollowedMatchesContext = createContext<{
  keys: Set<string>;
  toggle: (match: FollowedMatch) => void;
} | null>(null);

// ==================== COMPETITIONS ====================
const competitions: Competition[] = [
  {
    key: 'superlega',
    name: 'SuperLega Credem Banca',
    shortName: 'SuperLega',
    gender: 'M', level: 'A1',
    color: 'text-blue-700', bgColor: 'bg-blue-50', borderColor: 'border-blue-200',
    broadcastSummary: 'VBTV per tutte le partite; alcune gare anche su DAZN (in abbonamento) e Rai Sport.',
    broadcastLinks: [
      { label: 'VBTV', url: 'https://tv.volleyballworld.com/' },
      { label: 'DAZN', url: 'https://www.dazn.com/it-IT' },
      { label: 'RaiPlay', url: 'https://www.raiplay.it/dirette/raisport' },
    ],
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/A1/M/U',
    groups: ['Girone Unico'],
  },
  {
    key: 'a1f',
    name: 'Serie A1 Femminile',
    shortName: 'A1 Femm.',
    gender: 'F', level: 'A1',
    color: 'text-pink-700', bgColor: 'bg-pink-50', borderColor: 'border-pink-200',
    broadcastSummary: 'DAZN per tutte le partite; alcune gare anche su Rai Sport e YouTube LVF.',
    broadcastLinks: [
      { label: 'DAZN', url: 'https://www.dazn.com/it-IT' },
      { label: 'YouTube LVF', url: 'https://www.youtube.com/@legavolleyfemminile/streams' },
      { label: 'RaiPlay', url: 'https://www.raiplay.it/dirette/raisport' },
    ],
    federvolleyUrl: 'https://www.legavolleyfemminile.it/calendario',
    groups: ['Girone Unico'],
  },
  {
    key: 'a2m',
    name: 'Serie A2 Maschile',
    shortName: 'A2 Masch.',
    gender: 'M', level: 'A2',
    color: 'text-indigo-700', bgColor: 'bg-indigo-50', borderColor: 'border-indigo-200',
    broadcastSummary: 'Tutte le partite su DAZN in chiaro.',
    broadcastLinks: [
      { label: 'DAZN', url: 'https://www.dazn.com/it-IT' },
    ],
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/A2/M/U',
    groups: ['Girone Unico'],
  },
  {
    key: 'a2f',
    name: 'Serie A2 Femminile',
    shortName: 'A2 Femm.',
    gender: 'F', level: 'A2',
    color: 'text-rose-700', bgColor: 'bg-rose-50', borderColor: 'border-rose-200',
    broadcastSummary: 'Tutte le partite su DAZN in chiaro; alcune anche sul canale YouTube LVF.',
    broadcastLinks: [
      { label: 'DAZN', url: 'https://www.dazn.com/it-IT' },
      { label: 'YouTube LVF', url: 'https://www.youtube.com/@legavolleyfemminile/streams' },
    ],
    federvolleyUrl: 'https://www.legavolleyfemminile.it/calendario',
    groups: ['Girone Unico'],
  },
  {
    key: 'a3m',
    name: 'Serie A3 Maschile',
    shortName: 'A3 Masch.',
    gender: 'M', level: 'A3',
    color: 'text-violet-700', bgColor: 'bg-violet-50', borderColor: 'border-violet-200',
    broadcastSummary: 'Dirette sul canale YouTube ufficiale Lega Pallavolo Serie A.',
    broadcastLinks: [
      { label: 'YouTube LegaVolley', url: 'https://www.youtube.com/@LegaVolley' },
    ],
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/A3/M/A',
    groups: ['Girone A', 'Girone B'],
  },
  {
    key: 'a3f',
    name: 'Serie A3 Femminile',
    shortName: 'A3 Femm.',
    gender: 'F', level: 'A3',
    color: 'text-fuchsia-700', bgColor: 'bg-fuchsia-50', borderColor: 'border-fuchsia-200',
    broadcastSummary: 'Per la stagione 2026/27, tutte le 112 gare sono trasmesse su A3Live e sul canale YouTube FIPAV.',
    broadcastLinks: [
      { label: 'A3Live', url: 'https://a3live.federvolley.it/' },
      { label: 'YouTube FIPAV', url: 'https://www.youtube.com/playlist?list=PLOYpNYgTaUGI' },
      { label: 'Annuncio FIPAV', url: 'https://www.federvolley.it/al-il-campionato-di-serie-a3-femminile-live-tutte-le-gare' },
    ],
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/A3/F',
    groups: ['Girone A', 'Girone B'],
  },
  {
    key: 'bm',
    name: 'Serie B Maschile',
    shortName: 'B Masch.',
    gender: 'M', level: 'B',
    color: 'text-emerald-700', bgColor: 'bg-emerald-50', borderColor: 'border-emerald-200',
    broadcastSummary: 'La diretta dipende dalla squadra: canale YouTube del club oppure Spike Volley, quando disponibile.',
    broadcastLinks: [
      { label: 'Spike Volley', url: 'https://www.spikevolley.it/' },
    ],
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/B/M',
    groups: Array.from({ length: 8 }, (_, i) => `Girone ${String.fromCharCode(65 + i)}`),
  },
  {
    key: 'b1f',
    name: 'Serie B1 Femminile',
    shortName: 'B1 Femm.',
    gender: 'F', level: 'B1',
    color: 'text-teal-700', bgColor: 'bg-teal-50', borderColor: 'border-teal-200',
    broadcastSummary: 'La diretta dipende dalla squadra: canale YouTube del club oppure Spike Volley, quando disponibile.',
    broadcastLinks: [
      { label: 'Spike Volley', url: 'https://www.spikevolley.it/' },
    ],
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/B1/F',
    groups: Array.from({ length: 4 }, (_, i) => `Girone ${String.fromCharCode(65 + i)}`),
  },
  {
    key: 'b2f',
    name: 'Serie B2 Femminile',
    shortName: 'B2 Femm.',
    gender: 'F', level: 'B2',
    color: 'text-cyan-700', bgColor: 'bg-cyan-50', borderColor: 'border-cyan-200',
    broadcastSummary: 'La diretta dipende dalla squadra: canale YouTube del club oppure Spike Volley, quando disponibile.',
    broadcastLinks: [
      { label: 'Spike Volley', url: 'https://www.spikevolley.it/' },
    ],
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/B2/F',
    groups: [...Array.from({ length: 9 }, (_, i) => `Girone ${String.fromCharCode(65 + i)}`), 'Girone L'],
  },
];

// ==================== MATCHES - DATE CORRETTE ====================
const matches: Match[] = [
  // ===== SUPERLEGA - G.12 (26-27 dicembre 2026) =====
  // Sabato 26 dicembre - 5 gare
  { id: 'sl-72', date: '2026-12-26', time: '17:00', home: 'Tinet Prata di Pordenone', away: 'Pallavolo Padova', venue: 'Palazzetto Crisafulli, Pordenone', competition: 'superlega', round: 'G.12', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-71', date: '2026-12-26', time: '18:00', home: 'Acqua Sant\'Anna Cuneo', away: 'Valsa Group Modena', venue: 'Palazzetto dello Sport, Cuneo', competition: 'superlega', round: 'G.12', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-70', date: '2026-12-26', time: '18:00', home: 'Cisterna Volley', away: 'Sir Susa Scrai Perugia', venue: 'Palasport, Cisterna di Latina', competition: 'superlega', round: 'G.12', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-68', date: '2026-12-26', time: '18:30', home: 'Cucine Lube Civitanova', away: 'Rana Verona', venue: 'Eurosuole Forum, Civitanova Marche', competition: 'superlega', round: 'G.12', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-67', date: '2026-12-26', time: '19:00', home: 'Gas Sales Bluenergy Piacenza', away: 'Itas Trentino', venue: 'PalaBanca, Piacenza', competition: 'superlega', round: 'G.12', tv: 'VBTV', streaming: ['VBTV'] },
  // Domenica 27 dicembre - 1 posticipo
  { id: 'sl-69', date: '2026-12-27', time: '18:00', home: 'Allianz Milano', away: 'Vero Volley Monza', venue: 'Allianz Cloud, Milano', competition: 'superlega', round: 'G.12', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },

  // ===== A1 FEMMINILE - G.16 (26 dicembre 2026) =====
  // Sabato 26 dicembre - 7 gare
  { id: 'a1f-3110', date: '2026-12-26', time: '16:00', home: 'CBF Balducci HR Macerata', away: 'Omag Consolini Volley 1907', venue: 'Palasport Fontescodella, Macerata', competition: 'a1f', round: 'G.16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3112', date: '2026-12-26', time: '17:00', home: 'Prosecco Doc A.Carraro Imoco', away: 'CDA Volley Talmassons', venue: 'PalaVerde, Villorba', competition: 'a1f', round: 'G.16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3107', date: '2026-12-26', time: '18:00', home: 'Igor Gorgonzola Novara', away: 'Numia Vero Volley Milano', venue: 'Unipol Forum, Assago', competition: 'a1f', round: 'G.16', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'a1f-3109', date: '2026-12-26', time: '20:00', home: 'Choruslife Volley Bergamo', away: 'Laica Uyba Busto Arsizio', venue: 'Choruslife Arena, Bergamo', competition: 'a1f', round: 'G.16', tv: 'DAZN', streaming: ['VBTV', 'DAZN'] },
  { id: 'a1f-3111', date: '2026-12-26', time: '15:30', home: 'Il Bisonte Firenze', away: 'Savino Del Bene Scandicci', venue: 'Pala Big Mat, Firenze', competition: 'a1f', round: 'G.16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3108', date: '2026-12-26', time: '17:00', home: 'Megabox Ond.Savio Vallefoglia', away: 'Banca Valsabbina Millennium', venue: 'PalaMegabox, Pesaro', competition: 'a1f', round: 'G.16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3106', date: '2026-12-26', time: '18:00', home: 'Reale Mutua Fenera Chieri', away: 'Granda Volley', venue: 'PalaFenera, Chieri', competition: 'a1f', round: 'G.16', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },

  // ===== A2 MASCHILE - G.11 (27 dicembre 2026) =====
  { id: 'a2m-g11-1', date: '2026-12-27', time: '18:00', home: 'Yuasa Battery Grottazzolina', away: 'Associati Fisiomed Macerata', venue: 'Palasport, Grottazzolina', competition: 'a2m', round: 'G.11', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g11-2', date: '2026-12-27', time: '18:00', home: 'Abba Pineto', away: 'Union Napoli', venue: 'Palasport, Pineto', competition: 'a2m', round: 'G.11', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g11-3', date: '2026-12-27', time: '18:00', home: 'Consoli Sferc Brescia', away: 'Conad Reggio Emilia', venue: 'Palasport, Brescia', competition: 'a2m', round: 'G.11', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g11-4', date: '2026-12-27', time: '18:00', home: 'Essence Hotels Fano', away: 'Consar Ravenna', venue: 'Palasport, Fano', competition: 'a2m', round: 'G.11', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g11-5', date: '2026-12-27', time: '18:00', home: 'Domotek Reggio Calabria', away: 'Sviluppo Sud Palmi', venue: 'Palasport, Reggio Calabria', competition: 'a2m', round: 'G.11', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g11-6', date: '2026-12-27', time: '18:00', home: 'Belluno Volley', away: 'Alva Inox Porto Viro', venue: 'Palasport, Belluno', competition: 'a2m', round: 'G.11', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g11-7', date: '2026-12-27', time: '18:00', home: 'JV Gioia del Colle', away: 'Rinascita Lagonegro', venue: 'Palasport, Gioia del Colle', competition: 'a2m', round: 'G.11', tv: 'DAZN', streaming: ['DAZN'] },

  // ===== A2 MASCHILE - G.12 (3 gennaio 2027) =====
  { id: 'a2m-g12-1', date: '2027-01-03', time: '18:00', home: 'Virtus Volley Napoli', away: 'Consar Ravenna', venue: 'Palasport, Napoli', competition: 'a2m', round: 'G.12', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g12-2', date: '2027-01-03', time: '18:00', home: 'Associati Fisiomed Macerata', away: 'Consoli Sferc Brescia', venue: 'Palasport, Macerata', competition: 'a2m', round: 'G.12', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g12-3', date: '2027-01-03', time: '18:00', home: 'Alva Inox Porto Viro', away: 'Abba Pineto', venue: 'Palasport, Porto Viro', competition: 'a2m', round: 'G.12', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g12-4', date: '2027-01-03', time: '18:00', home: 'Essence Hotels Fano', away: 'Conad Reggio Emilia', venue: 'Palasport, Fano', competition: 'a2m', round: 'G.12', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g12-5', date: '2027-01-03', time: '18:00', home: 'Belluno Volley', away: 'Domotek Reggio Calabria', venue: 'Palasport, Belluno', competition: 'a2m', round: 'G.12', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g12-6', date: '2027-01-03', time: '18:00', home: 'JV Gioia del Colle', away: 'Yuasa Battery Grottazzolina', venue: 'Palasport, Gioia del Colle', competition: 'a2m', round: 'G.12', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g12-7', date: '2027-01-03', time: '18:00', home: 'Sviluppo Sud Palmi', away: 'Rinascita Lagonegro', venue: 'Palasport, Palmi', competition: 'a2m', round: 'G.12', tv: 'DAZN', streaming: ['DAZN'] },

  // ===== A2 MASCHILE - G.13 (6 gennaio 2027) =====
  { id: 'a2m-g13-1', date: '2027-01-06', time: '18:00', home: 'Yuasa Battery Grottazzolina', away: 'Virtus Volley Napoli', venue: 'Palasport, Grottazzolina', competition: 'a2m', round: 'G.13', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g13-2', date: '2027-01-06', time: '18:00', home: 'Abba Pineto', away: 'Belluno Volley', venue: 'Palasport, Pineto', competition: 'a2m', round: 'G.13', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g13-3', date: '2027-01-06', time: '18:00', home: 'Consoli Sferc Brescia', away: 'JV Gioia del Colle', venue: 'Palasport, Brescia', competition: 'a2m', round: 'G.13', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g13-4', date: '2027-01-06', time: '18:00', home: 'Consar Ravenna', away: 'Sviluppo Sud Palmi', venue: 'Palasport, Ravenna', competition: 'a2m', round: 'G.13', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g13-5', date: '2027-01-06', time: '18:00', home: 'Rinascita Lagonegro', away: 'Essence Hotels Fano', venue: 'Palasport, Lagonegro', competition: 'a2m', round: 'G.13', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g13-6', date: '2027-01-06', time: '18:00', home: 'Conad Reggio Emilia', away: 'Associati Fisiomed Macerata', venue: 'Palasport, Reggio Emilia', competition: 'a2m', round: 'G.13', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g13-7', date: '2027-01-06', time: '18:00', home: 'Domotek Reggio Calabria', away: 'Alva Inox Porto Viro', venue: 'Palasport, Reggio Calabria', competition: 'a2m', round: 'G.13', tv: 'DAZN', streaming: ['DAZN'] },

  // ===== A2 MASCHILE - G.14 (10 gennaio 2027) =====
  { id: 'a2m-g14-1', date: '2027-01-10', time: '18:00', home: 'Virtus Volley Napoli', away: 'Yuasa Battery Grottazzolina', venue: 'Palasport, Napoli', competition: 'a2m', round: 'G.14', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g14-2', date: '2027-01-10', time: '18:00', home: 'Consar Ravenna', away: 'Abba Pineto', venue: 'Palasport, Ravenna', competition: 'a2m', round: 'G.14', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g14-3', date: '2027-01-10', time: '18:00', home: 'Sviluppo Sud Palmi', away: 'Consoli Sferc Brescia', venue: 'Palasport, Palmi', competition: 'a2m', round: 'G.14', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g14-4', date: '2027-01-10', time: '18:00', home: 'Alva Inox Porto Viro', away: 'Belluno Volley', venue: 'Palasport, Porto Viro', competition: 'a2m', round: 'G.14', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g14-5', date: '2027-01-10', time: '18:00', home: 'Essence Hotels Fano', away: 'Domotek Reggio Calabria', venue: 'Palasport, Fano', competition: 'a2m', round: 'G.14', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g14-6', date: '2027-01-10', time: '18:00', home: 'Rinascita Lagonegro', away: 'JV Gioia del Colle', venue: 'Palasport, Lagonegro', competition: 'a2m', round: 'G.14', tv: 'DAZN', streaming: ['DAZN'] },
  { id: 'a2m-g14-7', date: '2027-01-10', time: '18:00', home: 'Conad Reggio Emilia', away: 'Associati Fisiomed Macerata', venue: 'Palasport, Reggio Emilia', competition: 'a2m', round: 'G.14', tv: 'DAZN', streaming: ['DAZN'] },

  // ===== A3 MASCHILE - G.11 (27 dicembre 2026) =====
  // Girone Bianco
  { id: 'a3m-b-g11-1', date: '2026-12-27', time: '18:00', home: 'Campi Reali Cantù', away: 'Allianz Brugherio', venue: 'Palasport, Cantù', competition: 'a3m', round: 'G.11 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g11-2', date: '2026-12-27', time: '18:00', home: 'ErmGroup Altotevere', away: 'Kerakoll Sassuolo', venue: 'Palasport, Altotevere', competition: 'a3m', round: 'G.11 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g11-3', date: '2026-12-27', time: '18:00', home: 'Sarlux Sarroch', away: 'CUS Cagliari', venue: 'Palasport, Sarroch', competition: 'a3m', round: 'G.11 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g11-4', date: '2026-12-27', time: '18:00', home: 'Negrini CTE Acqui Terme', away: 'Gabbiano Farmamed Mantova', venue: 'Palasport, Acqui Terme', competition: 'a3m', round: 'G.11 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g11-5', date: '2026-12-27', time: '18:00', home: 'Monge Gerbaudo Savigliano', away: 'BP Termosanitari Ciriè', venue: 'Palasport, Savigliano', competition: 'a3m', round: 'G.11 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g11-6', date: '2026-12-27', time: '18:00', home: 'Sav Trebaseleghe', away: 'Personal Time San Donà', venue: 'Palasport, Trebaseleghe', competition: 'a3m', round: 'G.11 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  // Girone Blu
  { id: 'a3m-bl-g11-1', date: '2026-12-27', time: '18:00', home: 'BCC Tecbus Castellana Grotte', away: 'Green Volley Galatone', venue: 'Palasport, Castellana Grotte', competition: 'a3m', round: 'G.11 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g11-2', date: '2026-12-27', time: '18:00', home: 'Aurispa DFV Capo di Leuca', away: 'PAG Taviano', venue: 'Palasport, Capo di Leuca', competition: 'a3m', round: 'G.11 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g11-3', date: '2026-12-27', time: '18:00', home: 'Plus Volleyball Sabaudia', away: 'Terni Volley Academy', venue: 'Palasport, Sabaudia', competition: 'a3m', round: 'G.11 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g11-4', date: '2026-12-27', time: '18:00', home: 'Tonno Callipo Vibo Valentia', away: 'Corigliano Volley', venue: 'Palasport, Vibo Valentia', competition: 'a3m', round: 'G.11 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g11-5', date: '2026-12-27', time: '18:00', home: 'Romeo Sorrento', away: 'EnergyTime Campobasso', venue: 'Palasport, Sorrento', competition: 'a3m', round: 'G.11 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },

  // ===== A3 MASCHILE - G.2 RITORNO (10 gennaio 2027) =====
  // Girone Bianco
  { id: 'a3m-b-g2r-1', date: '2027-01-10', time: '18:00', home: 'Campi Reali Cantù', away: 'ErmGroup Altotevere', venue: 'Palasport, Cantù', competition: 'a3m', round: 'G.2 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g2r-2', date: '2027-01-10', time: '18:00', home: 'Negrini CTE Acqui Terme', away: 'Monge Gerbaudo Savigliano', venue: 'Palasport, Acqui Terme', competition: 'a3m', round: 'G.2 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g2r-3', date: '2027-01-10', time: '18:00', home: 'CUS Cagliari', away: 'Gabbiano Farmamed Mantova', venue: 'Palasport, Cagliari', competition: 'a3m', round: 'G.2 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g2r-4', date: '2027-01-10', time: '18:00', home: 'Personal Time San Donà', away: 'Kerakoll Sassuolo', venue: 'Palasport, San Donà', competition: 'a3m', round: 'G.2 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g2r-5', date: '2027-01-10', time: '18:00', home: 'Sav Trebaseleghe', away: 'Sarlux Sarroch', venue: 'Palasport, Trebaseleghe', competition: 'a3m', round: 'G.2 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g2r-6', date: '2027-01-10', time: '18:00', home: 'BP Termosanitari Ciriè', away: 'Allianz Brugherio', venue: 'Palasport, Ciriè', competition: 'a3m', round: 'G.2 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  // Girone Blu
  { id: 'a3m-bl-g2r-1', date: '2027-01-10', time: '18:00', home: 'Avimec Modica', away: 'Green Volley Galatone', venue: 'Palasport, Modica', competition: 'a3m', round: 'G.2 Ritorno - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g2r-2', date: '2027-01-10', time: '18:00', home: 'Aurispa DFV Capo di Leuca', away: 'Plus Volleyball Sabaudia', venue: 'Palasport, Capo di Leuca', competition: 'a3m', round: 'G.2 Ritorno - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g2r-3', date: '2027-01-10', time: '18:00', home: 'Tonno Callipo Vibo Valentia', away: 'Romeo Sorrento', venue: 'Palasport, Vibo Valentia', competition: 'a3m', round: 'G.2 Ritorno - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g2r-4', date: '2027-01-10', time: '18:00', home: 'PAG Taviano', away: 'BCC Tecbus Castellana Grotte', venue: 'Palasport, Taviano', competition: 'a3m', round: 'G.2 Ritorno - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g2r-5', date: '2027-01-10', time: '18:00', home: 'Terni Volley Academy', away: 'EnergyTime Campobasso', venue: 'Palasport, Terni', competition: 'a3m', round: 'G.2 Ritorno - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },

  // ===== A3 MASCHILE - G.3 RITORNO (17 gennaio 2027) =====
  // Girone Bianco
  { id: 'a3m-b-g3r-1', date: '2027-01-17', time: '18:00', home: 'Sarlux Sarroch', away: 'ErmGroup Altotevere', venue: 'Palasport, Sarroch', competition: 'a3m', round: 'G.3 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g3r-2', date: '2027-01-17', time: '18:00', home: 'Gabbiano Farmamed Mantova', away: 'Sav Trebaseleghe', venue: 'Palasport, Mantova', competition: 'a3m', round: 'G.3 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g3r-3', date: '2027-01-17', time: '18:00', home: 'Personal Time San Donà', away: 'BP Termosanitari Ciriè', venue: 'Palasport, San Donà', competition: 'a3m', round: 'G.3 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g3r-4', date: '2027-01-17', time: '18:00', home: 'Monge Gerbaudo Savigliano', away: 'Campi Reali Cantù', venue: 'Palasport, Savigliano', competition: 'a3m', round: 'G.3 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g3r-5', date: '2027-01-17', time: '18:00', home: 'Kerakoll Sassuolo', away: 'Negrini CTE Acqui Terme', venue: 'Palasport, Sassuolo', competition: 'a3m', round: 'G.3 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g3r-6', date: '2027-01-17', time: '18:00', home: 'Allianz Brugherio', away: 'CUS Cagliari', venue: 'Palasport, Brugherio', competition: 'a3m', round: 'G.3 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  // Girone Blu
  { id: 'a3m-bl-g3r-1', date: '2027-01-17', time: '18:00', home: 'BCC Tecbus Castellana Grotte', away: 'Plus Volleyball Sabaudia', venue: 'Palasport, Castellana Grotte', competition: 'a3m', round: 'G.3 Ritorno - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g3r-2', date: '2027-01-17', time: '18:00', home: 'EnergyTime Campobasso', away: 'Avimec Modica', venue: 'Palasport, Campobasso', competition: 'a3m', round: 'G.3 Ritorno - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g3r-3', date: '2027-01-17', time: '18:00', home: 'Green Volley Galatone', away: 'Terni Volley Academy', venue: 'Palasport, Galatone', competition: 'a3m', round: 'G.3 Ritorno - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g3r-4', date: '2027-01-17', time: '18:00', home: 'Romeo Sorrento', away: 'Aurispa DFV Capo di Leuca', venue: 'Palasport, Sorrento', competition: 'a3m', round: 'G.3 Ritorno - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g3r-5', date: '2027-01-17', time: '18:00', home: 'Corigliano Volley', away: 'PAG Taviano', venue: 'Palasport, Corigliano', competition: 'a3m', round: 'G.3 Ritorno - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },

  // ===== A3 MASCHILE - G.4 RITORNO (24 gennaio 2027) =====
  // Girone Bianco
  { id: 'a3m-b-g4r-1', date: '2027-01-24', time: '18:00', home: 'Campi Reali Cantù', away: 'Sarlux Sarroch', venue: 'Palasport, Cantù', competition: 'a3m', round: 'G.4 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g4r-2', date: '2027-01-24', time: '18:00', home: 'ErmGroup Altotevere', away: 'Monge Gerbaudo Savigliano', venue: 'Palasport, Altotevere', competition: 'a3m', round: 'G.4 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g4r-3', date: '2027-01-24', time: '18:00', home: 'Negrini CTE Acqui Terme', away: 'Allianz Brugherio', venue: 'Palasport, Acqui Terme', competition: 'a3m', round: 'G.4 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g4r-4', date: '2027-01-24', time: '18:00', home: 'CUS Cagliari', away: 'Personal Time San Donà', venue: 'Palasport, Cagliari', competition: 'a3m', round: 'G.4 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g4r-5', date: '2027-01-24', time: '18:00', home: 'Sav Trebaseleghe', away: 'Kerakoll Sassuolo', venue: 'Palasport, Trebaseleghe', competition: 'a3m', round: 'G.4 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g4r-6', date: '2027-01-24', time: '18:00', home: 'BP Termosanitari Ciriè', away: 'Gabbiano Farmamed Mantova', venue: 'Palasport, Ciriè', competition: 'a3m', round: 'G.4 Ritorno - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  // Girone Blu
  { id: 'a3m-bl-g4r-1', date: '2027-01-24', time: '18:00', home: 'Avimec Modica', away: 'Corigliano Volley', venue: 'Palasport, Modica', competition: 'a3m', round: 'G.4 Ritorno - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g4r-2', date: '2027-01-24', time: '18:00', home: 'Aurispa DFV Capo di Leuca', away: 'BCC Tecbus Castellana Grotte', venue: 'Palasport, Capo di Leuca', competition: 'a3m', round: 'G.4 Ritorno - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g4r-3', date: '2027-01-24', time: '18:00', home: 'Plus Volleyball Sabaudia', away: 'EnergyTime Campobasso', venue: 'Palasport, Sabaudia', competition: 'a3m', round: 'G.4 Ritorno - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g4r-4', date: '2027-01-24', time: '18:00', home: 'PAG Taviano', away: 'Green Volley Galatone', venue: 'Palasport, Taviano', competition: 'a3m', round: 'G.4 Ritorno - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g4r-5', date: '2027-01-24', time: '18:00', home: 'Terni Volley Academy', away: 'Tonno Callipo Vibo Valentia', venue: 'Palasport, Terni', competition: 'a3m', round: 'G.4 Ritorno - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },

  // ===== A3 MASCHILE - G.12 (3 gennaio 2027) =====
  // Girone Bianco
  { id: 'a3m-b-g12-1', date: '2027-01-03', time: '18:00', home: 'Allianz Brugherio', away: 'Sav Trebaseleghe', venue: 'Palasport, Brugherio', competition: 'a3m', round: 'G.12 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g12-2', date: '2027-01-03', time: '18:00', home: 'Kerakoll Sassuolo', away: 'Campi Reali Cantù', venue: 'Palasport, Sassuolo', competition: 'a3m', round: 'G.12 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g12-3', date: '2027-01-03', time: '18:00', home: 'CUS Cagliari', away: 'ErmGroup Altotevere', venue: 'Palasport, Cagliari', competition: 'a3m', round: 'G.12 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g12-4', date: '2027-01-03', time: '18:00', home: 'Gabbiano Farmamed Mantova', away: 'Sarlux Sarroch', venue: 'Palasport, Mantova', competition: 'a3m', round: 'G.12 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g12-5', date: '2027-01-03', time: '18:00', home: 'BP Termosanitari Ciriè', away: 'Negrini CTE Acqui Terme', venue: 'Palasport, Ciriè', competition: 'a3m', round: 'G.12 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g12-6', date: '2027-01-03', time: '18:00', home: 'Personal Time San Donà', away: 'Monge Gerbaudo Savigliano', venue: 'Palasport, San Donà', competition: 'a3m', round: 'G.12 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  // Girone Blu
  { id: 'a3m-bl-g12-1', date: '2027-01-03', time: '18:00', home: 'Green Volley Galatone', away: 'Romeo Sorrento', venue: 'Palasport, Galatone', competition: 'a3m', round: 'G.12 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g12-2', date: '2027-01-03', time: '18:00', home: 'PAG Taviano', away: 'BCC Tecbus Castellana Grotte', venue: 'Palasport, Taviano', competition: 'a3m', round: 'G.12 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g12-3', date: '2027-01-03', time: '18:00', home: 'Terni Volley Academy', away: 'Aurispa DFV Capo di Leuca', venue: 'Palasport, Terni', competition: 'a3m', round: 'G.12 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g12-4', date: '2027-01-03', time: '18:00', home: 'Corigliano Volley', away: 'Plus Volleyball Sabaudia', venue: 'Palasport, Corigliano', competition: 'a3m', round: 'G.12 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g12-5', date: '2027-01-03', time: '18:00', home: 'EnergyTime Campobasso', away: 'Tonno Callipo Vibo Valentia', venue: 'Palasport, Campobasso', competition: 'a3m', round: 'G.12 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },

  // ===== A3 MASCHILE - G.13 (10 gennaio 2027) =====
  // Girone Bianco
  { id: 'a3m-b-g13-1', date: '2027-01-10', time: '18:00', home: 'Campi Reali Cantù', away: 'Gabbiano Farmamed Mantova', venue: 'Palasport, Cantù', competition: 'a3m', round: 'G.13 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g13-2', date: '2027-01-10', time: '18:00', home: 'ErmGroup Altotevere', away: 'Sav Trebaseleghe', venue: 'Palasport, Altotevere', competition: 'a3m', round: 'G.13 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g13-3', date: '2027-01-10', time: '18:00', home: 'Sarlux Sarroch', away: 'Allianz Brugherio', venue: 'Palasport, Sarroch', competition: 'a3m', round: 'G.13 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g13-4', date: '2027-01-10', time: '18:00', home: 'Negrini CTE Acqui Terme', away: 'Kerakoll Sassuolo', venue: 'Palasport, Acqui Terme', competition: 'a3m', round: 'G.13 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g13-5', date: '2027-01-10', time: '18:00', home: 'Monge Gerbaudo Savigliano', away: 'CUS Cagliari', venue: 'Palasport, Savigliano', competition: 'a3m', round: 'G.13 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g13-6', date: '2027-01-10', time: '18:00', home: 'BP Termosanitari Ciriè', away: 'Personal Time San Donà', venue: 'Palasport, Ciriè', competition: 'a3m', round: 'G.13 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  // Girone Blu
  { id: 'a3m-bl-g13-1', date: '2027-01-10', time: '18:00', home: 'BCC Tecbus Castellana Grotte', away: 'Corigliano Volley', venue: 'Palasport, Castellana Grotte', competition: 'a3m', round: 'G.13 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g13-2', date: '2027-01-10', time: '18:00', home: 'Aurispa DFV Capo di Leuca', away: 'Green Volley Galatone', venue: 'Palasport, Capo di Leuca', competition: 'a3m', round: 'G.13 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g13-3', date: '2027-01-10', time: '18:00', home: 'Plus Volleyball Sabaudia', away: 'PAG Taviano', venue: 'Palasport, Sabaudia', competition: 'a3m', round: 'G.13 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g13-4', date: '2027-01-10', time: '18:00', home: 'Tonno Callipo Vibo Valentia', away: 'Terni Volley Academy', venue: 'Palasport, Vibo Valentia', competition: 'a3m', round: 'G.13 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g13-5', date: '2027-01-10', time: '18:00', home: 'Romeo Sorrento', away: 'EnergyTime Campobasso', venue: 'Palasport, Sorrento', competition: 'a3m', round: 'G.13 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },

  // ===== A3 MASCHILE - G.14 (17 gennaio 2027) =====
  // Girone Bianco
  { id: 'a3m-b-g14-1', date: '2027-01-17', time: '18:00', home: 'Allianz Brugherio', away: 'Negrini CTE Acqui Terme', venue: 'Palasport, Brugherio', competition: 'a3m', round: 'G.14 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g14-2', date: '2027-01-17', time: '18:00', home: 'Kerakoll Sassuolo', away: 'Monge Gerbaudo Savigliano', venue: 'Palasport, Sassuolo', competition: 'a3m', round: 'G.14 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g14-3', date: '2027-01-17', time: '18:00', home: 'CUS Cagliari', away: 'BP Termosanitari Ciriè', venue: 'Palasport, Cagliari', competition: 'a3m', round: 'G.14 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g14-4', date: '2027-01-17', time: '18:00', home: 'Gabbiano Farmamed Mantova', away: 'ErmGroup Altotevere', venue: 'Palasport, Mantova', competition: 'a3m', round: 'G.14 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g14-5', date: '2027-01-17', time: '18:00', home: 'Personal Time San Donà', away: 'Campi Reali Cantù', venue: 'Palasport, San Donà', competition: 'a3m', round: 'G.14 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-b-g14-6', date: '2027-01-17', time: '18:00', home: 'Sav Trebaseleghe', away: 'Sarlux Sarroch', venue: 'Palasport, Trebaseleghe', competition: 'a3m', round: 'G.14 - Girone Bianco', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  // Girone Blu
  { id: 'a3m-bl-g14-1', date: '2027-01-17', time: '18:00', home: 'Green Volley Galatone', away: 'Plus Volleyball Sabaudia', venue: 'Palasport, Galatone', competition: 'a3m', round: 'G.14 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g14-2', date: '2027-01-17', time: '18:00', home: 'PAG Taviano', away: 'Tonno Callipo Vibo Valentia', venue: 'Palasport, Taviano', competition: 'a3m', round: 'G.14 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g14-3', date: '2027-01-17', time: '18:00', home: 'Terni Volley Academy', away: 'BCC Tecbus Castellana Grotte', venue: 'Palasport, Terni', competition: 'a3m', round: 'G.14 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g14-4', date: '2027-01-17', time: '18:00', home: 'Corigliano Volley', away: 'Aurispa DFV Capo di Leuca', venue: 'Palasport, Corigliano', competition: 'a3m', round: 'G.14 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },
  { id: 'a3m-bl-g14-5', date: '2027-01-17', time: '18:00', home: 'EnergyTime Campobasso', away: 'Romeo Sorrento', venue: 'Palasport, Campobasso', competition: 'a3m', round: 'G.14 - Girone Blu', tv: 'YouTube LegaVolley', streaming: ['YouTube LegaVolley'] },

  // ===== SUPERLEGA - G.13 (3 gennaio 2027) =====
  { id: 'sl-73', date: '2027-01-03', time: '18:00', home: 'Sir Susa Scrai Perugia', away: 'Allianz Milano', venue: 'Pala Barton, Perugia', competition: 'superlega', round: 'G.13', tv: 'DAZN', streaming: ['VBTV', 'DAZN'] },
  { id: 'sl-74', date: '2027-01-03', time: '18:00', home: 'Itas Trentino', away: 'Rana Verona', venue: 'BLM Group Arena, Trento', competition: 'superlega', round: 'G.13', tv: 'DAZN', streaming: ['VBTV', 'DAZN'] },
  { id: 'sl-75', date: '2027-01-03', time: '18:00', home: 'Valsa Group Modena', away: 'Gas Sales Bluenergy Piacenza', venue: 'Pala G. Panini, Modena', competition: 'superlega', round: 'G.13', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-76', date: '2027-01-03', time: '18:00', home: 'Cucine Lube Civitanova', away: 'Cuneo Volley', venue: 'Eurosuole Forum, Civitanova Marche', competition: 'superlega', round: 'G.13', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'sl-77', date: '2027-01-03', time: '18:00', home: 'Vero Volley Monza', away: 'Tinet Prata di Pordenone', venue: 'Arena di Monza', competition: 'superlega', round: 'G.13', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-78', date: '2027-01-03', time: '18:00', home: 'Pallavolo Padova', away: 'Cisterna Volley', venue: 'Kioene Arena, Padova', competition: 'superlega', round: 'G.13', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== SUPERLEGA - G.14 (10 gennaio 2027) =====
  { id: 'sl-79', date: '2027-01-10', time: '18:00', home: 'Rana Verona', away: 'Valsa Group Modena', venue: 'PalaOlimpia, Verona', competition: 'superlega', round: 'G.14', tv: 'DAZN', streaming: ['VBTV', 'DAZN'] },
  { id: 'sl-80', date: '2027-01-10', time: '18:00', home: 'Gas Sales Bluenergy Piacenza', away: 'Cucine Lube Civitanova', venue: 'PalaBanca, Piacenza', competition: 'superlega', round: 'G.14', tv: 'DAZN', streaming: ['VBTV', 'DAZN'] },
  { id: 'sl-81', date: '2027-01-10', time: '18:00', home: 'Pallavolo Padova', away: 'Itas Trentino', venue: 'Kioene Arena, Padova', competition: 'superlega', round: 'G.14', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-82', date: '2027-01-10', time: '19:00', home: 'Cisterna Volley', away: 'Vero Volley Monza', venue: 'Palasport, Cisterna di Latina', competition: 'superlega', round: 'G.14', tv: 'DAZN', streaming: ['VBTV', 'DAZN'] },
  { id: 'sl-83', date: '2027-01-10', time: '18:00', home: 'Cuneo Volley', away: 'Allianz Milano', venue: 'Palazzetto dello Sport, Cuneo', competition: 'superlega', round: 'G.14', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-84', date: '2027-01-10', time: '18:00', home: 'Tinet Prata di Pordenone', away: 'Sir Susa Scrai Perugia', venue: 'Palazzetto Crisafulli, Pordenone', competition: 'superlega', round: 'G.14', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== SUPERLEGA - G.15 (13 gennaio 2027) =====
  { id: 'sl-85', date: '2027-01-13', time: '20:30', home: 'Sir Susa Scrai Perugia', away: 'Gas Sales Bluenergy Piacenza', venue: 'Pala Barton, Perugia', competition: 'superlega', round: 'G.15', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'sl-86', date: '2027-01-13', time: '20:30', home: 'Valsa Group Modena', away: 'Cucine Lube Civitanova', venue: 'Pala G. Panini, Modena', competition: 'superlega', round: 'G.15', tv: 'DAZN', streaming: ['VBTV', 'DAZN'] },
  { id: 'sl-87', date: '2027-01-13', time: '20:30', home: 'Allianz Milano', away: 'Cisterna Volley', venue: 'Allianz Cloud, Milano', competition: 'superlega', round: 'G.15', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-88', date: '2027-01-14', time: '20:30', home: 'Vero Volley Monza', away: 'Pallavolo Padova', venue: 'Arena di Monza', competition: 'superlega', round: 'G.15', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay', 'DAZN'] },
  { id: 'sl-89', date: '2027-01-13', time: '20:30', home: 'Cuneo Volley', away: 'Itas Trentino', venue: 'Palazzetto dello Sport, Cuneo', competition: 'superlega', round: 'G.15', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-90', date: '2027-01-13', time: '20:30', home: 'Tinet Prata di Pordenone', away: 'Rana Verona', venue: 'Palazzetto Crisafulli, Pordenone', competition: 'superlega', round: 'G.15', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== SUPERLEGA - G.16 (17 gennaio 2027) =====
  { id: 'sl-91', date: '2027-01-16', time: '20:00', home: 'Rana Verona', away: 'Cuneo Volley', venue: 'PalaOlimpia, Verona', competition: 'superlega', round: 'G.16', tv: 'DAZN', streaming: ['VBTV', 'DAZN'] },
  { id: 'sl-92', date: '2027-01-17', time: '18:00', home: 'Itas Trentino', away: 'Valsa Group Modena', venue: 'BLM Group Arena, Trento', competition: 'superlega', round: 'G.16', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'sl-93', date: '2027-01-17', time: '18:00', home: 'Gas Sales Bluenergy Piacenza', away: 'Allianz Milano', venue: 'PalaBanca, Piacenza', competition: 'superlega', round: 'G.16', tv: 'DAZN', streaming: ['VBTV', 'DAZN'] },
  { id: 'sl-94', date: '2027-01-17', time: '18:00', home: 'Cucine Lube Civitanova', away: 'Vero Volley Monza', venue: 'Eurosuole Forum, Civitanova Marche', competition: 'superlega', round: 'G.16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-95', date: '2027-01-17', time: '18:00', home: 'Pallavolo Padova', away: 'Sir Susa Scrai Perugia', venue: 'Kioene Arena, Padova', competition: 'superlega', round: 'G.16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-96', date: '2027-01-17', time: '18:00', home: 'Cisterna Volley', away: 'Tinet Prata di Pordenone', venue: 'Palasport, Cisterna di Latina', competition: 'superlega', round: 'G.16', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== SUPERLEGA - G.17 (24 gennaio 2027) =====
  { id: 'sl-97', date: '2027-01-24', time: '18:00', home: 'Sir Susa Scrai Perugia', away: 'Itas Trentino', venue: 'Pala Barton, Perugia', competition: 'superlega', round: 'G.17', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'sl-98', date: '2027-01-24', time: '18:00', home: 'Allianz Milano', away: 'Rana Verona', venue: 'Allianz Cloud, Milano', competition: 'superlega', round: 'G.17', tv: 'DAZN', streaming: ['VBTV', 'DAZN'] },
  { id: 'sl-99', date: '2027-01-24', time: '18:00', home: 'Vero Volley Monza', away: 'Cuneo Volley', venue: 'Arena di Monza', competition: 'superlega', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-100', date: '2027-01-24', time: '18:00', home: 'Pallavolo Padova', away: 'Cucine Lube Civitanova', venue: 'Kioene Arena, Padova', competition: 'superlega', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-101', date: '2027-01-24', time: '18:00', home: 'Cisterna Volley', away: 'Valsa Group Modena', venue: 'Palasport, Cisterna di Latina', competition: 'superlega', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-102', date: '2027-01-24', time: '18:00', home: 'Tinet Prata di Pordenone', away: 'Gas Sales Bluenergy Piacenza', venue: 'Palazzetto Crisafulli, Pordenone', competition: 'superlega', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== SUPERLEGA - G.18 (31 gennaio 2027) =====
  { id: 'sl-103', date: '2027-01-31', time: '18:00', home: 'Rana Verona', away: 'Sir Susa Scrai Perugia', venue: 'PalaOlimpia, Verona', competition: 'superlega', round: 'G.18', tv: 'DAZN', streaming: ['VBTV', 'DAZN'] },
  { id: 'sl-104', date: '2027-01-31', time: '18:00', home: 'Itas Trentino', away: 'Allianz Milano', venue: 'BLM Group Arena, Trento', competition: 'superlega', round: 'G.18', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'sl-105', date: '2027-01-31', time: '18:00', home: 'Valsa Group Modena', away: 'Vero Volley Monza', venue: 'Pala G. Panini, Modena', competition: 'superlega', round: 'G.18', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-106', date: '2027-01-31', time: '18:00', home: 'Gas Sales Bluenergy Piacenza', away: 'Pallavolo Padova', venue: 'PalaBanca, Piacenza', competition: 'superlega', round: 'G.18', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-107', date: '2027-01-31', time: '18:00', home: 'Cucine Lube Civitanova', away: 'Cisterna Volley', venue: 'Eurosuole Forum, Civitanova Marche', competition: 'superlega', round: 'G.18', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-108', date: '2027-01-31', time: '18:00', home: 'Cuneo Volley', away: 'Tinet Prata di Pordenone', venue: 'Palazzetto dello Sport, Cuneo', competition: 'superlega', round: 'G.18', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== SUPERLEGA - G.19 (14 febbraio 2027) =====
  { id: 'sl-109', date: '2027-02-14', time: '18:00', home: 'Sir Susa Scrai Perugia', away: 'Cuneo Volley', venue: 'Pala Barton, Perugia', competition: 'superlega', round: 'G.19', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'sl-110', date: '2027-02-14', time: '18:00', home: 'Allianz Milano', away: 'Valsa Group Modena', venue: 'Allianz Cloud, Milano', competition: 'superlega', round: 'G.19', tv: 'DAZN', streaming: ['VBTV', 'DAZN'] },
  { id: 'sl-111', date: '2027-02-14', time: '18:00', home: 'Vero Volley Monza', away: 'Gas Sales Bluenergy Piacenza', venue: 'Arena di Monza', competition: 'superlega', round: 'G.19', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-112', date: '2027-02-14', time: '18:00', home: 'Pallavolo Padova', away: 'Rana Verona', venue: 'Kioene Arena, Padova', competition: 'superlega', round: 'G.19', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-113', date: '2027-02-14', time: '18:00', home: 'Cisterna Volley', away: 'Itas Trentino', venue: 'Palasport, Cisterna di Latina', competition: 'superlega', round: 'G.19', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-114', date: '2027-02-14', time: '18:00', home: 'Tinet Prata di Pordenone', away: 'Cucine Lube Civitanova', venue: 'Palazzetto Crisafulli, Pordenone', competition: 'superlega', round: 'G.19', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== SUPERLEGA - G.20 (21 febbraio 2027) =====
  { id: 'sl-115', date: '2027-02-21', time: '18:00', home: 'Rana Verona', away: 'Vero Volley Monza', venue: 'PalaOlimpia, Verona', competition: 'superlega', round: 'G.20', tv: 'DAZN', streaming: ['VBTV', 'DAZN'] },
  { id: 'sl-116', date: '2027-02-21', time: '18:00', home: 'Itas Trentino', away: 'Tinet Prata di Pordenone', venue: 'BLM Group Arena, Trento', competition: 'superlega', round: 'G.20', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'sl-117', date: '2027-02-21', time: '18:00', home: 'Valsa Group Modena', away: 'Sir Susa Scrai Perugia', venue: 'Pala G. Panini, Modena', competition: 'superlega', round: 'G.20', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-118', date: '2027-02-21', time: '18:00', home: 'Gas Sales Bluenergy Piacenza', away: 'Cisterna Volley', venue: 'PalaBanca, Piacenza', competition: 'superlega', round: 'G.20', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-119', date: '2027-02-21', time: '18:00', home: 'Cucine Lube Civitanova', away: 'Allianz Milano', venue: 'Eurosuole Forum, Civitanova Marche', competition: 'superlega', round: 'G.20', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-120', date: '2027-02-21', time: '18:00', home: 'Cuneo Volley', away: 'Pallavolo Padova', venue: 'Palazzetto dello Sport, Cuneo', competition: 'superlega', round: 'G.20', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== SUPERLEGA - G.21 (24 febbraio 2027) =====
  { id: 'sl-121', date: '2027-02-24', time: '20:30', home: 'Gas Sales Bluenergy Piacenza', away: 'Cuneo Volley', venue: 'PalaBanca, Piacenza', competition: 'superlega', round: 'G.21', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'sl-122', date: '2027-02-24', time: '20:30', home: 'Cucine Lube Civitanova', away: 'Sir Susa Scrai Perugia', venue: 'Eurosuole Forum, Civitanova Marche', competition: 'superlega', round: 'G.21', tv: 'DAZN', streaming: ['VBTV', 'DAZN'] },
  { id: 'sl-123', date: '2027-02-24', time: '20:30', home: 'Vero Volley Monza', away: 'Itas Trentino', venue: 'Arena di Monza', competition: 'superlega', round: 'G.21', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-124', date: '2027-02-24', time: '20:30', home: 'Pallavolo Padova', away: 'Allianz Milano', venue: 'Kioene Arena, Padova', competition: 'superlega', round: 'G.21', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-125', date: '2027-02-24', time: '20:30', home: 'Cisterna Volley', away: 'Rana Verona', venue: 'Palasport, Cisterna di Latina', competition: 'superlega', round: 'G.21', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-126', date: '2027-02-24', time: '20:30', home: 'Tinet Prata di Pordenone', away: 'Valsa Group Modena', venue: 'Palazzetto Crisafulli, Pordenone', competition: 'superlega', round: 'G.21', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== SUPERLEGA - G.22 (28 febbraio 2027) =====
  { id: 'sl-127', date: '2027-02-28', time: '18:00', home: 'Sir Susa Scrai Perugia', away: 'Vero Volley Monza', venue: 'Pala Barton, Perugia', competition: 'superlega', round: 'G.22', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'sl-128', date: '2027-02-28', time: '18:00', home: 'Rana Verona', away: 'Gas Sales Bluenergy Piacenza', venue: 'PalaOlimpia, Verona', competition: 'superlega', round: 'G.22', tv: 'DAZN', streaming: ['VBTV', 'DAZN'] },
  { id: 'sl-129', date: '2027-02-28', time: '18:00', home: 'Itas Trentino', away: 'Cucine Lube Civitanova', venue: 'BLM Group Arena, Trento', competition: 'superlega', round: 'G.22', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-130', date: '2027-02-28', time: '18:00', home: 'Valsa Group Modena', away: 'Pallavolo Padova', venue: 'Pala G. Panini, Modena', competition: 'superlega', round: 'G.22', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-131', date: '2027-02-28', time: '18:00', home: 'Allianz Milano', away: 'Tinet Prata di Pordenone', venue: 'Allianz Cloud, Milano', competition: 'superlega', round: 'G.22', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-132', date: '2027-02-28', time: '18:00', home: 'Cuneo Volley', away: 'Cisterna Volley', venue: 'Palazzetto dello Sport, Cuneo', competition: 'superlega', round: 'G.22', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== A1 FEMMINILE - G.17 (4-6 gennaio 2027) =====
  { id: 'a1f-3118', date: '2027-01-04', time: '19:00', home: 'Savino Del Bene Scandicci', away: 'CBF Balducci HR Macerata', venue: 'Pala Big Mat, Firenze', competition: 'a1f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3113', date: '2027-01-05', time: '19:00', home: 'Prosecco Doc A.Carraro Imoco', away: 'Reale Mutua Fenera Chieri', venue: 'PalaVerde, Villorba', competition: 'a1f', round: 'G.17', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'a1f-3114', date: '2027-01-05', time: '18:00', home: 'Numia Vero Volley Milano', away: 'Choruslife Volley Bergamo', venue: 'Allianz Cloud, Milano', competition: 'a1f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3115', date: '2027-01-05', time: '17:00', home: 'Granda Volley', away: 'Megabox Ond.Savio Vallefoglia', venue: 'Palazzetto dello Sport, Cuneo', competition: 'a1f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3116', date: '2027-01-05', time: '17:00', home: 'CDA Volley Talmassons', away: 'Laica Uyba Busto Arsizio', venue: 'Palasport Comunale, Latisana', competition: 'a1f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3119', date: '2027-01-05', time: '16:00', home: 'Banca Valsabbina Millennium', away: 'Il Bisonte Firenze', venue: 'Pala George, Montichiari', competition: 'a1f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3117', date: '2027-01-06', time: '20:00', home: 'Omag Consolini Volley 1907', away: 'Igor Gorgonzola Novara', venue: 'Palazzetto dello Sport, Cervia', competition: 'a1f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== A1 FEMMINILE - G.18 (8-9 gennaio 2027) =====
  { id: 'a1f-3120', date: '2027-01-08', time: '18:00', home: 'Reale Mutua Fenera Chieri', away: 'CDA Volley Talmassons', venue: 'PalaFenera, Chieri', competition: 'a1f', round: 'G.18', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3121', date: '2027-01-09', time: '18:00', home: 'Laica Uyba Busto Arsizio', away: 'Numia Vero Volley Milano', venue: 'Hype Forum Biella', competition: 'a1f', round: 'G.18', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3122', date: '2027-01-09', time: '17:00', home: 'Megabox Ond.Savio Vallefoglia', away: 'Prosecco Doc A.Carraro Imoco', venue: 'Vitrifrigo Arena, Pesaro', competition: 'a1f', round: 'G.18', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3123', date: '2027-01-09', time: '17:00', home: 'Choruslife Volley Bergamo', away: 'Omag Consolini Volley 1907', venue: 'PalaFacchetti, Treviglio', competition: 'a1f', round: 'G.18', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3124', date: '2027-01-08', time: '18:00', home: 'Il Bisonte Firenze', away: 'Granda Volley', venue: 'Pala Big Mat, Firenze', competition: 'a1f', round: 'G.18', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3125', date: '2027-01-09', time: '16:00', home: 'CBF Balducci HR Macerata', away: 'Banca Valsabbina Millennium', venue: 'Palasport Fontescodella, Macerata', competition: 'a1f', round: 'G.18', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3126', date: '2027-01-09', time: '16:00', home: 'Igor Gorgonzola Novara', away: 'Savino Del Bene Scandicci', venue: 'Pala Igor, Novara', competition: 'a1f', round: 'G.18', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== A1 FEMMINILE - G.19 (15-16 gennaio 2027) =====
  { id: 'a1f-3127', date: '2027-01-15', time: '20:30', home: 'Savino Del Bene Scandicci', away: 'Choruslife Volley Bergamo', venue: 'Pala Big Mat, Firenze', competition: 'a1f', round: 'G.19', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3128', date: '2027-01-16', time: '17:00', home: 'Laica Uyba Busto Arsizio', away: 'Reale Mutua Fenera Chieri', venue: 'Hype Forum Biella', competition: 'a1f', round: 'G.19', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3129', date: '2027-01-16', time: '17:00', home: 'Omag Consolini Volley 1907', away: 'Numia Vero Volley Milano', venue: 'Palazzetto dello Sport, Cervia', competition: 'a1f', round: 'G.19', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3130', date: '2027-01-16', time: '15:00', home: 'CDA Volley Talmassons', away: 'Megabox Ond.Savio Vallefoglia', venue: 'Palasport Comunale, Latisana', competition: 'a1f', round: 'G.19', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3131', date: '2027-01-16', time: '15:00', home: 'Granda Volley', away: 'CBF Balducci HR Macerata', venue: 'Palazzetto dello Sport, Cuneo', competition: 'a1f', round: 'G.19', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3132', date: '2027-01-16', time: '18:00', home: 'Banca Valsabbina Millennium', away: 'Igor Gorgonzola Novara', venue: 'Pala George, Montichiari', competition: 'a1f', round: 'G.19', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3133', date: '2027-01-16', time: '16:00', home: 'Prosecco Doc A.Carraro Imoco', away: 'Il Bisonte Firenze', venue: 'PalaVerde, Villorba', competition: 'a1f', round: 'G.19', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },

  // ===== A1 FEMMINILE - G.20 (22-23 gennaio 2027) =====
  { id: 'a1f-3134', date: '2027-01-22', time: '18:00', home: 'Megabox Ond.Savio Vallefoglia', away: 'Reale Mutua Fenera Chieri', venue: 'PalaMegabox, Pesaro', competition: 'a1f', round: 'G.20', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3135', date: '2027-01-22', time: '20:30', home: 'Numia Vero Volley Milano', away: 'Savino Del Bene Scandicci', venue: 'Allianz Cloud, Milano', competition: 'a1f', round: 'G.20', tv: 'DAZN', streaming: ['VBTV', 'DAZN'] },
  { id: 'a1f-3136', date: '2027-01-23', time: '17:00', home: 'Laica Uyba Busto Arsizio', away: 'Omag Consolini Volley 1907', venue: 'Hype Forum Biella', competition: 'a1f', round: 'G.20', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3137', date: '2027-01-21', time: '20:30', home: 'Choruslife Volley Bergamo', away: 'Banca Valsabbina Millennium', venue: 'Choruslife Arena, Bergamo', competition: 'a1f', round: 'G.20', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3138', date: '2027-01-23', time: '18:00', home: 'Igor Gorgonzola Novara', away: 'Granda Volley', venue: 'Pala Igor, Novara', competition: 'a1f', round: 'G.20', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3139', date: '2027-01-23', time: '17:00', home: 'CBF Balducci HR Macerata', away: 'Prosecco Doc A.Carraro Imoco', venue: 'Palasport Fontescodella, Macerata', competition: 'a1f', round: 'G.20', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3140', date: '2027-01-23', time: '16:00', home: 'Il Bisonte Firenze', away: 'CDA Volley Talmassons', venue: 'Pala Big Mat, Firenze', competition: 'a1f', round: 'G.20', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== A1 FEMMINILE - G.21 (29-30 gennaio 2027) =====
  { id: 'a1f-3141', date: '2027-01-30', time: '17:00', home: 'Reale Mutua Fenera Chieri', away: 'Il Bisonte Firenze', venue: 'PalaFenera, Chieri', competition: 'a1f', round: 'G.21', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3142', date: '2027-01-29', time: '20:30', home: 'Banca Valsabbina Millennium', away: 'Numia Vero Volley Milano', venue: 'Pala George, Montichiari', competition: 'a1f', round: 'G.21', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3143', date: '2027-01-30', time: '17:00', home: 'Megabox Ond.Savio Vallefoglia', away: 'Laica Uyba Busto Arsizio', venue: 'PalaMegabox, Pesaro', competition: 'a1f', round: 'G.21', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3144', date: '2027-01-30', time: '16:00', home: 'Granda Volley', away: 'Choruslife Volley Bergamo', venue: 'Palazzetto dello Sport, Cuneo', competition: 'a1f', round: 'G.21', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3145', date: '2027-01-30', time: '18:00', home: 'Savino Del Bene Scandicci', away: 'Omag Consolini Volley 1907', venue: 'Pala Big Mat, Firenze', competition: 'a1f', round: 'G.21', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3146', date: '2027-01-30', time: '17:00', home: 'CDA Volley Talmassons', away: 'CBF Balducci HR Macerata', venue: 'Palasport Primo Carnera, Udine', competition: 'a1f', round: 'G.21', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3147', date: '2027-01-30', time: '15:00', home: 'Prosecco Doc A.Carraro Imoco', away: 'Igor Gorgonzola Novara', venue: 'PalaVerde, Villorba', competition: 'a1f', round: 'G.21', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },

  // ===== A2 FEMMINILE - G.16 (26-27 dicembre 2026) =====
  { id: 'a2f-g16-1', date: '2026-12-26', time: '17:00', home: 'Sigel Seap Marsala Volley', away: 'Akademia Sant\'Anna Messina', venue: 'Palasport, Marsala', competition: 'a2f', round: 'G.16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g16-2', date: '2026-12-26', time: '17:00', home: 'C.B.L. Costa Volpino', away: 'VBC Cremonese', venue: 'Palasport, Costa Volpino', competition: 'a2f', round: 'G.16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g16-3', date: '2026-12-26', time: '17:00', home: 'Futura Giovani Busto Arsizio', away: 'Wash4Green Monviso Volley', venue: 'Palasport, Busto Arsizio', competition: 'a2f', round: 'G.16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g16-4', date: '2026-12-26', time: '17:00', home: 'Panbiscò Leonessa Altamura', away: 'Narconon Volley Melendugno', venue: 'Palasport, Altamura', competition: 'a2f', round: 'G.16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g16-5', date: '2026-12-26', time: '17:00', home: 'Bartoccini +energia Perugia', away: 'Ferraro SMI Roma Volley', venue: 'Palasport, Perugia', competition: 'a2f', round: 'G.16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g16-6', date: '2026-12-26', time: '17:00', home: 'Itas Trentino', away: 'Nuvolì Altafratte Padova', venue: 'BLM Group Arena, Trento', competition: 'a2f', round: 'G.16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g16-7', date: '2026-12-26', time: '17:00', home: 'Tenaglia Altino Avastese Volley', away: 'Olio Pantaleo Volley Fasano', venue: 'Palasport, Altino', competition: 'a2f', round: 'G.16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g16-8', date: '2026-12-26', time: '17:00', home: 'Dragons Offanengo', away: 'Clai Imola Volley', venue: 'Palasport, Offanengo', competition: 'a2f', round: 'G.16', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== A2 FEMMINILE - G.17 (6 gennaio 2027) =====
  { id: 'a2f-g17-1', date: '2027-01-06', time: '17:00', home: 'Ferraro SMI Roma Volley', away: 'Sigel Seap Marsala Volley', venue: 'Palasport, Roma', competition: 'a2f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g17-2', date: '2027-01-06', time: '17:00', home: 'C.B.L. Costa Volpino', away: 'Bartoccini +energia Perugia', venue: 'Palasport, Costa Volpino', competition: 'a2f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g17-3', date: '2027-01-06', time: '17:00', home: 'VBC Cremonese', away: 'Futura Giovani Busto Arsizio', venue: 'Palasport, Cremona', competition: 'a2f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g17-4', date: '2027-01-06', time: '17:00', home: 'Wash4Green Monviso Volley', away: 'Panbiscò Leonessa Altamura', venue: 'Palasport, Sanfront', competition: 'a2f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g17-5', date: '2027-01-06', time: '17:00', home: 'Dragons Offanengo', away: 'Club Italia', venue: 'Palasport, Offanengo', competition: 'a2f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g17-6', date: '2027-01-07', time: '17:00', home: 'Nuvolì Altafratte Padova', away: 'Olio Pantaleo Volley Fasano', venue: 'Palasport, Padova', competition: 'a2f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g17-7', date: '2027-01-06', time: '17:00', home: 'Clai Imola Volley', away: 'Akademia Sant\'Anna Messina', venue: 'Palasport, Imola', competition: 'a2f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g17-8', date: '2027-01-06', time: '17:00', home: 'Narconon Volley Melendugno', away: 'Tenaglia Altino Avastese Volley', venue: 'Palasport, Melendugno', competition: 'a2f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== A2 FEMMINILE - G.1 RITORNO (10 gennaio 2027) =====
  { id: 'a2f-g1r-1', date: '2027-01-10', time: '17:00', home: 'C.B.L. Costa Volpino', away: 'Sigel Seap Marsala Volley', venue: 'Palasport, Costa Volpino', competition: 'a2f', round: 'G.1 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g1r-2', date: '2027-01-10', time: '17:00', home: 'Futura Giovani Busto Arsizio', away: 'Bartoccini +energia Perugia', venue: 'Palasport, Busto Arsizio', competition: 'a2f', round: 'G.1 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g1r-3', date: '2027-01-10', time: '17:00', home: 'Panbiscò Leonessa Altamura', away: 'VBC Cremonese', venue: 'Palasport, Altamura', competition: 'a2f', round: 'G.1 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g1r-4', date: '2027-01-10', time: '17:00', home: 'Clai Imola Volley', away: 'Club Italia', venue: 'Palasport, Imola', competition: 'a2f', round: 'G.1 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g1r-5', date: '2027-01-10', time: '17:00', home: 'Ferraro SMI Roma Volley', away: 'Akademia Sant\'Anna Messina', venue: 'Palasport, Roma', competition: 'a2f', round: 'G.1 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g1r-6', date: '2027-01-10', time: '17:00', home: 'Nuvolì Altafratte Padova', away: 'Narconon Volley Melendugno', venue: 'Palasport, Padova', competition: 'a2f', round: 'G.1 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g1r-7', date: '2027-01-10', time: '17:00', home: 'Tenaglia Altino Avastese Volley', away: 'Wash4Green Monviso Volley', venue: 'Palasport, Altino', competition: 'a2f', round: 'G.1 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g1r-8', date: '2027-01-10', time: '17:00', home: 'Dragons Offanengo', away: 'Itas Trentino', venue: 'Palasport, Offanengo', competition: 'a2f', round: 'G.1 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== A2 FEMMINILE - G.2 RITORNO (17 gennaio 2027) =====
  { id: 'a2f-g2r-1', date: '2027-01-17', time: '17:00', home: 'Sigel Seap Marsala Volley', away: 'Futura Giovani Busto Arsizio', venue: 'Palasport, Marsala', competition: 'a2f', round: 'G.2 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g2r-2', date: '2027-01-17', time: '17:00', home: 'Ferraro SMI Roma Volley', away: 'C.B.L. Costa Volpino', venue: 'Palasport, Roma', competition: 'a2f', round: 'G.2 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g2r-3', date: '2027-01-17', time: '17:00', home: 'Bartoccini +energia Perugia', away: 'Panbiscò Leonessa Altamura', venue: 'Palasport, Perugia', competition: 'a2f', round: 'G.2 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g2r-4', date: '2027-01-17', time: '17:00', home: 'Akademia Sant\'Anna Messina', away: 'Club Italia', venue: 'Palasport, Messina', competition: 'a2f', round: 'G.2 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g2r-5', date: '2027-01-17', time: '17:00', home: 'Wash4Green Monviso Volley', away: 'Nuvolì Altafratte Padova', venue: 'Palasport, Sanfront', competition: 'a2f', round: 'G.2 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g2r-6', date: '2027-01-17', time: '17:00', home: 'VBC Cremonese', away: 'Tenaglia Altino Avastese Volley', venue: 'Palasport, Cremona', competition: 'a2f', round: 'G.2 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g2r-7', date: '2027-01-17', time: '17:00', home: 'Olio Pantaleo Volley Fasano', away: 'Dragons Offanengo', venue: 'Palasport, Fasano', competition: 'a2f', round: 'G.2 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g2r-8', date: '2027-01-17', time: '17:00', home: 'Itas Trentino', away: 'Clai Imola Volley', venue: 'BLM Group Arena, Trento', competition: 'a2f', round: 'G.2 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== A2 FEMMINILE - G.3 RITORNO (20 gennaio 2027 - infrasettimanale) =====
  { id: 'a2f-g3r-1', date: '2027-01-20', time: '20:30', home: 'Panbiscò Leonessa Altamura', away: 'Sigel Seap Marsala Volley', venue: 'Palasport, Altamura', competition: 'a2f', round: 'G.3 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g3r-2', date: '2027-01-20', time: '20:30', home: 'C.B.L. Costa Volpino', away: 'Akademia Sant\'Anna Messina', venue: 'Palasport, Costa Volpino', competition: 'a2f', round: 'G.3 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g3r-3', date: '2027-01-20', time: '20:30', home: 'Futura Giovani Busto Arsizio', away: 'Ferraro SMI Roma Volley', venue: 'Palasport, Busto Arsizio', competition: 'a2f', round: 'G.3 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g3r-4', date: '2027-01-20', time: '20:30', home: 'Club Italia', away: 'Itas Trentino', venue: 'Palasport, Imola', competition: 'a2f', round: 'G.3 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g3r-5', date: '2027-01-20', time: '20:30', home: 'Nuvolì Altafratte Padova', away: 'VBC Cremonese', venue: 'Palasport, Padova', competition: 'a2f', round: 'G.3 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g3r-6', date: '2027-01-20', time: '20:30', home: 'Tenaglia Altino Avastese Volley', away: 'Bartoccini +energia Perugia', venue: 'Palasport, Altino', competition: 'a2f', round: 'G.3 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g3r-7', date: '2027-01-20', time: '20:30', home: 'Dragons Offanengo', away: 'Narconon Volley Melendugno', venue: 'Palasport, Offanengo', competition: 'a2f', round: 'G.3 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g3r-8', date: '2027-01-20', time: '20:30', home: 'Clai Imola Volley', away: 'Olio Pantaleo Volley Fasano', venue: 'Palasport, Imola', competition: 'a2f', round: 'G.3 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== A2 FEMMINILE - G.4 RITORNO (24 gennaio 2027) =====
  { id: 'a2f-g4r-1', date: '2027-01-24', time: '17:00', home: 'Tenaglia Altino Avastese Volley', away: 'Sigel Seap Marsala Volley', venue: 'Palasport, Altino', competition: 'a2f', round: 'G.4 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g4r-2', date: '2027-01-24', time: '17:00', home: 'Futura Giovani Busto Arsizio', away: 'C.B.L. Costa Volpino', venue: 'Palasport, Busto Arsizio', competition: 'a2f', round: 'G.4 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g4r-3', date: '2027-01-24', time: '17:00', home: 'Panbiscò Leonessa Altamura', away: 'Ferraro SMI Roma Volley', venue: 'Palasport, Altamura', competition: 'a2f', round: 'G.4 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g4r-4', date: '2027-01-24', time: '17:00', home: 'Olio Pantaleo Volley Fasano', away: 'Club Italia', venue: 'Palasport, Fasano', competition: 'a2f', round: 'G.4 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g4r-5', date: '2027-01-24', time: '17:00', home: 'Bartoccini +energia Perugia', away: 'Nuvolì Altafratte Padova', venue: 'Palasport, Perugia', competition: 'a2f', round: 'G.4 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g4r-6', date: '2027-01-24', time: '17:00', home: 'Itas Trentino', away: 'Akademia Sant\'Anna Messina', venue: 'BLM Group Arena, Trento', competition: 'a2f', round: 'G.4 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g4r-7', date: '2027-01-24', time: '17:00', home: 'Wash4Green Monviso Volley', away: 'Dragons Offanengo', venue: 'Palasport, Sanfront', competition: 'a2f', round: 'G.4 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a2f-g4r-8', date: '2027-01-24', time: '17:00', home: 'Narconon Volley Melendugno', away: 'Clai Imola Volley', venue: 'Palasport, Melendugno', competition: 'a2f', round: 'G.4 Ritorno', tv: 'VBTV', streaming: ['VBTV'] },
];

// ==================== HELPERS ====================
function formatDate(dateStr: string): string {
  const date = new Date(dateStr + 'T00:00:00');
  const days = ['Domenica', 'Lunedì', 'Martedì', 'Mercoledì', 'Giovedì', 'Venerdì', 'Sabato'];
  const months = ['Gennaio', 'Febbraio', 'Marzo', 'Aprile', 'Maggio', 'Giugno', 'Luglio', 'Agosto', 'Settembre', 'Ottobre', 'Novembre', 'Dicembre'];
  return `${days[date.getDay()]} ${date.getDate()} ${months[date.getMonth()]} ${date.getFullYear()}`;
}

function formatShortDate(dateStr: string): string {
  const date = new Date(dateStr + 'T00:00:00');
  const days = ['Dom', 'Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab'];
  return `${days[date.getDay()]} ${date.getDate()}`;
}

function formatShortDateWithMonth(dateStr: string): string {
  const [, month, day] = dateStr.split('-');
  const weekday = formatShortDate(dateStr).split(' ')[0];
  return `${weekday} ${day}/${month}`;
}

function formatShortDateWithYear(dateStr: string): string {
  const [year, month, day] = dateStr.split('-');
  const weekday = formatShortDate(dateStr).split(' ')[0];
  return `${weekday} · ${day}/${month}/${year.slice(-2)}`;
}

function shortenTeamName(name: string, maxLength = 20): string {
  const normalizedName = name.replace(/\s+/g, ' ').trim();
  if (normalizedName.length <= maxLength) return normalizedName;

  const prefix = normalizedName.slice(0, maxLength - 1).trimEnd();
  const lastSpace = prefix.lastIndexOf(' ');
  return `${lastSpace >= maxLength * 0.6 ? prefix.slice(0, lastSpace) : prefix}…`;
}

function normalizeTeamName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
    .replace(/\s+/g, ' ');
}

function getCompetition(key: CompetitionKey): Competition {
  return competitions.find(c => c.key === key)!;
}

function findStandingsTable(standings: StandingsTable[], competition: CompetitionKey, group?: string) {
  return standings.find(table => table.competition === competition && table.group === group);
}

function getGroupLabel(table?: StandingsTable, group?: string) {
  if (table?.groupName === 'Unico' || group === 'U') return 'Girone Unico';
  return `Girone ${table?.groupName ?? group ?? 'non indicato'}`;
}

function getTodayString(): string {
  return formatDateKey(new Date());
}

function getCurrentWeekStart(): string {
  const today = new Date();
  const dayOfWeek = today.getDay();
  const diff = today.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
  const monday = new Date(today.setDate(diff));
  return formatDateKey(monday);
}

function scrollToElement(element: HTMLElement) {
  const navigationHeight = document.querySelector('nav')?.getBoundingClientRect().height ?? 0;
  window.scrollTo({
    top: window.scrollY + element.getBoundingClientRect().top - navigationHeight - 12,
    behavior: 'smooth',
  });
}

function getCurrentSeasonLabel(): string {
  const now = new Date();
  const startYear = now.getMonth() >= 7 ? now.getFullYear() : now.getFullYear() - 1;
  return `${startYear}/${String(startYear + 1).slice(-2)}`;
}

function isRecentResult(value: unknown): value is RecentResult {
  if (!value || typeof value !== 'object') return false;
  const result = value as Partial<RecentResult>;
  return typeof result.date === 'string' &&
    typeof result.time === 'string' &&
    typeof result.opponent === 'string' &&
    typeof result.teamSets === 'number' &&
    typeof result.opponentSets === 'number' &&
    typeof result.isHome === 'boolean';
}

function isStandingTeam(value: unknown): value is StandingTeam {
  if (!value || typeof value !== 'object') return false;
  const team = value as Partial<StandingTeam>;
  return typeof team.id === 'string' &&
    typeof team.name === 'string' &&
    typeof team.position === 'number' &&
    typeof team.points === 'number' &&
    typeof team.played === 'number' &&
    typeof team.won === 'number' &&
    typeof team.lost === 'number' &&
    Array.isArray(team.recent) &&
    team.recent.every(isRecentResult);
}

function isStandingsTable(value: unknown): value is StandingsTable {
  if (!value || typeof value !== 'object') return false;
  const table = value as Partial<StandingsTable>;
  return competitions.some(competition => competition.key === table.competition) &&
    typeof table.series === 'string' &&
    (table.gender === 'M' || table.gender === 'F') &&
    typeof table.group === 'string' &&
    typeof table.groupName === 'string' &&
    typeof table.title === 'string' &&
    typeof table.url === 'string' &&
    Array.isArray(table.teams) &&
    table.teams.length > 0 &&
    table.teams.every(isStandingTeam);
}

function isCalendarFeed(value: unknown): value is CalendarFeed {
  if (!value || typeof value !== 'object') return false;
  const feed = value as Partial<CalendarFeed>;
  return typeof feed.generatedAt === 'string' &&
    Number.isFinite(Date.parse(feed.generatedAt)) &&
    (feed.sourceStatus === undefined ||
      (typeof feed.sourceStatus === 'object' && feed.sourceStatus !== null &&
        Object.values(feed.sourceStatus).every(source =>
          source !== null && typeof source === 'object' &&
          typeof source.label === 'string' &&
          typeof source.updatedAt === 'string' && Number.isFinite(Date.parse(source.updatedAt)) &&
          typeof source.stale === 'boolean'))) &&
    Array.isArray(feed.matches) &&
    Array.isArray(feed.standings) &&
    feed.standings.length > 0 &&
    feed.standings.every(isStandingsTable) &&
    feed.matches.every(match =>
      typeof match.id === 'string' &&
      typeof match.date === 'string' &&
      isCalendarDate(match.date) &&
      typeof match.time === 'string' &&
      typeof match.home === 'string' &&
      typeof match.away === 'string' &&
      (match.tournament !== undefined
        ? (match.homeTeamId === undefined || typeof match.homeTeamId === 'string') &&
          (match.awayTeamId === undefined || typeof match.awayTeamId === 'string')
        : typeof match.homeTeamId === 'string' &&
          (match.restingTeam !== undefined || typeof match.awayTeamId === 'string')) &&
      typeof match.venue === 'string' &&
      competitions.some(competition => competition.key === match.competition) &&
      typeof match.group === 'string' &&
      typeof match.round === 'string' &&
      (match.tournament === undefined || typeof match.tournament === 'string') &&
      (match.restingTeam === undefined || typeof match.restingTeam === 'string') &&
      (match.tv === undefined || typeof match.tv === 'string') &&
      (match.streaming === undefined ||
        (Array.isArray(match.streaming) && match.streaming.every(channel => typeof channel === 'string'))) &&
      (match.detailUrl === undefined ||
        (typeof match.detailUrl === 'string' && getOfficialMatchDetailUrl(match.detailUrl) !== undefined)) &&
      (match.forecastSnapshot === undefined || isForecastSnapshot(match.forecastSnapshot)) &&
      (match.teamSnapshot === undefined || isTeamSnapshot(match.teamSnapshot)) &&
      (match.liveScore === undefined || isLiveScore(match.liveScore)) &&
      (match.youtube === undefined || isYoutubeVideo(match.youtube)) &&
      (match.youtubeAlternates === undefined ||
        (Array.isArray(match.youtubeAlternates) && match.youtubeAlternates.every(isYoutubeVideo))) &&
      (match.youtubeHighlights === undefined ||
        (Array.isArray(match.youtubeHighlights) && match.youtubeHighlights.every(isYoutubeHighlight))) &&
      (match.result === undefined ||
        (typeof match.result.homeSets === 'number' &&
          typeof match.result.awaySets === 'number' &&
          (match.result.setPoints === undefined ||
            (Array.isArray(match.result.setPoints) &&
              match.result.setPoints.every(set => typeof set.home === 'number' && typeof set.away === 'number')))))
    );
}

// ==================== COMPONENTS ====================

function TeamSummary({
  standings,
  teamId,
  competition,
  group,
  match,
  recentResultsByTeam,
  menuId,
  align = 'left',
}: {
  standings: StandingsTable[];
  teamId?: string;
  competition: CompetitionKey;
  group?: string;
  match: Match;
  recentResultsByTeam: Map<string, RecentResult[]>;
  menuId: string;
  align?: 'left' | 'right';
}) {
  const [showRecent, setShowRecent] = useState(false);
  const [expandedOpponent, setExpandedOpponent] = useState<string | null>(null);
  const context = useContext(ForecastContext);
  const snapshot = getTeamSnapshot(match) ?? context?.teamSnapshots.get(match.id);
  const conditions = teamId === match.homeTeamId ? snapshot?.home : snapshot?.away;
  const historical = Boolean(match.result || (context && (
    match.date < context.now.slice(0, 10) ||
    (/^([01]\d|2[0-3]):[0-5]\d$/.test(match.time) && `${match.date}T${match.time}` <= context.now))));
  const table = findStandingsTable(standings, competition, group) ??
    standings.find(entry =>
      entry.competition === competition && entry.teams.some(team => team.id === teamId)
    );
  const team = table?.teams.find(entry => entry.id === teamId);
  if (!team && !conditions) return null;
  const recentResultsId = `recent-${menuId}`;
  const matchDateTime = `${match.date}T${match.time}`;
  const recentResults = conditions?.recent ?? (!historical && teamId
    ? (recentResultsByTeam.get(teamId) ?? [])
      .filter(result => `${result.date}T${result.time}` < matchDateTime)
      .slice(-5)
      .reverse()
    : []);
  const position = conditions ? conditions.position : historical ? undefined : team?.position;
  const teamName = team?.name ?? (teamId === match.homeTeamId ? match.home : match.away);

  return (
    <div className={`mt-1 min-w-0 text-[11px] leading-snug text-gray-600 sm:text-xs ${align === 'right' ? 'text-right' : ''}`}>
      <div className="font-semibold text-gray-700">
        {position !== undefined ? `#${position} in classifica` : 'Classifica non disponibile'}
      </div>
      {snapshot?.origin === 'recorded' && (
        <div className="text-gray-500">
          Dati salvati prima della gara
        </div>
      )}
      {historical && !snapshot && <div className="text-gray-500">Dati pre-gara non disponibili</div>}
      {recentResults.length > 0 && (
        <>
          <button
            type="button"
            onClick={() => setShowRecent(!showRecent)}
            aria-expanded={showRecent}
            aria-controls={recentResultsId}
            aria-label={`Ultimi 5 risultati di ${teamName}`}
            className={`mt-1 inline-flex min-h-7 items-center gap-1 px-1 font-medium text-blue-700 hover:text-blue-900 ${align === 'right' ? 'ml-auto' : ''}`}
          >
            {showRecent ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            Ultimi 5 risultati
          </button>
          {showRecent && (
            <div id={recentResultsId} className="mt-1 space-y-0.5">
              {recentResults.map((result, index) => {
                const isWin = result.teamSets > result.opponentSets;
                const dotColor = isWin
                  ? result.opponentSets <= 1 ? 'bg-green-600' : 'bg-green-300'
                  : result.teamSets === 2 ? 'bg-orange-400' : 'bg-red-600';
                const homeSets = result.isHome ? result.teamSets : result.opponentSets;
                const awaySets = result.isHome ? result.opponentSets : result.teamSets;
                const resultLabel = `${homeSets}-${awaySets}`;
                const recentDate = formatShortDateWithMonth(result.date);
                const fullResultLabel = `${recentDate} ${result.isHome ? 'in casa' : 'in trasferta'} vs ${result.opponent} ${resultLabel}`;
                const resultKey = `${result.date}-${result.opponent}-${index}`;
                const isOpponentExpanded = expandedOpponent === resultKey;
                return (
                  <div
                    key={resultKey}
                    aria-label={fullResultLabel}
                    title={fullResultLabel}
                    className={`flex min-w-0 items-start gap-1.5 ${align === 'right' ? 'justify-end' : ''}`}
                  >
                    <span
                      aria-label={isWin ? 'Vittoria' : 'Sconfitta'}
                      title={isWin ? 'Vittoria' : 'Sconfitta'}
                      className={`mt-1 inline-block h-2 w-2 flex-shrink-0 rounded-full ${dotColor}`}
                    />
                    <span
                      aria-label={result.isHome ? 'In casa' : 'In trasferta'}
                      title={result.isHome ? 'In casa' : 'In trasferta'}
                      className="w-3 flex-shrink-0 text-center font-semibold text-gray-500"
                    >
                      {result.isHome ? 'C' : 'T'}
                    </span>
                    <span className={`min-w-0 flex-1 whitespace-normal break-words ${align === 'right' ? 'text-right' : ''}`}>
                      {recentDate} vs{' '}
                      <button
                        type="button"
                        aria-label={`${isOpponentExpanded ? 'Abbrevia' : 'Mostra il nome completo di'} ${result.opponent}`}
                        aria-expanded={isOpponentExpanded}
                        title={result.opponent}
                        onClick={() => setExpandedOpponent(isOpponentExpanded ? null : resultKey)}
                        className="inline cursor-pointer text-left text-gray-600 hover:underline focus-visible:underline"
                      >
                        {isOpponentExpanded ? result.opponent : shortenTeamName(result.opponent, 14)}
                      </button>
                    </span>
                    <span className="flex-shrink-0 font-semibold text-gray-700">{resultLabel}</span>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function MatchContextBadge({ tournament }: { tournament?: string }) {
  const isCup = Boolean(tournament);
  return (
    <span
      title={isCup ? `Coppa: ${tournament}` : 'Campionato'}
      className={isCup
        ? 'rounded-full border border-violet-200 bg-violet-50 px-2 py-0.5 text-xs font-semibold text-violet-800'
        : 'rounded-full border border-gray-200 bg-gray-50 px-2 py-0.5 text-xs font-semibold text-gray-700'}
    >
      {tournament ?? 'Campionato'}
    </span>
  );
}

function FollowButton({ match, inFollowedList = false }: { match: FollowedMatch; inFollowedList?: boolean }) {
  const context = useContext(FollowedMatchesContext);
  if (!context) throw new Error('Contesto gare seguite non disponibile');
  const followed = context.keys.has(followedMatchKey(match));
  const action = followed ? 'Rimuovi dalle gare che seguo' : 'Aggiungi alle gare che seguo';
  return (
    <button
      type="button"
      onClick={() => {
        context.toggle(match);
        if (inFollowedList && followed) document.getElementById('followed-matches-heading')?.focus();
      }}
      aria-pressed={followed}
      aria-label={`${action}: ${match.home} - ${match.away}`}
      className={`inline-flex flex-shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 ${
        followed ? 'border-blue-300 bg-blue-100 text-blue-800 hover:bg-blue-200' : 'border-gray-300 bg-white text-gray-700 hover:bg-gray-100'
      }`}
    >
      {followed ? (inFollowedList ? 'Rimuovi' : 'Seguita ✓') : 'Segui'}
    </button>
  );
}

function FavoriteStar({ team, favorite, onToggle }: {
  team: Pick<FavoriteTeam, 'competition' | 'group' | 'id' | 'name'>;
  favorite: boolean;
  onToggle: (team: Pick<FavoriteTeam, 'competition' | 'group' | 'id' | 'name'>) => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={favorite}
      aria-label={`${favorite ? 'Rimuovi' : 'Aggiungi'} ${team.name} ${favorite ? 'dalle' : 'alle'} squadre preferite (${competitions.find(comp => comp.key === team.competition)?.shortName ?? team.competition}${team.group ? `, ${team.group}` : ''})`}
      title={favorite ? 'Rimuovi dai preferiti' : 'Aggiungi ai preferiti'}
      onClick={() => onToggle(team)}
      className={`inline-flex h-8 w-8 flex-shrink-0 items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 ${favorite ? 'text-amber-500' : 'text-gray-500 hover:text-amber-500'}`}
    >
      <Star size={18} fill={favorite ? 'currentColor' : 'none'} />
    </button>
  );
}

const MatchCard = memo(function MatchCard({ match, standings, firstLeg, recentResultsByTeam, sourceStatus, inFollowedList = false }: {
  match: Match;
  standings: StandingsTable[];
  firstLeg?: Match;
  recentResultsByTeam: Map<string, RecentResult[]>;
  sourceStatus: SourceStatus;
  inFollowedList?: boolean;
}) {
  const comp = getCompetition(match.competition);
  const isToday = match.date === getTodayString();

  if (match.restingTeam) {
    return (
      <div className={`rounded-xl border ${comp.borderColor} ${comp.bgColor} p-4 ${isToday ? 'ring-2 ring-amber-400' : ''}`}>
        <div className="flex items-center gap-2 mb-2 flex-wrap">
          <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${comp.bgColor} ${comp.color} border ${comp.borderColor}`}>
            {comp.shortName}
          </span>
          <MatchContextBadge tournament={match.tournament} />
          <span className="text-xs text-gray-500">{match.round}</span>
          {isToday && (
            <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
              OGGI
            </span>
          )}
        </div>
        <p className="font-semibold text-gray-800 text-sm sm:text-base">
          ⏸️ {match.restingTeam} <span className="font-normal text-gray-600">riposa</span>
        </p>
      </div>
    );
  }

  return (
    <MatchDetailsCard
      match={match}
      comp={comp}
      isToday={isToday}
      standings={standings}
      firstLeg={firstLeg}
      recentResultsByTeam={recentResultsByTeam}
      sourceStatus={sourceStatus}
      inFollowedList={inFollowedList}
    />
  );
});

function BroadcastBadge({ label, match, kind, alternate }: {
  label: string; match: Match; kind: 'tv' | 'streaming'; alternate?: YoutubeVideo;
}) {
  const context = useContext(ForecastContext);
  const video = context && isYoutubeLabel(label) ? currentYoutubeVideo(alternate ?? match.youtube, context.clockNow) : undefined;
  if (isYoutubeLabel(label) && !video) return null;
  const isLive = Boolean(video && context && isYoutubeLive(video, context.youtubeLive, context.clockNow));
  const countdown = video && context && youtubeCountdown(video, context.youtubeLive, context.clockNow, match);
  const url = video ? `https://www.youtube.com/watch?v=${video.id}` : getBroadcastUrl(label, match.id, match.competition);
  const className = `inline-flex items-center gap-1 text-xs px-2 py-1 rounded-full font-medium ${
    kind === 'tv' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'
  }`;
  const content = <>{kind === 'tv' ? <Tv size={11} /> : <Monitor size={11} />} {label}
    {isLive && <span className="font-bold text-red-700">Live</span>}
    {countdown && <span className="font-bold">{countdown}</span>}
    {video?.unavailableInItaly && <span>Non disponibile in Italia</span>}</>;

  return url ? (
    <a href={url} target="_blank" rel="noopener noreferrer" className={`${className} hover:underline focus-visible:outline focus-visible:outline-2`} aria-label={`Apri ${label}${isLive ? ' in diretta' : countdown ? `, ${countdown}` : ''}${video?.unavailableInItaly ? ', non disponibile in Italia' : ''} (nuova scheda)`}>
      {content}
    </a>
  ) : <span className={className}>{content}</span>;
}

function MatchDetailsCard({ match, comp, isToday, standings, firstLeg, recentResultsByTeam, sourceStatus, inFollowedList }: {
  match: Match;
  comp: Competition;
  isToday: boolean;
  standings: StandingsTable[];
  firstLeg?: Match;
  recentResultsByTeam: Map<string, RecentResult[]>;
  sourceStatus: SourceStatus;
  inFollowedList: boolean;
}) {
  const forecastContext = useContext(ForecastContext);
  const instanceId = useId();
  const [showCoverage, setShowCoverage] = useState(false);
  const [showForecast, setShowForecast] = useState(false);
  const hasSpecificBroadcast = Boolean(
    (match.tv && !isYoutubeLabel(match.tv)) ||
    match.streaming?.some(label => !isYoutubeLabel(label)) ||
    (forecastContext && [match.youtube, ...(match.youtubeAlternates ?? [])]
      .some(video => currentYoutubeVideo(video, forecastContext.clockNow)))
  );
  const coveragePanelId = `coverage-${instanceId}`;
  const forecastPanelId = `forecast-${instanceId}`;
  const updatedAt = getMatchUpdate(match, sourceStatus);
  const forecastSnapshot = getForecastSnapshot(match);
  const forecast = forecastSnapshot?.prediction;
  const forecastPercentages = forecast ? roundForecastProbabilities(forecast.probabilities) : [];
  const representativeScore = forecast ? getRepresentativeScore(forecast.probabilities) : undefined;
  const mostLikelyScore = forecast?.probabilities.reduce((best, item) =>
    item.probability > best.probability ? item : best).score;
  const homeWinPercentage = forecastPercentages.filter(item => item.score.startsWith('3-'))
    .reduce((sum, item) => sum + item.percentage, 0);
  const matchStarted = Boolean(match.result || (forecastContext &&
    /^([01]\d|2[0-3]):[0-5]\d$/.test(match.time) &&
    `${match.date}T${match.time}` <= forecastContext.now));
  const liveScoreUrl = forecastContext && getOfficialLiveScoreUrl(match, forecastContext.now);
  const liveScore = forecastContext ? getCurrentLiveScore({
    ...match, liveScore: forecastContext.liveScores.get(match.id) ?? match.liveScore,
  }, Date.now()) : undefined;

  const teamName = (name: string, teamId?: string) => {
    const rosterUrl = getRosterUrl(match.competition, teamId, match.date);
    const channelUrl = getClubChannelUrl(match.competition, teamId, match.date);
    const logoUrl = getTeamLogoUrl(match.competition, teamId);
    return (
      <div className="font-bold">
        <span className="inline-flex items-center gap-1.5">
          {logoUrl && (
            <img
              src={logoUrl}
              alt=""
              loading="lazy"
              referrerPolicy="no-referrer"
              className="h-6 w-6 shrink-0 object-contain"
            />
          )}
          <span>{getShortTeamName(name)}</span>
        </span>{' '}
        {rosterUrl ? (
          <a
            href={rosterUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Rosa ${name} (si apre in una nuova scheda)`}
            className="inline-block text-xs font-medium text-blue-700 underline hover:text-blue-900"
          >
            Rosa ↗
          </a>
        ) : (
          <span className="inline-block text-xs font-normal text-gray-500">Rosa non disponibile</span>
        )}
        {channelUrl && (
          <>
            {' '}
            <a
              href={channelUrl}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Canale YouTube ${name} (si apre in una nuova scheda)`}
              className="inline-block text-xs font-medium text-red-700 underline hover:text-red-900"
            >
              YouTube ↗
            </a>
          </>
        )}
      </div>
    );
  };

  return (
    <div className={`rounded-xl border ${comp.borderColor} ${comp.bgColor} p-4 hover:shadow-md transition-all duration-200 ${isToday ? 'ring-2 ring-amber-400' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${comp.bgColor} ${comp.color} border ${comp.borderColor}`}>
              {comp.shortName}
            </span>
            <MatchContextBadge tournament={match.tournament} />
            <span className="text-xs text-gray-500">{match.round}</span>
            {isToday && (
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                OGGI
              </span>
            )}
          </div>
          <div className="mb-2 flex justify-end">
            <FollowButton match={match} inFollowedList={inFollowedList} />
          </div>
          <div className="grid grid-cols-1 gap-2 font-semibold text-gray-900 text-sm sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:text-base">
            <div className="min-w-0">
              {teamName(match.home, match.homeTeamId)}
              <TeamSummary
                standings={standings}
                teamId={match.homeTeamId}
                competition={match.competition}
                group={match.group}
                match={match}
                recentResultsByTeam={recentResultsByTeam}
                menuId={`${instanceId}-home`}
              />
            </div>
            <span className="justify-self-center text-gray-400 sm:self-start">vs</span>
            <div className="min-w-0 text-right">
              {teamName(match.away, match.awayTeamId)}
              <TeamSummary
                standings={standings}
                teamId={match.awayTeamId}
                competition={match.competition}
                group={match.group}
                match={match}
                recentResultsByTeam={recentResultsByTeam}
                menuId={`${instanceId}-away`}
                align="right"
              />
            </div>
          </div>
          <MatchScore result={match.result} liveScore={liveScore} detailUrl={match.detailUrl} />
          {match.result && forecastContext && currentYoutubeHighlights(match.youtubeHighlights, forecastContext.clockNow).map(highlight => (
            <a key={highlight.id} href={`https://www.youtube.com/watch?v=${highlight.id}`} target="_blank" rel="noopener noreferrer"
              className="mt-2 inline-flex items-center gap-1 rounded-full bg-purple-100 px-3 py-1 text-xs font-semibold text-purple-800 hover:underline focus-visible:outline focus-visible:outline-2"
              title={highlight.channel} aria-label={`Apri highlights su ${highlight.channel} (nuova scheda)`}>
              <Monitor size={12} /> Highlights
            </a>
          ))}
          {match.result && (!match.youtubeHighlights || match.youtubeHighlights.length === 0) && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-1 text-xs font-medium text-amber-800">
              Highlights: in attesa
            </span>
          )}
          {firstLeg?.result && (
            <p className="mt-2 break-words text-xs text-gray-600">
              <strong>Andata ({formatShortDateWithYear(firstLeg.date)} · {firstLeg.round}):</strong>{' '}
              {firstLeg.home} {firstLeg.result.homeSets}-{firstLeg.result.awaySets} {firstLeg.away}
            </p>
          )}
          <div className="text-xs text-gray-500 mt-1 flex items-center gap-1 flex-wrap">
            <span>🕐 {match.time}</span>
            <span className="mx-1">•</span>
            <span>📍 {match.venue}</span>
          </div>
          {liveScoreUrl && (
            <div className="mt-2 flex flex-col items-center text-center">
              <a href={liveScoreUrl} target="_blank" rel="noopener noreferrer"
                aria-label={`Apri il livescore ufficiale di ${comp.shortName} (nuova scheda)`}
                className="inline-flex items-center gap-1 rounded-full border border-blue-200 bg-white px-3 py-1 text-xs font-semibold text-blue-700 motion-safe:animate-pulse hover:bg-blue-50 hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
                Live Score ufficiale <ExternalLink size={12} />
              </a>
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {match.tv && <BroadcastBadge label={match.tv} match={match} kind="tv" />}
        {match.streaming?.map((s, i) => <BroadcastBadge key={i} label={s} match={match} kind="streaming" />)}
        {forecastContext && currentYoutubeVideo(match.youtube, forecastContext.clockNow) &&
          ![match.tv, ...(match.streaming ?? [])].some(label => label && isYoutubeLabel(label)) &&
          <BroadcastBadge label="YouTube" match={match} kind="streaming" />}
        {forecastContext && match.youtubeAlternates?.filter(video => currentYoutubeVideo(video, forecastContext.clockNow)).map(video => (
          <BroadcastBadge key={video.id} label={video.source === 'spike' ? 'YouTube Spike Volley' : 'YouTube'}
            match={match} kind="streaming" alternate={video} />
        ))}
      </div>
      <>
          <button
            type="button"
            onClick={() => setShowForecast(!showForecast)}
            aria-expanded={showForecast}
            aria-controls={forecastPanelId}
            aria-label={`Pronostico ${match.home} - ${match.away}`}
            className="mt-3 flex w-full items-center gap-2 rounded-lg border border-indigo-200 bg-indigo-50 px-3 py-2 text-left text-sm font-semibold text-indigo-900 hover:bg-indigo-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-600"
          >
            {showForecast ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
            Pronostico e probabilità
          </button>
          {showForecast && (
            <div id={forecastPanelId} className="mt-2 rounded-lg border border-indigo-100 bg-white/70 px-3 py-2 text-sm text-gray-700">
              {forecast && representativeScore && mostLikelyScore ? (
                <>
                  <p>
                    <strong className="text-indigo-800">
                      Probabilità di vittoria: {match.home} (casa) {homeWinPercentage}% · {match.away} (trasferta) {100 - homeWinPercentage}%.
                    </strong>
                  </p>
                  <p className="mt-1 font-semibold">Pronostico di sintesi (set casa - set trasferta):</p>
                  <p>In casa: {match.home} — <strong>{representativeScore[0]} set</strong></p>
                  <p>In trasferta: {match.away} — <strong>{representativeScore[2]} set</strong></p>
                  <p className="mt-1">
                    Probabilità di questo punteggio: <strong>{forecastPercentages.find(item => item.score === representativeScore)!.percentage}%</strong>.
                    È scelto per ridurre l'errore medio atteso sui set, considerando tutti i risultati.
                    Non è necessariamente il più probabile; un 3-2 può riflettere anche l'incertezza sulla vincitrice.
                  </p>
                  <p className="mt-2 font-semibold">Probabilità stimate per risultato (set casa - set trasferta):</p>
                  <div className="mt-1 grid grid-cols-3 gap-x-3 gap-y-1">
                    {forecastPercentages.map(({ score, percentage }) => (
                      <span key={score}>{score}: <strong>{percentage}%</strong></span>
                    ))}
                  </div>
                  <p className="mt-1">
                    Il singolo risultato più probabile è <strong>{mostLikelyScore}</strong>.
                    La probabilità di vittoria somma i tre punteggi favorevoli e può indicare l'altra squadra.
                  </p>
                  <p className="mt-1">
                    Indice di confronto: rating e forza avversarie 25%, andamento stagionale 18%, forma recente 16%,
                    casa/trasferta 14%, set 12%, scontri diretti 6%, classifica 5%, riposo 4%.
                    Sono pesi indicativi dei fattori, non probabilità.
                    {' '}Analizzate {forecast.homeGames} e {forecast.awayGames} gare.
                    {' '}{match.home} in casa: {forecast.homeVenueWins} vinte e {forecast.homeVenueGames - forecast.homeVenueWins} perse;
                    {' '}{match.away} in trasferta: {forecast.awayVenueWins} vinte e {forecast.awayVenueGames - forecast.awayVenueWins} perse.
                  </p>
                  {forecast.previousMeeting && (
                    <p className="mt-1">
                      Ultimo scontro diretto: {forecast.previousMeeting.homeTeamId === match.homeTeamId ? match.home : match.away} (casa)
                      {' '}{forecast.previousMeeting.homeSets} - {forecast.previousMeeting.awaySets}{' '}
                      {forecast.previousMeeting.homeTeamId === match.homeTeamId ? match.away : match.home} (trasferta)
                      {' '}· {formatShortDateWithYear(forecast.previousMeeting.date)}.
                    </p>
                  )}
                  <p className="mt-1 text-gray-500">Stima non garantita, basata sui dati disponibili; non considera infortuni o formazioni.</p>
                  {forecastSnapshot && (
                    <p className="mt-1 text-gray-500">
                      {forecastSnapshot.origin === 'reconstructed'
                        ? `Stima ricostruita dopo la gara il ${formatMatchUpdate(forecastSnapshot.createdAt)}, usando solo risultati precedenti al giorno della partita. Non è un pronostico pubblicato prima della gara.`
                        : `Probabilità salvate prima della gara: ${formatMatchUpdate(forecastSnapshot.createdAt)}. Il punteggio di sintesi è ricalcolato da queste probabilità.`}
                    </p>
                  )}
                </>
              ) : (
                <p className="mt-1">
                  <strong>Pronostico non disponibile.</strong>{' '}
                  {match.tournament
                    ? /^Coppa Italia\b/i.test(match.tournament)
                      ? 'Dati storici precedenti alla gara insufficienti per elaborare il pronostico della Coppa Italia.'
                      : 'I pronostici delle altre coppe europee o internazionali non sono disponibili.'
                    : matchStarted
                      ? 'Dati storici precedenti alla gara insufficienti per ricostruire il pronostico.'
                      : 'Attendi il prossimo aggiornamento: servono dati storici sufficienti e un orario di inizio valido.'}
                </p>
              )}
            </div>
          )}
      </>
      <button
        type="button"
        onClick={() => setShowCoverage(!showCoverage)}
        aria-expanded={showCoverage}
        aria-controls={coveragePanelId}
        className="mt-2 text-xs text-gray-600 hover:text-gray-900 flex items-center gap-1"
      >
        {showCoverage ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        Copertura del campionato
      </button>

      {showCoverage && (
        <div id={coveragePanelId} className="mt-2 p-3 bg-white/70 rounded-lg text-xs text-gray-600 space-y-1">
          <p>
            <strong>Programmazione della singola gara:</strong>{' '}
            {hasSpecificBroadcast
              ? 'i badge mostrati sopra riportano le emittenti presenti nei dati.'
              : 'non è specificata nei dati; verifica gli aggiornamenti della competizione.'}
          </p>
          <p>
            <strong>Copertura generale:</strong> {comp.broadcastSummary}
            <span className="block text-gray-500">
              Questa informazione non conferma il palinsesto del singolo incontro.
            </span>
          </p>
          <div className="flex flex-wrap gap-x-3 gap-y-1 py-1">
            {comp.broadcastLinks.map(link => (
              <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline inline-flex items-center gap-1">
                {link.label} <ExternalLink size={10} />
              </a>
            ))}
          </div>
          <p>
            <a href={comp.federvolleyUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline inline-flex items-center gap-1">
              Calendario e classifica ufficiali <ExternalLink size={10} />
            </a>
          </p>
        </div>
      )}
      <p className="mt-1 text-xs text-gray-500" title="Data più vecchia tra le fonti utilizzate per la gara">
        {updatedAt ? `Aggiornato il ${formatMatchUpdate(updatedAt)}` : 'Aggiornamento non disponibile'}
      </p>
    </div>
  );
}

const DaySection = memo(function DaySection({
  date,
  today,
  dayMatches,
  standings,
  firstLegs,
  recentResultsByTeam,
  sourceStatus,
}: {
  date: string;
  today: string;
  dayMatches: Match[];
  standings: StandingsTable[];
  firstLegs: Map<string, Match>;
  recentResultsByTeam: Map<string, RecentResult[]>;
  sourceStatus: SourceStatus;
}) {
  const sectionRef = useRef<HTMLDivElement>(null);
  const headerRef = useRef<HTMLDivElement>(null);
  const isToday = date === today;
  const dayName = formatDate(date);

  if (dayMatches.length === 0) return null;

  const matchCount = dayMatches.filter(match => !match.restingTeam).length;
  const restingCount = dayMatches.length - matchCount;
  const competitionGroups = competitions
    .filter(comp => dayMatches.some(match => match.competition === comp.key))
    .map(comp => ({
      competition: comp,
      matches: dayMatches.filter(match => match.competition === comp.key),
    }));
  const categoryTags = new Map<string, {
    competition: Competition;
    group?: string;
    tournament?: string;
    descriptor?: string;
    target: Match;
    matchCount: number;
    pendingCount: number;
  }>();
  for (const match of dayMatches) {
    if (match.restingTeam) continue;
    const competition = getCompetition(match.competition);
    const group = match.group ?? match.round.match(/Girone\s+([A-Za-z]+)/i)?.[1];
    const table = findStandingsTable(standings, competition.key, group);
    const tournament = match.tournament;
    const tagGroup = !tournament ? group : undefined;
    const descriptor = tournament
      ? tournament
      : tagGroup
        ? getGroupLabel(table, tagGroup)
        : undefined;
    const key = tournament
      ? `cup:${competition.key}:${tournament}`
      : tagGroup
        ? `${competition.key}:${tagGroup}`
        : competition.key;
    const tag = categoryTags.get(key);
    if (tag) {
      tag.matchCount += 1;
      if (!match.result) tag.pendingCount += 1;
    } else {
      categoryTags.set(key, {
        competition,
        group: tagGroup,
        tournament,
        descriptor,
        target: match,
        matchCount: 1,
        pendingCount: match.result ? 0 : 1,
      });
    }
  }
  const sortedCategoryTags = [...categoryTags.values()].sort((a, b) =>
    competitions.findIndex(competition => competition.key === a.competition.key) -
    competitions.findIndex(competition => competition.key === b.competition.key) ||
    (a.descriptor ?? '').localeCompare(b.descriptor ?? '', 'it', { numeric: true })
  );
  const returnToDayIndex = () => {
    if (!sectionRef.current) return;
    scrollToElement(sectionRef.current);
    headerRef.current?.querySelector<HTMLButtonElement>('button')?.focus({ preventScroll: true });
  };

  return (
    <div ref={sectionRef} id={`day-${date}`} className="mb-8">
      <div ref={headerRef} className={`py-3 px-4 rounded-xl mb-4 ${isToday ? 'bg-gradient-to-r from-amber-100 to-orange-100 border-2 border-amber-300' : 'bg-white border border-gray-200 shadow-sm'}`}>
        <div className="flex items-center justify-between">
          <h3 className={`font-bold text-lg ${isToday ? 'text-amber-800' : 'text-gray-900'}`}>
            {isToday && <span className="mr-2">📍</span>}
            {dayName}
          </h3>
          <span className={`text-sm font-medium px-3 py-1 rounded-full ${isToday ? 'bg-amber-200 text-amber-800' : 'bg-green-100 text-green-700'}`}>
            {matchCount} {matchCount === 1 ? 'partita' : 'partite'}
            {restingCount > 0 && ` • ${restingCount} ${restingCount === 1 ? 'riposo' : 'riposi'}`}
          </span>
        </div>
        {sortedCategoryTags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {sortedCategoryTags.map(({ competition, group, tournament, descriptor, target, matchCount, pendingCount }) => (
              <button
                key={tournament
                  ? `cup:${competition.key}:${tournament}`
                  : group
                    ? `${competition.key}:${group}`
                    : competition.key}
                type="button"
                onClick={() => {
                  const targetGroup = target.group ?? target.round.match(/Girone\s+([A-Za-z]+)/i)?.[1] ?? '';
                  const targetId = competition.groups.length === 1
                    ? `day-category-${date}-${competition.key}`
                    : `day-group-${date}-${competition.key}-${encodeURIComponent(targetGroup)}`;
                  const element = document.getElementById(targetId);
                  if (!element) {
                    console.error(`Sezione non trovata: ${targetId}`);
                    return;
                  }
                  scrollToElement(element);
                }}
                aria-label={`Vai a ${competition.shortName}${descriptor ? `, ${descriptor}` : ''}, ${matchCount} ${matchCount === 1 ? 'gara' : 'gare'}${pendingCount > 0 ? `, ${pendingCount} senza risultato` : ''}`}
                title={`Vai a ${competition.shortName}${descriptor ? ` · ${descriptor}` : ''}`}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-all hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${competition.bgColor} ${competition.color} ${competition.borderColor}`}
              >
                <span>{competition.gender === 'M' ? '♂' : '♀'}</span>
                {competition.shortName}
                {descriptor && <span className="font-normal">· {descriptor}</span>}
                <span>({matchCount})</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {competitionGroups.map(({ competition, matches }) => {
        if (competition.groups.length === 1) {
          const table = findStandingsTable(standings, competition.key, matches[0]?.group);
          return (
            <div key={competition.key} id={`day-category-${date}-${competition.key}`} className="mb-5">
              <div className="mb-3 flex flex-wrap items-center gap-2">
                <h4 className={`text-sm font-bold ${competition.color}`}>{competition.shortName}</h4>
                {table && (
                  <a href={table.url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline inline-flex items-center gap-1">
                    Classifica {getGroupLabel(table, table.group)} <ExternalLink size={10} />
                  </a>
                )}
                <button type="button" onClick={returnToDayIndex} className="text-xs text-blue-600 hover:underline" aria-label={`Torna all'indice di ${dayName}`}>
                  ↑ Indice del giorno
                </button>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {[...matches]
                  .sort((a, b) => a.time.localeCompare(b.time))
                  .map(match => (
                    <div key={match.id} id={`calendar-match-${encodeURIComponent(match.id)}`} tabIndex={-1}>
                      <MatchCard
                        match={match}
                        standings={standings}
                        firstLeg={firstLegs.get(match.id)}
                        recentResultsByTeam={recentResultsByTeam}
                        sourceStatus={sourceStatus}
                      />
                    </div>
                  ))}
              </div>
            </div>
          );
        }

        const matchesByGroup = new Map<string, Match[]>();
        matches.forEach(match => {
          const group = match.group ?? match.round.match(/Girone\s+([A-Za-z]+)/i)?.[1] ?? '';
          if (!matchesByGroup.has(group)) matchesByGroup.set(group, []);
          matchesByGroup.get(group)?.push(match);
        });

        return (
          <div key={competition.key} className="mb-6">
            <h4 className={`mb-3 text-sm font-bold ${competition.color}`}>
              {competition.shortName}
            </h4>
            {[...matchesByGroup.entries()]
              .sort(([groupA], [groupB]) => groupA.localeCompare(groupB, 'it', { numeric: true }))
              .map(([group, groupedMatches]) => {
                const table = findStandingsTable(standings, competition.key, group);
                return (
                  <div key={group} id={`day-group-${date}-${competition.key}-${encodeURIComponent(group)}`} className="mb-4">
                    <div className="mb-2 flex flex-wrap items-center gap-2">
                      <span className={`text-xs font-bold px-2 py-1 rounded-full ${competition.bgColor} ${competition.color} border ${competition.borderColor}`}>
                        {getGroupLabel(table, group)}
                      </span>
                      <span className="text-xs text-gray-500">
                        {groupedMatches.filter(match => !match.restingTeam).length} partite
                        {groupedMatches.some(match => match.restingTeam) &&
                          ` • ${groupedMatches.filter(match => match.restingTeam).length} riposi`}
                      </span>
                      {table && (
                        <a href={table.url} target="_blank" rel="noopener noreferrer" className="text-xs text-blue-600 hover:underline inline-flex items-center gap-1">
                          Classifica <ExternalLink size={10} />
                        </a>
                      )}
                      <button type="button" onClick={returnToDayIndex} className="text-xs text-blue-600 hover:underline" aria-label={`Torna all'indice di ${dayName}`}>
                        ↑ Indice del giorno
                      </button>
                    </div>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                      {[...groupedMatches]
                        .sort((a, b) => a.time.localeCompare(b.time))
                        .map(match => (
                          <div key={match.id} id={`calendar-match-${encodeURIComponent(match.id)}`} tabIndex={-1}>
                            <MatchCard
                              match={match}
                              standings={standings}
                              firstLeg={firstLegs.get(match.id)}
                              recentResultsByTeam={recentResultsByTeam}
                              sourceStatus={sourceStatus}
                            />
                          </div>
                        ))}
                    </div>
                  </div>
                );
              })}
          </div>
        );
      })}
    </div>
  );
});

const PlayedMatchesAccordion = memo(function PlayedMatchesAccordion({
  matches,
  standings,
  firstLegs,
  recentResultsByTeam,
  sourceStatus,
  heading = 'Gare giocate',
  showMatchDates = true,
}: {
  matches: Match[];
  standings: StandingsTable[];
  firstLegs: Map<string, Match>;
  recentResultsByTeam: Map<string, RecentResult[]>;
  sourceStatus: SourceStatus;
  heading?: string;
  showMatchDates?: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const contentId = useId();

  return (
    <section className="mb-6 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <button
        type="button"
        onClick={() => setExpanded(!expanded)}
        aria-expanded={expanded}
        aria-controls={contentId}
        className="flex min-h-12 w-full items-center justify-between gap-3 px-4 py-3 text-left font-semibold text-gray-900 hover:bg-gray-50"
      >
        <span>{heading} <span className="ml-1 text-sm font-medium text-gray-500">({matches.length})</span></span>
        {expanded ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
      </button>
      {expanded && (
        <div id={contentId} className="border-t border-gray-100 p-4">
          {matches.length === 0 ? (
            <p className="text-sm text-gray-500">Non risultano ancora gare giocate per questa selezione.</p>
          ) : (
            <>
              <nav id={`${contentId}-index`} aria-label="Indice categorie gare disputate" className="mb-4 flex flex-wrap gap-2">
                {[...matches.reduce((groups, match) => {
                  const competition = getCompetition(match.competition);
                  const key = match.tournament
                    ? `cup:${match.competition}:${match.tournament}`
                    : `${match.competition}:${match.group ?? match.round.match(/Girone\s+([A-Za-z]+)/i)?.[1] ?? ''}`;
                  const group = groups.get(key) ?? {
                    competition,
                    tournament: match.tournament,
                    group: match.tournament ? undefined : (match.group ?? match.round.match(/Girone\s+([A-Za-z]+)/i)?.[1]),
                    matches: [] as Match[],
                  };
                  group.matches.push(match);
                  groups.set(key, group);
                  return groups;
                }, new Map<string, {
                  competition: Competition;
                  tournament?: string;
                  group?: string;
                  matches: Match[];
                }>()).values()]
                  .sort((a, b) =>
                    competitions.findIndex(comp => comp.key === a.competition.key) -
                      competitions.findIndex(comp => comp.key === b.competition.key) ||
                    (a.tournament ?? getGroupLabel(findStandingsTable(standings, a.competition.key, a.group), a.group))
                      .localeCompare(
                        b.tournament ?? getGroupLabel(findStandingsTable(standings, b.competition.key, b.group), b.group),
                        'it',
                        { numeric: true },
                      )
                  )
                  .map(category => {
                    const categoryId = `played-category-${contentId}-${category.tournament
                      ? `cup-${encodeURIComponent(category.tournament)}`
                      : `${encodeURIComponent(category.competition.key)}-${encodeURIComponent(category.group ?? '')}`}`;
                    const label = category.tournament ??
                      getGroupLabel(findStandingsTable(standings, category.competition.key, category.group), category.group);
                    return (
                      <button
                        key={categoryId}
                        type="button"
                        onClick={() => {
                          const element = document.getElementById(categoryId);
                          if (element) scrollToElement(element);
                        }}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-blue-500 ${category.competition.bgColor} ${category.competition.color} ${category.competition.borderColor}`}
                        aria-label={`Vai a ${category.competition.shortName}, ${label}, ${category.matches.length} gare`}
                      >
                        <span>{category.competition.gender === 'M' ? '♂' : '♀'}</span>
                        {category.competition.shortName}
                        <span className="font-normal">· {label}</span>
                        <span>({category.matches.length})</span>
                      </button>
                    );
                  })}
              </nav>
              <div className="space-y-5">
                {[...matches.reduce((groups, match) => {
                const competition = getCompetition(match.competition);
                const key = match.tournament
                  ? `cup:${match.competition}:${match.tournament}`
                  : `${match.competition}:${match.group ?? match.round.match(/Girone\s+([A-Za-z]+)/i)?.[1] ?? ''}`;
                const group = groups.get(key) ?? {
                  competition,
                  tournament: match.tournament,
                  group: match.tournament ? undefined : (match.group ?? match.round.match(/Girone\s+([A-Za-z]+)/i)?.[1]),
                  matches: [] as Match[],
                };
                group.matches.push(match);
                groups.set(key, group);
                return groups;
              }, new Map<string, {
                competition: Competition;
                tournament?: string;
                group?: string;
                matches: Match[];
              }>()).values()]
                .sort((a, b) =>
                  competitions.findIndex(comp => comp.key === a.competition.key) -
                    competitions.findIndex(comp => comp.key === b.competition.key) ||
                  (a.tournament ?? getGroupLabel(findStandingsTable(standings, a.competition.key, a.group), a.group))
                    .localeCompare(
                      b.tournament ?? getGroupLabel(findStandingsTable(standings, b.competition.key, b.group), b.group),
                      'it',
                      { numeric: true },
                    )
                )
                .map(category => (
                  <section
                    key={category.tournament
                    ? `cup:${category.competition.key}:${category.tournament}`
                    : `${category.competition.key}:${category.group ?? ''}`}
                    id={`played-category-${contentId}-${category.tournament
                      ? `cup-${encodeURIComponent(category.tournament)}`
                      : `${encodeURIComponent(category.competition.key)}-${encodeURIComponent(category.group ?? '')}`}`}
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className={`text-sm font-bold ${category.competition.color}`}>
                          {category.competition.shortName}
                        </h3>
                        <span className={`rounded-full border px-2 py-1 text-xs font-bold ${category.competition.bgColor} ${category.competition.borderColor} ${category.competition.color}`}>
                          {category.tournament ??
                            getGroupLabel(
                              findStandingsTable(standings, category.competition.key, category.group),
                              category.group,
                            )}
                        </span>
                        <span className="text-xs text-gray-500">
                          {category.matches.length} {category.matches.length === 1 ? 'gara' : 'gare'}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const element = document.getElementById(`${contentId}-index`);
                          if (element) scrollToElement(element);
                        }}
                        className="text-xs font-semibold text-blue-600 hover:underline focus:outline-none focus:ring-2 focus:ring-blue-500"
                        aria-label={`Torna all'indice delle categorie di ${heading}`}
                      >
                        ↑ Indice
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {[...category.matches]
                        .sort((a, b) => b.date.localeCompare(a.date) || a.time.localeCompare(b.time))
                        .map(match => (
                          <article key={match.id} className="min-w-0">
                            {showMatchDates && (
                              <h4 className="mb-2 text-sm font-semibold text-gray-700">
                                <time dateTime={match.date}>{formatDate(match.date)}</time>
                              </h4>
                            )}
                            <MatchCard
                              match={match}
                              standings={standings}
                              firstLeg={firstLegs.get(match.id)}
                              recentResultsByTeam={recentResultsByTeam}
                              sourceStatus={sourceStatus}
                            />
                          </article>
                        ))}
                    </div>
                  </section>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
});

const CalendarStrip = memo(function CalendarStrip({
  weeks, counts, currentWeek, selectedDate, today, visible, scrollRequest, onSelectDate,
}: {
  weeks: string[];
  counts: Map<string, { games: number; rests: number }>;
  currentWeek: string;
  selectedDate: string | null;
  today: string;
  visible: boolean;
  scrollRequest: number;
  onSelectDate: (date: string) => void;
}) {
  const stripRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const strip = stripRef.current;
    if (!strip || !visible) return;
    const alignSelected = () => {
      const target = strip.querySelector<HTMLElement>(`[data-calendar-week="${currentWeek}"]`);
      if (!target) return;
      const stripBounds = strip.getBoundingClientRect();
      const bounds = target.getBoundingClientRect();
      strip.scrollLeft += (bounds.left + bounds.width / 2) - (stripBounds.left + stripBounds.width / 2);
    };
    alignSelected();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', alignSelected);
      return () => window.removeEventListener('resize', alignSelected);
    }
    const observer = new ResizeObserver(alignSelected);
    observer.observe(strip);
    return () => observer.disconnect();
  }, [weeks, currentWeek, visible, scrollRequest]);

  return (
    <div
      ref={stripRef}
      role="region"
      aria-label="Settimane del calendario, scorri orizzontalmente"
      tabIndex={0}
      className="flex gap-3 overflow-x-auto pb-3"
    >
      <div aria-hidden="true" className="w-5 shrink-0 sm:w-[calc(12.5%-0.75rem)]" />
      {weeks.map(week => {
        const dates = generateDateRange(week, 7);
        const label = `${formatShortDateWithYear(dates[0])} - ${formatShortDateWithYear(dates[dates.length - 1])}`;
        return (
          <div key={week} data-calendar-week={week} role="group" aria-label={`Settimana ${label}`} className="w-[calc(100%-4rem)] shrink-0 px-1 sm:w-3/4">
            <p className="mb-1 flex h-8 items-center justify-center text-center text-xs font-medium leading-4 text-gray-600">Settimana {label}</p>
            <div className="grid grid-cols-7 gap-1">
              {dates.map(date => {
                const count = counts.get(date);
                const games = count?.games ?? 0;
                const rests = count?.rests ?? 0;
                const isToday = date === today;
                const hasSchedule = games + rests > 0;
                return (
                  <button
                    key={date}
                    type="button"
                    data-calendar-date={date}
                    aria-label={`${formatDate(date)}: ${games} partite, ${rests} riposi`}
                    aria-pressed={selectedDate === date}
                    onClick={() => onSelectDate(date)}
                    className={`flex h-24 min-w-0 flex-col items-center rounded-xl px-0 py-2 text-center sm:px-1 ${
                      selectedDate === date
                        ? 'bg-blue-700 text-white ring-2 ring-blue-300'
                        : isToday
                          ? 'bg-blue-600 text-white'
                          : hasSchedule
                            ? 'bg-gray-100 text-gray-800'
                            : 'bg-gray-50 text-gray-400'
                    }`}
                  >
                    <div className="text-xs font-medium">{formatShortDate(date).split(' ')[0]}</div>
                    <div className="text-lg font-bold">{new Date(date + 'T00:00:00').getDate()}</div>
                    {hasSchedule && (
                      <div className={`mt-0.5 whitespace-nowrap text-[9px] sm:text-xs ${selectedDate === date || isToday ? 'text-blue-200' : 'text-gray-500'}`}>
                        <span className="block">🏐{games}</span>
                        {rests > 0 && <span className="block">⏸{rests}</span>}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}
      <div aria-hidden="true" className="w-5 shrink-0 sm:w-[calc(12.5%-0.75rem)]" />
    </div>
  );
});

const FavoriteGamesList = memo(function FavoriteGamesList({
  matches, standings, firstLegs, recentResultsByTeam, sourceStatus,
}: {
  matches: Match[];
  standings: StandingsTable[];
  firstLegs: Map<string, Match>;
  recentResultsByTeam: Map<string, RecentResult[]>;
  sourceStatus: SourceStatus;
}) {
  return (
    <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
      {matches.map(match => (
        <article key={match.id}>
          <h4 className="mb-2 text-sm font-semibold text-gray-700">
            <time dateTime={match.date}>{formatDate(match.date)}</time>
          </h4>
          <MatchCard
            match={match}
            standings={standings}
            firstLeg={firstLegs.get(match.id)}
            recentResultsByTeam={recentResultsByTeam}
            sourceStatus={sourceStatus}
          />
        </article>
      ))}
    </div>
  );
});

export default function App() {
  const [matches, setMatches] = useState<Match[]>([]);
  const [standings, setStandings] = useState<StandingsTable[]>([]);
  const [selectedCompetitions, setSelectedCompetitions] = useState<CompetitionKey[]>(
    competitions.map(c => c.key)
  );
  const [currentWeekStart, setCurrentWeekStart] = useState(getCurrentWeekStart());
  const [calendarScrollRequest, setCalendarScrollRequest] = useState(0);
  const [calendarDateError, setCalendarDateError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [dateToOpen, setDateToOpen] = useState<string | null>(null);
  const [matchToOpen, setMatchToOpen] = useState<{ id: string; date: string } | null>(null);
  const [selectedGroup, setSelectedGroup] = useState('');
  const [showFilters, setShowFilters] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const deferredSearchTerm = useDeferredValue(searchTerm);
  const [chosenTeam, setChosenTeam] = useState<TeamSelection | null>(null);
  const [recentTeamSearches, setRecentTeamSearches] = useState<TeamSelection[]>([]);
  const [showFavoriteGames, setShowFavoriteGames] = useState(false);
  const [favoriteState, setFavoriteState] = useState<{ teams: FavoriteTeam[]; error: string | null; canSave: boolean }>(() => {
    try {
      return { teams: readFavoriteTeams(window.localStorage), error: null, canSave: true };
    } catch (error) {
      console.error('Lettura delle squadre preferite non riuscita:', error);
      return { teams: [], error: 'Impossibile leggere le squadre preferite: le nuove selezioni non saranno salvate. Controlla i dati del browser e ricarica la pagina.', canSave: false };
    }
  });
  const updateFavoriteTeams = useCallback((teams: FavoriteTeam[]) => {
    if (!favoriteState.canSave) {
      setFavoriteState({ ...favoriteState, teams });
      return;
    }
    try {
      writeFavoriteTeams(window.localStorage, teams);
      setFavoriteState({ teams, error: null, canSave: true });
    } catch (error) {
      console.error('Salvataggio delle squadre preferite non riuscito:', error);
      setFavoriteState({ teams, error: 'Impossibile salvare le squadre preferite nel browser: le modifiche potrebbero andare perse alla chiusura.', canSave: true });
    }
  }, [favoriteState]);
  const toggleFavoriteTeam = useCallback((team: Pick<FavoriteTeam, 'competition' | 'group' | 'id' | 'name'>) => {
    const key = teamKey(team);
    updateFavoriteTeams(favoriteState.teams.some(saved => teamKey(saved) === key)
      ? favoriteState.teams.filter(saved => teamKey(saved) !== key)
      : [...favoriteState.teams, { competition: team.competition, group: team.group, id: team.id, name: team.name, selected: true }]);
  }, [favoriteState.teams, updateFavoriteTeams]);
  const favoriteKeys = useMemo(() => new Set(favoriteState.teams.map(teamKey)), [favoriteState.teams]);
  const [followedState, setFollowedState] = useState<{ matches: FollowedMatch[]; error: string | null; canSave: boolean }>(() => {
    try {
      return { matches: readFollowedMatches(window.localStorage), error: null, canSave: true };
    } catch (error) {
      console.error('Lettura delle gare seguite non riuscita:', error);
      return { matches: [], error: 'Impossibile leggere le gare salvate: le nuove selezioni non saranno salvate. Controlla i dati del browser e ricarica la pagina.', canSave: false };
    }
  });
  const toggleFollowedMatch = useCallback((match: FollowedMatch) => {
    const key = followedMatchKey(match);
    const next = followedState.matches.some(saved => followedMatchKey(saved) === key)
      ? followedState.matches.filter(saved => followedMatchKey(saved) !== key)
      : [...followedState.matches, {
        id: match.id, competition: match.competition, date: match.date, home: match.home, away: match.away,
      }];
    if (!followedState.canSave) {
      setFollowedState({ ...followedState, matches: next });
      return;
    }
    try {
      writeFollowedMatches(window.localStorage, next);
      setFollowedState({ matches: next, error: null, canSave: true });
    } catch (error) {
      console.error('Salvataggio delle gare seguite non riuscito:', error);
      setFollowedState({ matches: next, error: 'Impossibile salvare le gare nel browser: le modifiche potrebbero andare perse alla chiusura.', canSave: true });
    }
  }, [followedState]);
  const followedContext = useMemo(() => ({
    keys: new Set(followedState.matches.map(followedMatchKey)),
    toggle: toggleFollowedMatch,
  }), [followedState.matches, toggleFollowedMatch]);
  const followedMatches = useMemo(() => {
    const currentMatches = new Map(matches.filter(match => !match.restingTeam)
      .map(match => [followedMatchKey(match), match]));
    return followedState.matches
      .map(saved => ({ saved, match: currentMatches.get(followedMatchKey(saved)) }))
      .sort((a, b) => (a.match?.date ?? a.saved.date).localeCompare(b.match?.date ?? b.saved.date) ||
        (a.match?.time ?? '').localeCompare(b.match?.time ?? ''));
  }, [followedState.matches, matches]);
  const [showInfo, setShowInfo] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<string | null>(null);
  const [sourceStatus, setSourceStatus] = useState<NonNullable<CalendarFeed['sourceStatus']>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const refreshInProgress = useRef(false);
  const [liveScores, setLiveScores] = useState<Map<string, LiveScore>>(() => new Map());
  const [youtubeLive, setYoutubeLive] = useState<YoutubeLiveStatus>();
  const [clockNow, setClockNow] = useState(() => Date.now());
  const forecastNow = getRomeDateTime(new Date(clockNow));
  const teamSnapshots = useMemo(() => {
    const historical = matches.filter(match => match.result ||
      match.date < forecastNow.slice(0, 10) ||
      (/^([01]\d|2[0-3]):[0-5]\d$/.test(match.time) && `${match.date}T${match.time}` <= forecastNow));
    const enriched = saveTeamSnapshots(matches, matches, new Date(clockNow), standings);
    const ids = new Set(historical.map(match => match.id));
    return new Map(enriched.flatMap(match => {
      if (!ids.has(match.id)) return [];
      const snapshot = getTeamSnapshot(match);
      return snapshot ? [[match.id, snapshot] as const] : [];
    }));
  }, [matches, standings, forecastNow, clockNow]);
  const forecastContext = useMemo(() => ({ now: forecastNow, liveScores, clockNow, youtubeLive, teamSnapshots }), [forecastNow, liveScores, clockNow, youtubeLive, teamSnapshots]);
  const liveTickerMatches = useMemo(() => {
    return getLiveMatches(matches, liveScores, Date.now()).map(({ match, score }) => {
      const competition = getCompetition(match.competition);
      return {
        id: match.id, home: match.home, away: match.away, competition: competition.shortName,
        group: match.tournament ? undefined : match.group,
        bgColor: competition.bgColor, borderColor: competition.borderColor, color: competition.color, score,
      };
    });
  }, [matches, liveScores, clockNow]);
  const summaryMatches = useMemo(() => {
    const today = getTodayString();
    const day = new Date(`${today}T12:00:00`);
    day.setDate(day.getDate() - 14);
    const minDate = formatDateKey(day);
    day.setDate(day.getDate() + 28);
    const maxDate = formatDateKey(day);
    return matches.flatMap(match => {
      if (match.restingTeam) return [];
      const liveScore = getCurrentLiveScore({
        ...match,
        liveScore: liveScores.get(match.id) ?? match.liveScore,
      }, clockNow);
      if (!liveScore && (match.date < minDate || match.date > maxDate)) return [];
      const table = findStandingsTable(standings, match.competition, match.group);
      const descriptor = match.tournament ??
        getGroupLabel(table, match.group);
      const snapshot = getForecastSnapshot(match);
      const forecast = snapshot
        ? getRepresentativeScore(snapshot.prediction.probabilities)
        : undefined;
      return [{
        id: match.id,
        date: match.date,
        time: match.time,
        home: match.home,
        away: match.away,
        homeTeamId: match.homeTeamId,
        awayTeamId: match.awayTeamId,
        competition: getCompetition(match.competition).shortName,
        competitionKey: match.competition,
        descriptor,
        color: getCompetition(match.competition).color,
        bgColor: getCompetition(match.competition).bgColor,
        borderColor: getCompetition(match.competition).borderColor,
        result: match.result,
        liveScore,
        forecast,
      }];
    });
  }, [matches, standings, liveScores, clockNow]);

  useEffect(() => {
    const interval = window.setInterval(() => setClockNow(Date.now()), 30000);
    return () => window.clearInterval(interval);
  }, []);

  const refreshData = useCallback(async () => {
    if (refreshInProgress.current) return;
    refreshInProgress.current = true;
    setLoadError(null);
    let cachedRevision: string | undefined;
    let cacheLoaded = false;
    try {
      const cached = await readCachedFeed();
      if (cached && isCalendarFeed(cached.data)) {
        const data = cached.data;
        cachedRevision = cached.revision;
        cacheLoaded = true;
        setMatches(data.matches);
        setStandings(data.standings);
        setSourceStatus(data.sourceStatus ?? {});
        setLastUpdate(new Date(data.generatedAt).toLocaleString('it-IT', {
          timeZone: 'Europe/Rome',
          day: '2-digit',
          month: '2-digit',
          year: 'numeric',
          hour: '2-digit',
          minute: '2-digit',
        }));
      }
    } catch (error) {
      console.warn('Cache calendario non disponibile:', error);
    }
    setIsLoading(!cacheLoaded);
    try {
      const loaded = await loadVerifiedFeed(import.meta.env.BASE_URL, isCalendarFeed);
      if (loaded.revision === cachedRevision) return;
      await writeCachedFeed(loaded.revision, loaded.data);
      const data = loaded.data;
      setMatches(data.matches);
      setStandings(data.standings);
      setSourceStatus(data.sourceStatus ?? {});
      setLastUpdate(new Date(data.generatedAt).toLocaleString('it-IT', {
        timeZone: 'Europe/Rome',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }));
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Errore sconosciuto');
    } finally {
      refreshInProgress.current = false;
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshData();
    return scheduleCalendarRefresh(() => void refreshData());
  }, [refreshData]);

  useEffect(() => {
    if (!matches.length) return;
    if (!isMatchdayControlActive(matches, Date.now())) {
      setLiveScores(new Map());
      return;
    }
    let active = true;
    let controller: AbortController | undefined;
    const refreshLive = async () => {
      controller?.abort();
      const current = new AbortController();
      controller = current;
      const timeout = window.setTimeout(() => current.abort(), 15000);
      const sources = ['men', 'women', 'fipav'] as const;
      const labels = { men: 'Lega maschile', women: 'Lega femminile', fipav: 'FIPAV' };
      try {
        const responses = await Promise.allSettled(sources.map(async source => {
          const response = await fetch(`https://volley-in-tv-live-source.reportvolley.workers.dev/${source}`, {
            signal: current.signal, cache: 'no-store',
          });
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          const payload: unknown = await response.json();
          if (!payload || typeof payload !== 'object' ||
              !('checkedAt' in payload) || typeof payload.checkedAt !== 'string' ||
              !('day' in payload) || typeof payload.day !== 'string' ||
              !('data' in payload)) throw new Error('Risposta live non valida');
          const checkedAt = payload.checkedAt;
          const age = Date.now() - Date.parse(checkedAt);
          if (!Number.isFinite(age) || age < 0 || age > 15 * 60 * 1000 ||
              payload.day !== getRomeDateTime(new Date()).slice(0, 10)) {
            throw new Error('Data di verifica non valida');
          }
          if (source === 'fipav') return readFipavEvents(payload.data, checkedAt);
          return source === 'men'
            ? readMenEvents(payload.data, payload.day, checkedAt)
            : readWomenEvents(payload.data, payload.day, checkedAt);
        }));
        if (!active || controller !== current) return;
        responses.forEach((response, index) => {
          if (response.status === 'rejected') {
            console.error(`Livescore ${labels[sources[index]]}:`, response.reason);
          }
        });
        setLiveScores(associateLiveScores(matches, responses.flatMap(response =>
          response.status === 'fulfilled' ? response.value : [])));
      } finally {
        window.clearTimeout(timeout);
      }
    };
    void refreshLive();
    const interval = window.setInterval(() => void refreshLive(), 60000);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(interval);
    };
  }, [matches, forecastNow]);

  useEffect(() => {
    const day = forecastNow.slice(0, 10);
    if (!isMatchdayControlActive(matches, Date.now())) {
      setYoutubeLive(undefined);
      return;
    }
    if (!matches.some(match => match.date === day &&
      [match.youtube, ...(match.youtubeAlternates ?? [])].some(video => currentYoutubeVideo(video, Date.now())))) {
      setYoutubeLive(undefined);
      return;
    }
    let active = true;
    let controller: AbortController | undefined;
    const refreshYoutube = async () => {
      controller?.abort();
      const current = new AbortController();
      controller = current;
      const timeout = window.setTimeout(() => current.abort(), 15000);
      try {
        const response = await fetch('https://volley-in-tv-live-source.reportvolley.workers.dev/youtube', {
          signal: current.signal, cache: 'no-store',
        });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const payload: unknown = await response.json();
        if (!payload || typeof payload !== 'object' ||
            !('day' in payload) || payload.day !== day ||
            !('checkedAt' in payload) || typeof payload.checkedAt !== 'string' ||
            !('data' in payload) || !Array.isArray(payload.data) ||
            !payload.data.every(id => typeof id === 'string' && /^[\w-]{11}$/.test(id))) {
          throw new Error('Risposta YouTube non valida');
        }
        const age = Date.now() - Date.parse(payload.checkedAt);
        if (!Number.isFinite(age) || age < 0 || age > 5 * 60 * 1000) throw new Error('Stato YouTube non aggiornato');
        if (!active || controller !== current) return;
        const upcoming = 'upcoming' in payload ? readYoutubeUpcoming(payload.upcoming) : undefined;
        setYoutubeLive({ checkedAt: payload.checkedAt, ids: new Set(payload.data), upcoming });
      } catch (error) {
        if (!active || controller !== current) return;
        console.error('Stato live YouTube:', error);
        setYoutubeLive(undefined);
      } finally {
        window.clearTimeout(timeout);
      }
    };
    void refreshYoutube();
    const interval = window.setInterval(() => void refreshYoutube(), 60000);
    return () => {
      active = false;
      controller?.abort();
      window.clearInterval(interval);
    };
  }, [matches, forecastNow.slice(0, 10)]);

  const weekDates = useMemo(() => generateDateRange(currentWeekStart, 7), [currentWeekStart]);
  const calendarWeeks = useMemo(
    () => getCalendarWeekStarts(currentWeekStart, matches.map(match => match.date)),
    [currentWeekStart, matches]
  );
  const selectCalendarDate = useCallback((date: string) => {
    setCalendarDateError(null);
    setSelectedGroup('');
    setSelectedDate(date);
    setCurrentWeekStart(getWeekStartForDate(date));
  }, []);
  const selectedGroupTable = useMemo(
    () => standings.find(table => `${table.competition}:${table.group}` === selectedGroup),
    [standings, selectedGroup]
  );
  const cupFilters = useMemo(() => {
    const filters = new Map<string, {
      value: string;
      competition: CompetitionKey;
      tournament: string;
    }>();
    for (const match of matches) {
      if (!match.tournament) continue;
      const value = `cup:${match.competition}:${match.tournament}`;
      if (!filters.has(value)) {
        filters.set(value, {
          value,
          competition: match.competition,
          tournament: match.tournament,
        });
      }
    }
    return [...filters.values()].sort((a, b) =>
      competitions.findIndex(competition => competition.key === a.competition) -
      competitions.findIndex(competition => competition.key === b.competition) ||
      a.tournament.localeCompare(b.tournament, 'it')
    );
  }, [matches]);
  const selectedCupFilter = useMemo(
    () => cupFilters.find(cup => cup.value === selectedGroup),
    [cupFilters, selectedGroup]
  );

  const teamCatalog = useMemo(
    () => buildTeamCatalog(standings, matches, normalizeTeamName),
    [standings, matches]
  );
  const teamSearchResults = useMemo(
    () => searchTeamCatalog(teamCatalog, deferredSearchTerm, normalizeTeamName),
    [teamCatalog, deferredSearchTerm]
  );
  const selectedTeam = useMemo<TeamSelection | undefined>(() => {
    if (chosenTeam && deferredSearchTerm === chosenTeam.name) return chosenTeam;
    const candidate = findSelectedTeam(standings, matches, deferredSearchTerm, normalizeTeamName);
    return candidate && {
      competition: candidate.competition,
      group: candidate.group,
      id: candidate.team.id,
      name: candidate.team.name,
    };
  }, [standings, matches, deferredSearchTerm, chosenTeam]);
  const selectSearchTeam = useCallback((team: TeamSelection) => {
    setChosenTeam(team);
    setSelectedGroup('');
    setSelectedDate(null);
    setSelectedCompetitions(previous => previous.includes(team.competition)
      ? previous
      : [...previous, team.competition]);
    setSearchTerm(team.name);
  }, []);

  useEffect(() => {
    if (!selectedTeam) return;
    setRecentTeamSearches(previous => {
      if (previous[0] && teamKey(previous[0]) === teamKey(selectedTeam)) return previous;
      return [
        selectedTeam,
        ...previous.filter(team => teamKey(team) !== teamKey(selectedTeam)),
      ].slice(0, 5);
    });
  }, [selectedTeam]);

  const recentResultsByTeam = useMemo(() => {
    const resultsByTeam = new Map<string, RecentResult[]>();
    const addResult = (teamId: string, result: RecentResult) => {
      const teamResults = resultsByTeam.get(teamId) ?? [];
      teamResults.push(result);
      resultsByTeam.set(teamId, teamResults);
    };

    for (const match of matches) {
      if (!match.result || match.restingTeam || !match.homeTeamId || !match.awayTeamId) continue;
      addResult(match.homeTeamId, {
        date: match.date,
        time: match.time,
        opponent: match.away,
        teamSets: match.result.homeSets,
        opponentSets: match.result.awaySets,
        isHome: true,
      });
      addResult(match.awayTeamId, {
        date: match.date,
        time: match.time,
        opponent: match.home,
        teamSets: match.result.awaySets,
        opponentSets: match.result.homeSets,
        isHome: false,
      });
    }

    for (const teamResults of resultsByTeam.values()) {
      teamResults.sort((a, b) =>
        a.date.localeCompare(b.date) || a.time.localeCompare(b.time)
      );
    }
    return resultsByTeam;
  }, [matches]);

  const firstLegsByMatchId = useMemo(() => {
    const matchesByTeams = new Map<string, Match[]>();
    const pairKey = (match: Match, homeTeamId: string, awayTeamId: string) =>
      [
        match.competition,
        match.group,
        match.tournament ?? '',
        homeTeamId,
        awayTeamId,
      ].join(':');

    for (const match of matches) {
      if (!match.result || !match.homeTeamId || !match.awayTeamId) continue;
      const key = pairKey(match, match.homeTeamId, match.awayTeamId);
      const playedMatches = matchesByTeams.get(key) ?? [];
      playedMatches.push(match);
      matchesByTeams.set(key, playedMatches);
    }

    const firstLegs = new Map<string, Match>();
    for (const match of matches) {
      if (!match.homeTeamId || !match.awayTeamId) continue;
      const reverseKey = pairKey(match, match.awayTeamId, match.homeTeamId);
      const matchDateTime = `${match.date}T${match.time}`;
      const firstLeg = (matchesByTeams.get(reverseKey) ?? [])
        .filter(candidate => `${candidate.date}T${candidate.time}` < matchDateTime)
        .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time))[0];
      if (firstLeg) firstLegs.set(match.id, firstLeg);
    }
    return firstLegs;
  }, [matches]);

  const calendarMatches = useMemo(() => {
    const normalizedSearch = deferredSearchTerm.trim().toLowerCase();
    return matches.filter(m => {
      if (!selectedCompetitions.includes(m.competition)) return false;
      if (selectedGroup && !selectedGroupTable && !selectedCupFilter) return false;
      if (selectedGroupTable || selectedCupFilter) {
        const isInSelection = selectedGroupTable
          ? m.competition === selectedGroupTable.competition &&
            m.group === selectedGroupTable.group
          : m.competition === selectedCupFilter?.competition &&
            m.tournament === selectedCupFilter?.tournament;
        if (
          !isInSelection ||
          m.restingTeam ||
          m.date < getTodayString() ||
          (m.result && m.date !== getTodayString())
        ) return false;
      }
      if (selectedTeam) {
        const includesTeam = m.competition === selectedTeam.competition &&
          (m.homeTeamId === selectedTeam.id || m.awayTeamId === selectedTeam.id);
        return includesTeam && !m.restingTeam && m.date >= getTodayString() &&
          (!m.result || m.date === getTodayString());
      }
      if (normalizedSearch) {
        return (
          m.home.toLowerCase().includes(normalizedSearch) ||
          m.away.toLowerCase().includes(normalizedSearch) ||
          m.venue.toLowerCase().includes(normalizedSearch) ||
          getCompetition(m.competition).name.toLowerCase().includes(normalizedSearch) ||
          m.tournament?.toLowerCase().includes(normalizedSearch)
        );
      }
      return true;
    });
  }, [matches, selectedCompetitions, deferredSearchTerm, selectedGroup, selectedGroupTable, selectedCupFilter, selectedTeam]);

  const calendarCounts = useMemo(() => getCalendarCounts(calendarMatches), [calendarMatches]);
  const filteredMatches = useMemo(() => {
    if (selectedTeam || deferredSearchTerm.trim() || selectedGroup) return calendarMatches;
    return calendarMatches.filter(match => selectedDate
      ? match.date === selectedDate
      : weekDates.includes(match.date));
  }, [calendarMatches, deferredSearchTerm, selectedGroup, selectedTeam, selectedDate, weekDates]);

  const playedMatches = useMemo(() => {
    if (!selectedCupFilter && !selectedGroupTable && !selectedTeam) return [];
    return matches
      .filter(match =>
        !match.restingTeam &&
        match.date < getTodayString() &&
        Boolean(match.result) &&
        (!selectedTeam || (
          selectedCompetitions.includes(match.competition) &&
          match.competition === selectedTeam.competition &&
          (match.homeTeamId === selectedTeam.id || match.awayTeamId === selectedTeam.id)
        )) &&
        (!selectedCupFilter || (
          match.competition === selectedCupFilter.competition &&
          match.tournament === selectedCupFilter.tournament
        )) &&
        (!selectedGroupTable || (
          match.competition === selectedGroupTable.competition &&
          match.group === selectedGroupTable.group
        ))
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.time.localeCompare(a.time));
  }, [matches, selectedCompetitions, selectedGroupTable, selectedCupFilter, selectedTeam]);

  const matchesByDate = useMemo(() => {
    const grouped: Record<string, Match[]> = {};
    filteredMatches.forEach(m => {
      if (!grouped[m.date]) grouped[m.date] = [];
      grouped[m.date].push(m);
    });
    return grouped;
  }, [filteredMatches]);

  const isDailyFocus =
    !deferredSearchTerm.trim() &&
    !selectedGroup &&
    !selectedDate &&
    !selectedTeam &&
    weekDates.includes(getTodayString());
  const today = getTodayString();
  const favoriteGames = useMemo(
    () => showFavoriteGames ? getFavoriteUpcomingMatches(matches, favoriteState.teams, today) : [],
    [matches, favoriteState.teams, today, showFavoriteGames]
  );
  const favoritePlayedGames = useMemo(
    () => showFavoriteGames ? getFavoritePlayedMatches(matches, favoriteState.teams, today) : [],
    [matches, favoriteState.teams, today, showFavoriteGames]
  );
  const favoriteTeamsWithoutGames = useMemo(() => {
    const teamsWithGames = new Set(favoriteGames.flatMap(match => [
      ...(match.homeTeamId ? [teamKey({ competition: match.competition, id: match.homeTeamId })] : []),
      ...(match.awayTeamId ? [teamKey({ competition: match.competition, id: match.awayTeamId })] : []),
    ]));
    return favoriteState.teams.filter(team => team.selected && !teamsWithGames.has(teamKey(team)));
  }, [favoriteGames, favoriteState.teams]);
  const recentMatchDates = useMemo(
    () => getRecentMatchDates(matches, selectedCompetitions, today),
    [matches, selectedCompetitions, today]
  );
  const upcomingMatchDates = useMemo(
    () => getUpcomingMatchDates(matches, selectedCompetitions, today),
    [matches, selectedCompetitions, today]
  );
  const previousPlayedDay = useMemo(() => {
    if (!isDailyFocus) return null;

    const previousDate = recentMatchDates[0];
    if (!previousDate) return null;

    return {
      date: previousDate,
      matches: matches
        .filter(match => !match.restingTeam && selectedCompetitions.includes(match.competition) && match.date === previousDate)
        .sort((a, b) => a.time.localeCompare(b.time)),
    };
  }, [matches, selectedCompetitions, isDailyFocus, recentMatchDates]);

  const displayDates = useMemo(() => {
    if (deferredSearchTerm.trim() || selectedGroup) {
      return Object.keys(matchesByDate).sort();
    }
    if (selectedDate) return [selectedDate];
    if (isDailyFocus) {
      const today = getTodayString();
      return [today, ...weekDates.filter(date => date > today)];
    }
    return weekDates;
  }, [deferredSearchTerm, matchesByDate, selectedDate, weekDates, selectedGroup, isDailyFocus]);

  useEffect(() => {
    if (searchTerm !== deferredSearchTerm || !dateToOpen || dateToOpen !== selectedDate) return;
    const section = document.getElementById(`day-${dateToOpen}`);
    if (section) scrollToElement(section);
    else console.error(`Gare non trovate per la data ${dateToOpen}`);
    setDateToOpen(null);
  }, [dateToOpen, selectedDate, searchTerm, deferredSearchTerm]);

  useEffect(() => {
    if (!matchToOpen || searchTerm !== deferredSearchTerm || matchToOpen.date !== selectedDate) return;
    const card = document.getElementById(`calendar-match-${encodeURIComponent(matchToOpen.id)}`);
    if (card) {
      scrollToElement(card);
      card.focus({ preventScroll: true });
    } else {
      console.error(`Scheda gara non trovata: ${matchToOpen.id}`);
    }
    setMatchToOpen(null);
  }, [matchToOpen, selectedDate, searchTerm, deferredSearchTerm]);

  const openLiveMatch = (id: string) => {
    const match = matches.find(item => item.id === id);
    if (!match) {
      console.error(`Gara live non trovata: ${id}`);
      return;
    }
    setChosenTeam(null);
    setSearchTerm('');
    setDateToOpen(null);
    setSelectedCompetitions(previous => previous.includes(match.competition)
      ? previous : [...previous, match.competition]);
    selectCalendarDate(match.date);
    setMatchToOpen({ id: match.id, date: match.date });
  };

  const toggleCompetition = (key: CompetitionKey) => {
    setSelectedGroup('');
    setSelectedCompetitions(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  const goToPrevWeek = () => {
    setSelectedGroup('');
    setSelectedDate(null);
    const d = new Date(currentWeekStart + 'T00:00:00');
    d.setDate(d.getDate() - 7);
    setCurrentWeekStart(formatDateKey(d));
  };

  const goToNextWeek = () => {
    setSelectedGroup('');
    setSelectedDate(null);
    const d = new Date(currentWeekStart + 'T00:00:00');
    d.setDate(d.getDate() + 7);
    setCurrentWeekStart(formatDateKey(d));
  };

  const goToToday = () => {
    setSelectedGroup('');
    setSelectedDate(null);
    setCalendarDateError(null);
    setCurrentWeekStart(getCurrentWeekStart());
    setCalendarScrollRequest(previous => previous + 1);
  };

  const totalMatchesInWeek = weekDates.reduce((total, date) => total + (calendarCounts.get(date)?.games ?? 0), 0);
  const restingTeamsInWeek = weekDates.reduce((total, date) => total + (calendarCounts.get(date)?.rests ?? 0), 0);
  const seasonMatchCount = matches.filter(match => !match.restingTeam).length;
  const seasonRestCount = matches.length - seasonMatchCount;
  const todayMatches = filteredMatches.filter(
    match => !match.restingTeam && match.date === getTodayString()
  ).length;
  const hasTodayMatches = (matchesByDate[getTodayString()] ?? [])
    .some(match => !match.restingTeam);

  return (
    <ForecastContext.Provider value={forecastContext}>
    <FollowedMatchesContext.Provider value={followedContext}>
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-gradient-to-r from-blue-900 via-indigo-900 to-purple-900 text-white shadow-xl">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:py-8">
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <div className="text-5xl sm:text-6xl">🏐</div>
            <div className="text-center sm:text-left flex-1">
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight">
                Programmazione Pallavolo
              </h1>
              <p className="mt-1 text-blue-200 text-sm sm:text-base">
                Calendari e risultati • <span className="text-xs">Verifiche automatiche durante il giorno</span>
              </p>
              <p className="mt-1 text-blue-300 text-xs flex items-center gap-2 justify-center sm:justify-start">
                <RefreshCw size={12} className={isLoading ? 'animate-spin' : ''} />
                {lastUpdate ? `Ultimo aggiornamento del feed: ${lastUpdate}` : isLoading ? 'Caricamento calendari...' : 'Dati non disponibili'}
                <span className="ml-2">
                  • {seasonMatchCount} partite in stagione
                  {seasonRestCount > 0 && ` • ${seasonRestCount} riposi`}
                  {' '}• Oggi: {todayMatches}
                </span>
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={refreshData}
                disabled={isLoading}
                className="p-2.5 bg-white/10 rounded-xl hover:bg-white/20 transition-colors disabled:opacity-50"
                title="Aggiorna"
                aria-label="Ricarica i dati pubblicati"
              >
                <RefreshCw size={20} className={isLoading ? 'animate-spin' : ''} />
              </button>
              <a
                href="https://github.com/maticciofive/volley-in-tv/actions/workflows/deploy.yml"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 px-3 py-2.5 bg-white/10 rounded-xl hover:bg-white/20 transition-colors text-sm"
                title="Avvia un aggiornamento su GitHub (accesso richiesto)"
              >
                Aggiorna su GitHub <ExternalLink size={14} />
              </a>
              <button
                onClick={() => setShowInfo(!showInfo)}
                aria-expanded={showInfo}
                aria-controls="broadcast-info-panel"
                className="flex items-center gap-2 px-3 py-2.5 bg-white/10 rounded-xl hover:bg-white/20 transition-colors"
                title="Dove seguire i campionati"
              >
                <span className="text-sm font-medium">Dove seguire i campionati</span>
                {showInfo ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
              </button>
            </div>
          </div>
        </div>
      </header>

      {loadError && (
        <div role="alert" className="bg-red-50 border-b border-red-200 text-red-800 text-sm px-4 py-3 text-center">
          Aggiornamento calendari non riuscito: {loadError}. Riprova con il pulsante Aggiorna.
        </div>
      )}
      {/* Info Panel */}
      {showInfo && (
        <div id="broadcast-info-panel" className="bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-blue-200">
          <div className="max-w-7xl mx-auto px-4 py-6">
            <h3 className="font-bold text-lg text-blue-900 mb-2">Dove seguire i campionati</h3>
            <p className="text-sm text-gray-600 mb-4">
              Le informazioni qui sotto descrivono la copertura generale. Per sapere dove vedere una singola partita, controlla le emittenti indicate nella sua scheda.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
              {competitions.map(comp => (
                <div key={comp.key} className="bg-white rounded-xl p-4 border border-blue-100">
                  <h4 className={`font-bold flex items-center gap-2 ${comp.color}`}>
                    {comp.key === 'superlega' || comp.key === 'a1f' ? <Tv size={16} /> : <Monitor size={16} />}
                    {comp.name}
                  </h4>
                  <p className="text-gray-600 mt-1">{comp.broadcastSummary}</p>
                  <div className="flex flex-wrap gap-x-3 gap-y-1 mt-2">
                    {comp.broadcastLinks.map(link => (
                      <a key={link.url} href={link.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline inline-flex items-center gap-1">
                        {link.label} <ExternalLink size={10} />
                      </a>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <section aria-labelledby="followed-matches-heading" className="max-w-7xl mx-auto px-4 py-4">
        <div className="rounded-2xl border border-blue-200 bg-white p-4 shadow-sm">
          <h2 id="followed-matches-heading" tabIndex={-1} className="font-bold text-lg text-blue-900">
            Gare che seguo ({followedState.matches.length})
          </h2>
          {followedState.error && (
            <p role="alert" className="mt-2 text-sm text-red-700">{followedState.error}</p>
          )}
          {followedMatches.length === 0 ? (
            <p className="mt-2 text-sm text-gray-600">Seleziona «Segui» su una gara per ritrovarla qui.</p>
          ) : isLoading && matches.length === 0 ? (
            <p className="mt-2 text-sm text-gray-600">Caricamento delle gare seguite...</p>
          ) : (
            <div className="mt-3 grid grid-cols-1 gap-3 lg:grid-cols-2">
              {followedMatches.map(({ saved, match }) => (
                <article key={followedMatchKey(saved)}>
                  <h3 className="mb-2 text-sm font-semibold text-gray-700">
                    <time dateTime={match?.date ?? saved.date}>{formatDate(match?.date ?? saved.date)}</time>
                  </h3>
                  {match ? (
                    <MatchCard
                      match={match}
                      standings={standings}
                      firstLeg={firstLegsByMatchId.get(match.id)}
                      recentResultsByTeam={recentResultsByTeam}
                      sourceStatus={sourceStatus}
                      inFollowedList
                    />
                  ) : (
                    <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-semibold text-sm text-gray-900">{saved.home} - {saved.away}</p>
                          <p className="mt-1 text-xs text-gray-600">Gara non presente nei dati attuali; la selezione è conservata.</p>
                        </div>
                        <FollowButton match={saved} inFollowedList />
                      </div>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Week Navigation */}
      <nav className={`sticky top-0 z-40 bg-white border-b border-gray-200 shadow-sm ${selectedGroup ? 'hidden' : ''}`}>
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex items-center justify-between py-3">
            <button type="button" aria-label="Settimana precedente" onClick={goToPrevWeek} disabled={currentWeekStart === '0001-01-01'} className="p-2 rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-40">
              <ChevronLeft size={20} />
            </button>

            <div className="flex items-center gap-3">
              <button onClick={goToToday} className="text-xs bg-blue-100 text-blue-700 px-3 py-1.5 rounded-full font-medium hover:bg-blue-200 transition-colors">
                Oggi
              </button>
              <div className="text-center">
                <p className="font-bold text-gray-900 text-sm">
                  {new Date(weekDates[0] + 'T00:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short' })}
                  {' - '}
                  {new Date(weekDates[weekDates.length - 1] + 'T00:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })}
                </p>
                <p className="text-xs text-gray-500">
                  {totalMatchesInWeek} partite
                  {restingTeamsInWeek > 0 && ` • ${restingTeamsInWeek} riposi`}
                </p>
              </div>
            </div>

            <button type="button" aria-label="Settimana successiva" onClick={goToNextWeek} disabled={currentWeekStart === '9999-12-27'} className="p-2 rounded-lg hover:bg-gray-100 transition-colors disabled:opacity-40">
              <ChevronRight size={20} />
            </button>
          </div>

          <div className="flex items-center justify-center gap-2 pb-2 text-xs text-gray-600">
            <label htmlFor="calendar-date">Vai a una data:</label>
            <input
              id="calendar-date"
              type="date"
              min="0001-01-01"
              max="9999-12-31"
              value={selectedDate ?? (weekDates.includes(today) ? today : currentWeekStart)}
              onChange={(event) => {
                if (!event.target.value) return;
                if (isCalendarDate(event.target.value)) selectCalendarDate(event.target.value);
                else setCalendarDateError('Inserisci una data valida tra il 01/01/0001 e il 31/12/9999.');
              }}
              className="rounded-lg border border-gray-200 px-2 py-1 text-gray-700"
            />
          </div>

          {calendarDateError && <p role="alert" className="pb-2 text-center text-xs text-red-700">{calendarDateError}</p>}
          <CalendarStrip
            weeks={calendarWeeks}
            counts={calendarCounts}
            currentWeek={currentWeekStart}
            selectedDate={selectedDate}
            today={today}
            visible={!selectedGroup}
            scrollRequest={calendarScrollRequest}
            onSelectDate={selectCalendarDate}
          />
          <LiveTicker matches={liveTickerMatches} onSelect={openLiveMatch} />
          <LiveMatchCards matches={liveTickerMatches} onSelect={openLiveMatch} />
        </div>
      </nav>

      {/* Filters */}
      <div className="max-w-7xl mx-auto px-4 pt-4">
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
          <div className="w-full flex-1 max-w-md">
            <div className="relative">
              <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
              <input
                type="text"
                placeholder="Cerca squadra, impianto..."
                value={searchTerm}
                onChange={(e) => {
                  setChosenTeam(null);
                  setSearchTerm(e.target.value);
                }}
                className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            {searchTerm === deferredSearchTerm && teamSearchResults.length > 0 && (
              <div role="group" aria-label="Squadre trovate" className="mt-2 max-h-40 overflow-y-auto rounded-xl border border-gray-200 bg-white p-2">
                <p className="px-2 text-xs font-semibold text-gray-600">Squadre trovate</p>
                {teamSearchResults.map(team => (
                  <div key={teamKey(team)} className="flex items-center gap-1 border-b border-gray-100 last:border-b-0">
                    <button
                      type="button"
                      onClick={() => selectSearchTeam(team)}
                      className="min-w-0 flex-1 px-2 py-2 text-left text-xs text-gray-800 hover:text-blue-700 hover:underline"
                    >
                      {team.name} <span className="text-gray-500">· {getCompetition(team.competition).shortName}{team.group ? ` · ${team.group}` : ''}</span>
                    </button>
                    <FavoriteStar team={team} favorite={favoriteKeys.has(teamKey(team))} onToggle={toggleFavoriteTeam} />
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            onClick={() => setShowFilters(!showFilters)}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
              showFilters ? 'bg-blue-600 text-white' : 'bg-white border border-gray-200 text-gray-700 hover:bg-gray-50'
            }`}
          >
            <Filter size={16} />
            Filtri ({selectedCompetitions.length}/{competitions.length})
          </button>

          {recentTeamSearches.length > 0 && (
            <div role="group" aria-label="Ultime 5 squadre cercate" className="flex min-w-0 flex-wrap items-center gap-1.5 sm:flex-1">
              <span className="text-xs font-medium text-gray-500">Ultime 5:</span>
              {recentTeamSearches.map(team => (
                <span
                  key={teamKey(team)}
                  className="inline-flex max-w-full items-center overflow-hidden rounded-full border border-gray-200 bg-white"
                >
                  <button
                    type="button"
                    onClick={() => selectSearchTeam(team)}
                    aria-label={`Cerca di nuovo ${team.name} (${getCompetition(team.competition).shortName})`}
                    title={`Cerca di nuovo ${team.name} · ${getCompetition(team.competition).shortName}`}
                    className="max-w-[170px] truncate px-2 py-1 text-xs text-gray-700 hover:bg-gray-50"
                  >
                    {team.name}
                  </button>
                  <FavoriteStar team={team} favorite={favoriteKeys.has(teamKey(team))} onToggle={toggleFavoriteTeam} />
                  <button
                    type="button"
                    onClick={() => setRecentTeamSearches(previous =>
                      previous.filter(saved => teamKey(saved) !== teamKey(team))
                    )}
                    aria-label={`Rimuovi ${team.name} dalle ultime ricerche`}
                    title={`Rimuovi ${team.name}`}
                    className="flex h-7 w-7 flex-shrink-0 items-center justify-center border-l border-gray-200 text-gray-500 hover:bg-gray-100 hover:text-gray-800"
                  >
                    <X size={12} />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>

        <section aria-labelledby="favorite-teams-heading" className="mt-3 rounded-2xl border border-amber-200 bg-white p-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="favorite-teams-heading" tabIndex={-1} className="text-lg font-bold text-gray-900">
              Squadre preferite ({favoriteState.teams.length})
            </h2>
            <button
              type="button"
              onClick={() => setShowFavoriteGames(previous => !previous)}
              aria-expanded={showFavoriteGames}
              aria-controls="favorite-games-results"
              className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              Gare {showFavoriteGames ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
          </div>
          {favoriteState.error && <p role="alert" className="mt-2 text-sm text-red-700">{favoriteState.error}</p>}
          {favoriteState.teams.length === 0 ? (
            <p className="mt-2 text-sm text-gray-600">Cerca una squadra e seleziona la stella per aggiungerla ai preferiti.</p>
          ) : (
            <fieldset className="mt-2">
              <legend className="text-xs text-gray-600">Seleziona le squadre da includere nelle gare.</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {favoriteState.teams.map(team => (
                  <span key={teamKey(team)} className="inline-flex max-w-full items-center gap-1 rounded-xl border border-gray-200 bg-gray-50 px-2">
                    <label className="flex min-w-0 items-center gap-2 py-2 text-sm text-gray-800">
                      <input
                        type="checkbox"
                        checked={team.selected}
                        onChange={(event) => updateFavoriteTeams(favoriteState.teams.map(saved =>
                          teamKey(saved) === teamKey(team) ? { ...saved, selected: event.target.checked } : saved
                        ))}
                        aria-label={`Includi ${team.name} (${competitions.find(comp => comp.key === team.competition)?.shortName ?? team.competition}) nelle gare`}
                      />
                      <span className="break-words">{team.name} <span className="text-xs text-gray-500">· {competitions.find(comp => comp.key === team.competition)?.shortName ?? team.competition}{team.group ? ` · ${team.group}` : ''}</span></span>
                    </label>
                    <FavoriteStar
                      team={team}
                      favorite
                      onToggle={removed => {
                        toggleFavoriteTeam(removed);
                        document.getElementById('favorite-teams-heading')?.focus();
                      }}
                    />
                  </span>
                ))}
              </div>
            </fieldset>
          )}
          {showFavoriteGames && (
            <div id="favorite-games-results" className="mt-4">
              {!favoriteState.teams.some(team => team.selected) ? (
                <p className="mt-2 text-sm text-gray-600">Seleziona almeno una squadra preferita.</p>
              ) : isLoading && matches.length === 0 ? (
                <p className="mt-2 text-sm text-gray-600">Caricamento calendari...</p>
              ) : loadError && matches.length === 0 ? (
                <p className="mt-2 text-sm text-red-700">Dati dei calendari non disponibili.</p>
              ) : (
                <>
                  <PlayedMatchesAccordion
                    matches={favoritePlayedGames}
                    standings={standings}
                    firstLegs={firstLegsByMatchId}
                    recentResultsByTeam={recentResultsByTeam}
                    sourceStatus={sourceStatus}
                  />
                  <h3 className="text-sm font-bold text-gray-900">Prossime gare delle squadre selezionate ({favoriteGames.length})</h3>
                  {favoriteGames.length === 0 ? (
                    <p className="mt-2 text-sm text-gray-600">Nessuna prossima gara trovata per le squadre selezionate.</p>
                  ) : (
                    <>
                      {favoriteTeamsWithoutGames.length > 0 && (
                        <p className="mt-2 text-sm text-gray-600">
                          Nessuna prossima gara nei dati per: {favoriteTeamsWithoutGames.map(team => team.name).join(', ')}.
                        </p>
                      )}
                      <FavoriteGamesList
                        matches={favoriteGames}
                        standings={standings}
                        firstLegs={firstLegsByMatchId}
                        recentResultsByTeam={recentResultsByTeam}
                        sourceStatus={sourceStatus}
                      />
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </section>

        {showFilters && (
          <div className="mt-3 p-4 bg-white rounded-2xl border border-gray-200 shadow-sm">
            <div className="mb-4">
              <label htmlFor="group-competition-filter" className="block font-semibold text-gray-900 text-sm mb-2">
                Cerca per girone e competizione
              </label>
              <select
                id="group-competition-filter"
                value={selectedGroup}
                onChange={(event) => {
                  const groupKey = event.target.value;
                  const table = standings.find(entry => `${entry.competition}:${entry.group}` === groupKey);
                  const cup = cupFilters.find(entry => entry.value === groupKey);
                  setSelectedGroup(groupKey);
                  setSelectedDate(null);
                  if (table) setSelectedCompetitions([table.competition]);
                  else if (cup) setSelectedCompetitions([cup.competition]);
                }}
                className="w-full sm:max-w-md rounded-xl border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 focus:outline-none focus:ring-2 focus:ring-blue-500"
              >
                <option value="">Tutti i gironi e le competizioni</option>
                <optgroup label="Gironi">
                  {[...standings]
                    .sort((a, b) =>
                      competitions.findIndex(comp => comp.key === a.competition) -
                      competitions.findIndex(comp => comp.key === b.competition) ||
                      a.group.localeCompare(b.group, 'it', { numeric: true })
                    )
                    .map(table => (
                      <option key={`${table.competition}:${table.group}`} value={`${table.competition}:${table.group}`}>
                        {getCompetition(table.competition).shortName} · {getGroupLabel(table, table.group)}
                      </option>
                    ))}
                </optgroup>
                <optgroup label="Coppe">
                  {cupFilters.map(cup => (
                    <option key={cup.value} value={cup.value}>
                      {getCompetition(cup.competition).shortName} · {cup.tournament}
                    </option>
                  ))}
                </optgroup>
              </select>
              {selectedGroupTable && (
                <p className="mt-2 text-xs text-gray-600">
                  Mostra le prossime gare non disputate del {getCompetition(selectedGroupTable.competition).name}, {getGroupLabel(selectedGroupTable, selectedGroupTable.group)}.{' '}
                  <a href={selectedGroupTable.url} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline inline-flex items-center gap-1">
                    Apri la classifica ufficiale <ExternalLink size={10} />
                  </a>
                </p>
              )}
              {selectedCupFilter && (
                <p className="mt-2 text-xs text-gray-600">
                  Mostra le prossime gare non disputate di {selectedCupFilter.tournament} per {getCompetition(selectedCupFilter.competition).name}. Le gare giocate sono raccolte nell’elenco qui sotto.
                </p>
              )}
            </div>
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-semibold text-gray-900 text-sm">Seleziona campionati</h4>
              <div className="flex gap-2">
                <button onClick={() => { setSelectedGroup(''); setSelectedCompetitions(competitions.map(c => c.key)); }} className="text-xs text-blue-600 hover:underline">Tutti</button>
                <button onClick={() => { setSelectedGroup(''); setSelectedCompetitions([]); }} className="text-xs text-gray-500 hover:underline">Nessuno</button>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              {competitions.map(comp => (
                <button
                  key={comp.key}
                  onClick={() => toggleCompetition(comp.key)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium border transition-all ${
                    selectedCompetitions.includes(comp.key)
                      ? `${comp.bgColor} ${comp.color} ${comp.borderColor}`
                      : 'bg-gray-50 text-gray-400 border-gray-200'
                  }`}
                >
                  <span>{comp.gender === 'M' ? '♂' : '♀'}</span>
                  {comp.shortName}
                </button>
              ))}
            </div>
            {[
              { title: 'Ultime date di gara', dates: recentMatchDates, empty: 'Nessuna data precedente per i campionati selezionati.' },
              { title: 'Prossime date di gara', dates: upcomingMatchDates, empty: 'Nessuna data successiva per i campionati selezionati.' },
            ].map(({ title, dates, empty }) => (
              <div key={title} className="mt-4">
                <h4 className="mb-2 font-semibold text-gray-900 text-sm">{title}</h4>
                {dates.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {dates.map(date => (
                      <button
                        key={date}
                        type="button"
                        onClick={() => {
                          setSearchTerm('');
                          setSelectedGroup('');
                          setSelectedDate(date);
                          setCurrentWeekStart(getWeekStartForDate(date));
                          setDateToOpen(date);
                        }}
                        aria-label={`Vai alle gare di ${formatDate(date)}`}
                        aria-pressed={selectedDate === date}
                        className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-all ${
                          selectedDate === date
                            ? 'border-blue-600 bg-blue-100 text-blue-800'
                            : 'border-gray-200 bg-gray-50 text-gray-700 hover:bg-gray-100'
                        }`}
                      >
                        {formatShortDateWithYear(date)}
                      </button>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-gray-500">{empty}</p>
                )}
              </div>
            ))}
            <div className="mt-4">
              <MatchSummary
                matches={summaryMatches.filter(match => {
                  const referenceDate = selectedDate ?? getTodayString();
                  const reference = new Date(`${referenceDate}T12:00:00`);
                  const previous = new Date(reference);
                  previous.setDate(previous.getDate() - 1);
                  const next = new Date(reference);
                  next.setDate(next.getDate() + 1);
                  const previousDate = formatDateKey(previous);
                  const nextDate = formatDateKey(next);
                  return match.date === previousDate || match.date === referenceDate || match.date === nextDate;
                })}
                onSelect={openLiveMatch}
              />
            </div>
          </div>
        )}
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        {searchTerm !== deferredSearchTerm && (
          <p role="status" className="mb-4 text-sm text-gray-600">Aggiornamento risultati...</p>
        )}
        {isLoading && matches.length === 0 ? (
          <div className="text-center py-16">
            <RefreshCw size={32} className="mx-auto animate-spin text-blue-600" />
            <p className="text-gray-600 mt-3">Caricamento calendari ufficiali...</p>
          </div>
        ) : (
          <>
            {isDailyFocus && !hasTodayMatches && previousPlayedDay && (
              <PlayedMatchesAccordion
                key={previousPlayedDay.date}
                matches={previousPlayedDay.matches}
                standings={standings}
                firstLegs={firstLegsByMatchId}
                recentResultsByTeam={recentResultsByTeam}
                sourceStatus={sourceStatus}
                heading={`Gare disputate ${formatDate(previousPlayedDay.date)}`}
                showMatchDates={false}
              />
            )}
            {selectedTeam && (
              <PlayedMatchesAccordion
                matches={playedMatches}
                standings={standings}
                firstLegs={firstLegsByMatchId}
                recentResultsByTeam={recentResultsByTeam}
                sourceStatus={sourceStatus}
              />
            )}
            {filteredMatches.length === 0 && !(isDailyFocus && previousPlayedDay) ? (
              <div className="text-center py-16">
                <div className="text-6xl mb-4">🏐</div>
                <h3 className="text-xl font-bold text-gray-700">Nessuna partita trovata</h3>
                <p className="text-gray-500 mt-2">
                  {selectedGroup || selectedTeam
                    ? 'Non ci sono altre partite future per questa selezione. Prova un altro girone o una squadra.'
                    : 'Prova a modificare i filtri o cambiare settimana'}
                </p>
              </div>
            ) : (
              <>
                {displayDates.map(date => (
                  <DaySection
                    key={date}
                    date={date}
                    today={today}
                    dayMatches={matchesByDate[date] || []}
                    standings={standings}
                    firstLegs={firstLegsByMatchId}
                    recentResultsByTeam={recentResultsByTeam}
                    sourceStatus={sourceStatus}
                  />
                ))}
                {isDailyFocus && hasTodayMatches && previousPlayedDay && (
                  <PlayedMatchesAccordion
                    key={previousPlayedDay.date}
                    matches={previousPlayedDay.matches}
                    standings={standings}
                    firstLegs={firstLegsByMatchId}
                    recentResultsByTeam={recentResultsByTeam}
                    sourceStatus={sourceStatus}
                    heading={`Gare disputate ${formatDate(previousPlayedDay.date)}`}
                    showMatchDates={false}
                  />
                )}
              </>
            )}
            {!selectedTeam && (selectedGroupTable || selectedCupFilter) && (
              <PlayedMatchesAccordion
                matches={playedMatches}
                standings={standings}
                firstLegs={firstLegsByMatchId}
                recentResultsByTeam={recentResultsByTeam}
                sourceStatus={sourceStatus}
              />
            )}
          </>
        )}

        {/* Link calendari */}
        <div className="mt-6 bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
          <h3 className="font-bold text-gray-900 text-lg mb-2">🔗 Calendari ufficiali</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {competitions.map(comp => (
              <a
                key={comp.key}
                href={comp.federvolleyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex items-center gap-3 p-3 rounded-xl border ${comp.borderColor} ${comp.bgColor} hover:shadow-md transition-all`}
              >
                <span className={`text-lg font-bold ${comp.color}`}>
                  {comp.gender === 'M' ? '♂' : '♀'}
                </span>
                <div className="flex-1 min-w-0">
                  <p className={`font-medium text-sm ${comp.color}`}>{comp.name}</p>
                  <p className="text-xs text-gray-500">{comp.groups.length} {comp.groups.length === 1 ? 'girone' : 'gironi'}</p>
                </div>
                <ExternalLink size={14} className="text-gray-400" />
              </a>
            ))}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-gray-900 text-gray-400 py-8 mt-12">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <p className="text-sm">🏐 Programmazione Pallavolo Italia {getCurrentSeasonLabel()}</p>
          <p className="text-xs mt-2 text-gray-500">
            Dati da <a href="https://www.legavolley.it" target="_blank" rel="noopener noreferrer" className="underline">Lega Pallavolo Serie A</a> • 
            <a href="https://www.legavolleyfemminile.it" target="_blank" rel="noopener noreferrer" className="underline ml-1">Lega Volley Femminile</a> • 
            <a href="https://www.federvolley.it" target="_blank" rel="noopener noreferrer" className="underline ml-1">Federvolley</a>
          </p>
          <p className="text-xs mt-1 text-gray-500">
            Ultimo aggiornamento del feed: {lastUpdate ?? 'non disponibile'}
          </p>
        </div>
      </footer>
    </div>
    </FollowedMatchesContext.Provider>
    </ForecastContext.Provider>
  );
}
