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
import { CLOCK_SKEW_MS, getCurrentLiveScore, getLiveMatches, getOfficialLiveScoreUrl, isLiveScore, type LiveScore } from './live-score';
import { getForecastSnapshot, isForecastSnapshot, type ForecastSnapshot } from './forecast-snapshots';
import { applyDetails, areDetailsPending, loadMonthDetails, readDetailRevisions, type DetailRevisions, type LoadedDetails } from './feed-details';
import { InstallApp } from './InstallApp';
import { isNewVersionAvailable, reloadWithNewVersion } from './app-version';
import { NoticeLink } from './NoticeLink';
import { ThemeButton } from './ThemeButton';
import { EUROPEAN_CUPS, europeanCupOf } from './european-cup-codes';
import { FollowedLeagues, type LeagueOption } from './FollowedLeagues';
import {
  addLeague, ALL_GROUPS, isInLeagues, leagueKey, ONLY_LEAGUES_KEY, readFollowedLeagues, readLeagueSlug, writeFollowedLeagues, type FollowedLeague,
} from './followed-leagues';
import { TeamPage } from './TeamPage';
import { EuropeanBoxScore } from './EuropeanCups';
import { LeagueBoxScorePanel } from './LeagueBoxScore';
import { hasLeagueBoxScore } from './league-box-score';
import { teamFromSearch, teamSlug, type TeamRef } from './team-page';
import { matchesOfSeason, readSeasons, seasonLabel, seasonOf } from './seasons';
import { NotificationSettings } from './NotificationSettings';
import { getTeamSnapshot, isTeamSnapshot, saveTeamSnapshots, type TeamSnapshot } from './team-snapshots';
import { MatchScore } from './MatchScore';
import { getLiveCompetitionLabel, LiveMatchCards, LiveTicker } from './LiveTicker';
import { MatchSummary } from './MatchSummary';
import { getShortTeamName } from './team-logos';
import { TeamLogo } from './TeamLogo';
import { associateLiveScores, readFipavEvents, readMenEvents, readWomenEvents } from './live-feed';
import { CURRENT_FEED, readCachedFeed, writeCachedFeed } from './feed-cache';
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
  details?: unknown;
  season?: number;
  seasons?: unknown;
}

const ForecastContext = createContext<{
  now: string;
  liveScores: Map<string, LiveScore>;
  clockNow: number;
  youtubeLive?: YoutubeLiveStatus;
  teamSnapshots: Map<string, TeamSnapshot>;
  detailsPending: (date: string) => boolean;
  requestDetails: (month: string) => void;
} | null>(null);

const FollowedMatchesContext = createContext<{
  keys: Set<string>;
  toggle: (match: FollowedMatch) => void;
} | null>(null);

const TeamPageContext = createContext<(team: TeamRef) => void>(() => undefined);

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
    federvolleyUrl: 'https://www.legavolley.it/calendario/?stagione=2026&campionato=999',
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
    federvolleyUrl: 'https://www.legavolley.it/calendario/?stagione=2026&campionato=1000',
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
    federvolleyUrl: 'https://www.legavolley.it/calendario/?stagione=2026&campionato=1001',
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
  const navigation = document.querySelector('nav');
  // Sugli schermi piccoli la parte alta del menu esce dallo schermo (top negativo): conta solo quella visibile.
  const navigationHeight = navigation ? Math.max(0, navigation.getBoundingClientRect().height +
    Math.min(0, parseFloat(getComputedStyle(navigation).top) || 0)) : 0;
  window.scrollTo({
    top: window.scrollY + element.getBoundingClientRect().top - navigationHeight - 12,
    behavior: 'smooth',
  });
}

/** Come scrollToElement, ma riallinea se nel frattempo la pagina cambia altezza. Si ferma appena la persona la tocca. */
function keepInView(element: HTMLElement) {
  scrollToElement(element);
  const stop = new AbortController();
  for (const name of ['touchstart', 'wheel', 'keydown', 'pointerdown']) {
    window.addEventListener(name, () => stop.abort(), { signal: stop.signal, passive: true });
  }
  [700, 1500, 2500].forEach((delay, index, delays) => window.setTimeout(() => {
    if (stop.signal.aborted) return;
    if (element.isConnected) scrollToElement(element);
    if (index === delays.length - 1) stop.abort();
  }, delay));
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
    // A inizio stagione il calendario può uscire prima di classifiche e codici delle squadre.
    (feed.standings.length > 0 || (feed.matches.length > 0 && feed.matches.every(match => !match.result))) &&
    (feed.season === undefined || Number.isInteger(feed.season)) &&
    feed.standings.every(isStandingsTable) &&
    feed.matches.every(match =>
      typeof match.id === 'string' &&
      typeof match.date === 'string' &&
      isCalendarDate(match.date) &&
      typeof match.time === 'string' &&
      typeof match.home === 'string' &&
      typeof match.away === 'string' &&
      (match.homeTeamId === undefined || typeof match.homeTeamId === 'string') &&
      (match.awayTeamId === undefined || typeof match.awayTeamId === 'string') &&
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
  const pending = !snapshot && Boolean(context?.detailsPending(match.date));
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
        {position !== undefined ? `#${position} in classifica` : pending ? 'Carico la classifica…' : 'Classifica non disponibile'}
      </div>
      {snapshot?.origin === 'recorded' && (
        <div className="text-gray-500">
          Dati salvati prima della gara
        </div>
      )}
      {historical && !snapshot && !pending && <div className="text-gray-500">Dati pre-gara non disponibili</div>}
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
  const detailsPending = Boolean(forecastContext?.detailsPending(match.date));
  const requestDetails = forecastContext?.requestDetails;
  const needsDetails = detailsPending && (!match.forecastSnapshot || !match.teamSnapshot);
  useEffect(() => {
    if (needsDetails) requestDetails?.(match.date.slice(0, 7));
  }, [needsDetails, requestDetails, match.date]);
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

  const openTeam = useContext(TeamPageContext);
  const teamName = (name: string, teamId?: string) => {
    const rosterUrl = getRosterUrl(match.competition, teamId, match.date);
    const channelUrl = getClubChannelUrl(match.competition, teamId, match.date);
    return (
      <div className="font-bold">
        <span className="inline-flex items-center gap-1.5">
          <TeamLogo competition={match.competition} teamId={teamId} name={name} />
          {teamId ? (
            <button type="button" onClick={() => openTeam({ competition: match.competition, id: teamId })}
              aria-label={`Pagina di ${name}`} title={name}
              className="text-inherit font-bold decoration-blue-400 decoration-2 underline-offset-4 hover:underline focus-visible:underline">
              {getShortTeamName(name)}
            </button>
          ) : <span>{getShortTeamName(name)}</span>}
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
      {match.result && match.id.startsWith('cev-') && <EuropeanBoxScore matchId={match.id} home={match.home} away={match.away} />}
      {match.result && hasLeagueBoxScore(match) && <LeagueBoxScorePanel match={match} />}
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
              ) : detailsPending ? (
                <p className="mt-1">Carico il pronostico…</p>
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
                    className={`calendar-day flex h-24 min-w-0 flex-col items-center rounded-xl px-0 py-2 text-center sm:px-1 ${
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
  const [feedMatches, setFeedMatches] = useState<Match[]>([]);
  // Anno sportivo scelto dall'archivio; undefined è quello in corso, aggiornato in automatico.
  const [archivedSeason, setArchivedSeason] = useState<number>();
  const [currentSeason, setCurrentSeason] = useState(() => seasonOf(getTodayString()));
  const [seasons, setSeasons] = useState<number[]>([]);
  const shownSeason = archivedSeason ?? currentSeason;
  const seasonFolder = archivedSeason === undefined ? '' : `seasons/${archivedSeason}/`;
  const [detailRevisions, setDetailRevisions] = useState<DetailRevisions>({});
  const [loadedDetails, setLoadedDetails] = useState<LoadedDetails>({});
  const matches = useMemo(() => applyDetails(feedMatches, loadedDetails), [feedMatches, loadedDetails]);
  const detailsPending = useCallback((date: string) =>
    areDetailsPending(date, detailRevisions, loadedDetails), [detailRevisions, loadedDetails]);
  const detailRequests = useRef(new Set<string>());
  const requestDetails = useCallback((month: string) => {
    const revision = detailRevisions[month];
    const key = `${month}:${revision}`;
    if (!revision || detailRequests.current.has(key)) return;
    detailRequests.current.add(key);
    void loadMonthDetails(`${import.meta.env.BASE_URL}${seasonFolder}`, month, revision)
      .catch((error: unknown) => {
        console.warn(`Dettagli gare ${month} non disponibili:`, error);
        return { revision, matches: {}, failed: true };
      })
      .then(details => setLoadedDetails(current => ({ ...current, [month]: details })))
      .finally(() => detailRequests.current.delete(key));
  }, [detailRevisions, seasonFolder]);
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
  const [leagues, setLeagues] = useState<FollowedLeague[]>(() => typeof window === 'undefined' ? [] : readFollowedLeagues(window.localStorage));
  const [leaguesError, setLeaguesError] = useState<string | null>(null);
  const [onlyLeaguesChosen, setOnlyLeaguesChosen] = useState(() => typeof window !== 'undefined' && window.localStorage.getItem(ONLY_LEAGUES_KEY) === 'si');
  const onlyLeagues = onlyLeaguesChosen && leagues.length > 0;
  const saveLeagues = (next: FollowedLeague[]) => {
    setLeagues(next);
    try {
      writeFollowedLeagues(window.localStorage, next);
      setLeaguesError(null);
    } catch (error) {
      console.error('Campionati seguiti non salvati:', error);
      setLeaguesError('Impossibile salvare i campionati nel browser: le modifiche potrebbero andare perse alla chiusura.');
    }
  };
  const changeOnlyLeagues = (only: boolean) => {
    setOnlyLeaguesChosen(only);
    setSelectedGroup('');
    if (only) setSelectedCompetitions(competitions.map(comp => comp.key));
    try {
      window.localStorage.setItem(ONLY_LEAGUES_KEY, only ? 'si' : 'no');
    } catch (error) {
      console.warn('Scelta del calendario non salvata:', error);
    }
  };
  const [showFavoriteTeams, setShowFavoriteTeams] = useState(false);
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
  const refreshInProgress = useRef<{ request: string } | null>(null);
  const [manualRefresh, setManualRefresh] = useState<'running' | 'new' | 'same' | null>(null);
  const menuRef = useRef<HTMLElement>(null);
  const menuTopRef = useRef<HTMLDivElement>(null);
  // Altezza della parte del menu che sugli schermi piccoli scorre via con la pagina (vedi index.css).
  useEffect(() => {
    const menu = menuRef.current;
    const top = menuTopRef.current;
    if (!menu || !top) return;
    const measure = () => menu.style.setProperty('--menu-top-height', `${top.offsetHeight}px`);
    measure();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', measure);
      return () => window.removeEventListener('resize', measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(top);
    return () => observer.disconnect();
  }, []);
  const [liveScores, setLiveScores] = useState<Map<string, LiveScore>>(() => new Map());
  const [youtubeLive, setYoutubeLive] = useState<YoutubeLiveStatus>();
  const [clockNow, setClockNow] = useState(() => Date.now());
  const forecastNow = getRomeDateTime(new Date(clockNow));
  const matchesWithoutSnapshot = useMemo(() => matches.filter(match =>
    match.homeTeamId && match.awayTeamId && !match.restingTeam && !detailsPending(match.date) &&
    !getTeamSnapshot(match)), [matches, detailsPending]);
  const missingSnapshotIds = matchesWithoutSnapshot.filter(match => match.result ||
    match.date < forecastNow.slice(0, 10) ||
    (/^([01]\d|2[0-3]):[0-5]\d$/.test(match.time) && `${match.date}T${match.time}` <= forecastNow))
    .map(match => match.id).join('\n');
  // Il feed contiene già le condizioni pre-gara: qui si ricostruiscono solo quelle mancanti.
  const teamSnapshots = useMemo(() => {
    if (!missingSnapshotIds) return new Map<string, TeamSnapshot>();
    const ids = new Set(missingSnapshotIds.split('\n'));
    return new Map(saveTeamSnapshots(matches, matches, new Date(), standings).flatMap(match => {
      if (!ids.has(match.id)) return [];
      const snapshot = getTeamSnapshot(match);
      return snapshot ? [[match.id, snapshot] as const] : [];
    }));
  }, [matches, standings, missingSnapshotIds]);
  const forecastContext = useMemo(() => ({ now: forecastNow, liveScores, clockNow, youtubeLive, teamSnapshots, detailsPending, requestDetails }), [forecastNow, liveScores, clockNow, youtubeLive, teamSnapshots, detailsPending, requestDetails]);
  const liveTickerMatches = useMemo(() => {
    return getLiveMatches(matches, liveScores, Date.now()).map(({ match, score }) => {
      const competition = getCompetition(match.competition);
      return {
        id: match.id, home: match.home, away: match.away,
        competition: getLiveCompetitionLabel(competition.shortName, match.tournament),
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
        group: match.group,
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

  const showCalendar = useCallback((data: CalendarFeed) => {
    const revisions = readDetailRevisions(data.details);
    setFeedMatches(matchesOfSeason(data.matches, data.season));
    setDetailRevisions(revisions);
    // I mesi cambiati o non riusciti si riscaricano quando servono di nuovo.
    setLoadedDetails(current => Object.fromEntries(Object.entries(current)
      .filter(([month, details]) => !details.failed && revisions[month] === details.revision)));
    setStandings(data.standings);
    setSourceStatus(data.sourceStatus ?? {});
    setLastUpdate(new Date(data.generatedAt).toLocaleString('it-IT', {
      timeZone: 'Europe/Rome', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit',
    }));
  }, []);

  /** Restituisce se sono arrivati dati nuovi; undefined se non riesce o se un'altra richiesta la sostituisce. */
  const refreshData = useCallback(async (force = false): Promise<'new' | 'same' | undefined> => {
    const request = archivedSeason === undefined ? CURRENT_FEED : `season-${archivedSeason}`;
    if (!force && refreshInProgress.current?.request === request) return;
    const run = { request };
    refreshInProgress.current = run;
    // Se nel frattempo si sceglie un altro anno, questa risposta non serve più.
    const isActive = () => refreshInProgress.current === run;
    const show = (data: CalendarFeed) => {
      if (archivedSeason === undefined) {
        if (data.season !== undefined) setCurrentSeason(data.season);
        setSeasons(readSeasons(data.seasons, data.season));
      }
      showCalendar(data);
    };
    setLoadError(null);
    let cachedRevision: string | undefined;
    let cacheLoaded = false;
    try {
      const cached = await readCachedFeed(request);
      if (!isActive()) return;
      if (cached && isCalendarFeed(cached.data)) {
        cachedRevision = cached.revision;
        cacheLoaded = true;
        show(cached.data);
      }
    } catch (error) {
      console.warn('Cache calendario non disponibile:', error);
    }
    if (!isActive()) return;
    setIsLoading(!cacheLoaded);
    try {
      const loaded = await loadVerifiedFeed(import.meta.env.BASE_URL, isCalendarFeed, { cachedRevision, folder: seasonFolder });
      if (!isActive()) return;
      if (!loaded) return 'same';
      show(loaded.data);
      // La copia per la prossima apertura non deve trattenere i dati appena arrivati.
      writeCachedFeed(loaded.revision, loaded.data, request)
        .catch((error: unknown) => console.warn('Copia del calendario non salvata:', error));
      return 'new';
    } catch (error) {
      if (isActive()) setLoadError(error instanceof Error ? error.message : 'Errore sconosciuto');
    } finally {
      if (isActive()) {
        refreshInProgress.current = null;
        setIsLoading(false);
      }
    }
  }, [showCalendar, archivedSeason, seasonFolder]);

  const [themeMessage, setThemeMessage] = useState('');
  useEffect(() => {
    if (!themeMessage) return;
    const timeout = window.setTimeout(() => setThemeMessage(''), 5000);
    return () => window.clearTimeout(timeout);
  }, [themeMessage]);

  const refreshByHand = async () => {
    setManualRefresh('running');
    if (await isNewVersionAvailable()) {
      if (await reloadWithNewVersion()) return;
    }
    setManualRefresh(await refreshData(true) ?? null);
  };
  useEffect(() => {
    if (manualRefresh !== 'new' && manualRefresh !== 'same') return;
    const timeout = window.setTimeout(() => setManualRefresh(null), 6000);
    return () => window.clearTimeout(timeout);
  }, [manualRefresh]);

  useEffect(() => {
    void refreshData();
    const refreshOnline = () => void refreshData();
    window.addEventListener('online', refreshOnline);
    const stop = scheduleCalendarRefresh(() => void refreshData());
    return () => {
      window.removeEventListener('online', refreshOnline);
      stop();
    };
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
          if (!Number.isFinite(age) || age < -CLOCK_SKEW_MS || age > 15 * 60 * 1000 ||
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
        if (!Number.isFinite(age) || age < -CLOCK_SKEW_MS || age > 5 * 60 * 1000) throw new Error('Stato YouTube non aggiornato');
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

  const seasonToPosition = useRef<number | undefined>(undefined);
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
  const selectSeason = useCallback((season: number) => {
    const archived = season === currentSeason ? undefined : season;
    if (archived === archivedSeason) return;
    setArchivedSeason(archived);
    setFeedMatches([]);
    setStandings([]);
    setDetailRevisions({});
    setLoadedDetails({});
    setLastUpdate(null);
    setLiveScores(new Map());
    setChosenTeam(null);
    setSearchTerm('');
    selectCalendarDate(getTodayString());
    seasonToPosition.current = archived;
  }, [archivedSeason, currentSeason, selectCalendarDate]);
  // Un anno concluso si apre sull'ultima giornata giocata.
  useEffect(() => {
    if (seasonToPosition.current === undefined || seasonToPosition.current !== archivedSeason || !matches.length) return;
    seasonToPosition.current = undefined;
    selectCalendarDate(matches.reduce((last, match) => match.date > last ? match.date : last, matches[0].date));
  }, [archivedSeason, matches, selectCalendarDate]);
  const selectedGroupTable = useMemo(
    () => standings.find(table => `${table.competition}:${table.group}` === selectedGroup),
    [standings, selectedGroup]
  );
  const cupFilters = useMemo(() => {
    const filters = new Map<string, {
      value: string;
      competition: CompetitionKey;
      tournament: string;
      name?: string;
    }>();
    for (const match of matches) {
      if (!match.tournament) continue;
      const european = europeanCupOf(match.id);
      // Le coppe europee usano lo stesso codice dei campionati seguiti.
      const value = european ? leagueKey({ competition: european.code, group: ALL_GROUPS }) : `cup:${match.competition}:${match.tournament}`;
      if (!filters.has(value)) {
        filters.set(value, {
          value,
          competition: match.competition,
          tournament: match.tournament,
          ...(european && { name: european.name }),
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
    () => {
      const found = cupFilters.find(cup => cup.value === selectedGroup);
      if (found) return found;
      // Coppa senza squadre italiane in calendario: resta apribile, ma vuota.
      const european = EUROPEAN_CUPS.find(cup => leagueKey({ competition: cup.code, group: ALL_GROUPS }) === selectedGroup);
      return european && { value: selectedGroup, competition: european.competition, tournament: european.name, name: european.name };
    },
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

  // Con «mostra solo questi» il calendario si limita ai campionati seguiti; ricerche e gironi aperti restano completi.
  const visibleMatches = useMemo(() => onlyLeagues ? matches.filter(match => isInLeagues(match, leagues)) : matches, [matches, leagues, onlyLeagues]);

  const calendarMatches = useMemo(() => {
    const normalizedSearch = deferredSearchTerm.trim().toLowerCase();
    return (normalizedSearch || selectedGroup || selectedTeam ? matches : visibleMatches).filter(m => {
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
  }, [matches, visibleMatches, selectedCompetitions, deferredSearchTerm, selectedGroup, selectedGroupTable, selectedCupFilter, selectedTeam]);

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
    () => getRecentMatchDates(visibleMatches, selectedCompetitions, today),
    [visibleMatches, selectedCompetitions, today]
  );
  const upcomingMatchDates = useMemo(
    () => getUpcomingMatchDates(visibleMatches, selectedCompetitions, today),
    [visibleMatches, selectedCompetitions, today]
  );
  const previousPlayedDay = useMemo(() => {
    if (!isDailyFocus) return null;

    const previousDate = recentMatchDates[0];
    if (!previousDate) return null;

    return {
      date: previousDate,
      matches: visibleMatches
        .filter(match => !match.restingTeam && selectedCompetitions.includes(match.competition) && match.date === previousDate)
        .sort((a, b) => a.time.localeCompare(b.time)),
    };
  }, [visibleMatches, selectedCompetitions, isDailyFocus, recentMatchDates]);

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
      keepInView(card);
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
    if (onlyLeagues && !isInLeagues(match, leagues)) setOnlyLeaguesChosen(false);
    setSelectedCompetitions(previous => previous.includes(match.competition)
      ? previous : [...previous, match.competition]);
    selectCalendarDate(match.date);
    setMatchToOpen({ id: match.id, date: match.date });
  };

  // Gara richiesta da un avviso: dall'indirizzo, oppure da NoticeLink se l'app era già aperta.
  const [requestedMatch, setRequestedMatch] = useState<string | null>(() =>
    typeof window !== 'undefined' && window.location ? new URLSearchParams(window.location.search).get('gara') : null);
  const openNoticeMatch = (id: string) => {
    setArchivedSeason(previous => {
      if (previous !== undefined) setFeedMatches([]);
      return undefined;
    });
    setRequestedMatch(id);
  };
  useEffect(() => {
    if (!requestedMatch || !matches.length) return;
    openLiveMatch(requestedMatch);
    setRequestedMatch(null);
    window.history.replaceState(null, '', window.location.pathname);
  }, [requestedMatch, matches]);

  const leagueOptions = useMemo<LeagueOption[]>(() => [...competitions.map(comp => {
    const tables = standings.filter(table => table.competition === comp.key)
      .sort((a, b) => a.group.localeCompare(b.group, 'it', { numeric: true }));
    return { competition: comp.key as string, name: comp.name,
      groups: tables.length > 1 ? tables.map(table => ({ id: table.group, label: getGroupLabel(table, table.group) })) : [] };
  }), ...EUROPEAN_CUPS.map(cup => ({ competition: cup.code, name: cup.name, groups: [], european: true }))], [standings]);
  const [openedCompetition, setOpenedCompetition] = useState<string | null>(null);
  const openedLeague = selectedGroup || (openedCompetition && selectedCompetitions.length === 1 && selectedCompetitions[0] === openedCompetition
    ? `${openedCompetition}:${ALL_GROUPS}` : null);
  const openLeague = (league: FollowedLeague | null) => {
    setChosenTeam(null);
    setSearchTerm('');
    setSelectedDate(null);
    const cup = EUROPEAN_CUPS.find(item => item.code === league?.competition);
    const key = cup?.competition ?? competitions.find(comp => comp.key === league?.competition)?.key;
    setOpenedCompetition(cup ? null : key ?? null);
    setSelectedCompetitions(key ? [key] : competitions.map(comp => comp.key));
    setSelectedGroup(league && (cup || league.group !== ALL_GROUPS) ? leagueKey(league) : '');
    if (!key) return;
    if (onlyLeagues && league && !leagues.some(item => item.competition === league.competition)) setOnlyLeaguesChosen(false);
    setCurrentWeekStart(getCurrentWeekStart());
    window.requestAnimationFrame(() => {
      const results = document.getElementById('risultati-calendario');
      if (results) keepInView(results);
    });
  };
  // Campionato richiesto da un avviso riassuntivo.
  const [requestedLeague, setRequestedLeague] = useState<FollowedLeague | null>(() =>
    typeof window !== 'undefined' && window.location ? readLeagueSlug(new URLSearchParams(window.location.search).get('campionato')) : null);
  useEffect(() => {
    if (!requestedLeague || !matches.length || !standings.length) return;
    openLeague(requestedLeague);
    setRequestedLeague(null);
    window.history.replaceState(null, '', window.location.pathname);
  }, [requestedLeague, matches, standings]);

  // Pagina di una squadra: ha un indirizzo proprio, quindi il tasto Indietro la chiude.
  const [shownTeam, setShownTeam] = useState<TeamRef | null>(() =>
    typeof window !== 'undefined' && window.location ? teamFromSearch(window.location.search) : null);
  const openTeam = useCallback((team: TeamRef) => {
    window.history.pushState({ squadra: true }, '', `${window.location.pathname}?squadra=${teamSlug(team)}`);
    setShownTeam(team);
  }, []);
  const closeTeam = useCallback(() => {
    window.history.pushState(null, '', window.location.pathname);
    setShownTeam(null);
  }, []);
  useEffect(() => {
    const change = () => setShownTeam(teamFromSearch(window.location.search));
    window.addEventListener('popstate', change);
    return () => window.removeEventListener('popstate', change);
  }, []);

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
    if (archivedSeason !== undefined) selectSeason(currentSeason);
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

  return (
    <ForecastContext.Provider value={forecastContext}>
    <FollowedMatchesContext.Provider value={followedContext}>
    <TeamPageContext.Provider value={openTeam}>
    {shownTeam && (
      <TeamPage
        key={teamSlug(shownTeam)}
        team={shownTeam}
        competitionName={competitions.find(comp => comp.key === shownTeam.competition)?.name}
        matches={matches}
        standings={standings}
        sourceStatus={sourceStatus}
        today={getTodayString()}
        loading={isLoading && matches.length === 0}
        favorite={favoriteKeys.has(teamKey(shownTeam))}
        onFavorite={team => toggleFavoriteTeam({ ...team, competition: shownTeam.competition as CompetitionKey })}
        onMatch={id => { closeTeam(); openLiveMatch(id); }}
        onTeam={openTeam}
        onClose={closeTeam}
      />
    )}
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-gradient-to-r from-blue-900 via-indigo-900 to-purple-900 text-white shadow-xl">
        <div className="max-w-7xl mx-auto px-4 py-6 sm:py-8">
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <img
              src={`${import.meta.env.BASE_URL}icons/set25-apple-180.png`}
              alt="VolleyCloud 25"
              width={88}
              height={88}
              className="h-20 w-20 shrink-0 rounded-[22%] shadow-lg ring-1 ring-white/25 sm:h-[88px] sm:w-[88px]"
            />
            <div className="text-center sm:text-left flex-1">
              <h1 className="text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight">
                Il Volley Nazionale
              </h1>
              <p className="mt-1 text-base font-semibold text-white sm:text-lg">
                Dalla SuperLega alla Serie B
              </p>
              <p className="text-sm text-blue-200 sm:text-base">
                Partita dopo Partita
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
            <div className="flex flex-wrap justify-center gap-2">
              <button
                onClick={() => void refreshByHand()}
                disabled={isLoading || manualRefresh === 'running'}
                className="p-2.5 bg-white/10 rounded-xl hover:bg-white/20 transition-colors disabled:opacity-50"
                title="Aggiorna"
                aria-label="Ricarica i dati pubblicati"
              >
                <RefreshCw size={20} className={isLoading || manualRefresh === 'running' ? 'animate-spin' : ''} />
              </button>
              <ThemeButton onChange={setThemeMessage} />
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
          <p role="status" className="text-center text-sm font-semibold text-blue-100 not-empty:mt-2 sm:text-left">
            {manualRefresh === null && themeMessage}
            {manualRefresh === 'running' && 'Controllo gli aggiornamenti…'}
            {manualRefresh === 'new' && '✓ Nuovi dati caricati'}
            {manualRefresh === 'same' && '✓ Hai già i dati più recenti'}
          </p>
          <InstallApp />
        </div>
      </header>
      <NoticeLink onMatch={openNoticeMatch} onLeague={setRequestedLeague} />

      {loadError && (matches.length > 0 ? (
        <div role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm text-amber-900">
          Senza connessione o aggiornamento non riuscito: vedi il calendario salvato{lastUpdate ? `, aggiornato al ${lastUpdate}` : ''}. Riprova con il pulsante Aggiorna.
        </div>
      ) : (
        <div role="alert" className="bg-red-50 border-b border-red-200 text-red-800 text-sm px-4 py-3 text-center">
          Aggiornamento calendari non riuscito: {loadError}. Riprova con il pulsante Aggiorna.
        </div>
      ))}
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
      <nav ref={menuRef} className={`calendar-menu sticky top-0 z-40 bg-white border-b border-gray-200 shadow-sm ${selectedGroup ? 'hidden' : ''}`}>
        <div className="max-w-7xl mx-auto px-4">
          <div ref={menuTopRef}>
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

          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 pb-2 text-xs text-gray-600">
            <span className="inline-flex items-center gap-2">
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
            </span>
            <span className="inline-flex items-center gap-2">
            <label htmlFor="season">Anno sportivo:</label>
            <select
              id="season"
              value={shownSeason}
              onChange={event => selectSeason(Number(event.target.value))}
              className="rounded-lg border border-gray-200 bg-white px-2 py-1 font-semibold text-gray-700"
            >
              <option value={currentSeason + 1} disabled>{seasonLabel(currentSeason + 1)} · in arrivo</option>
              {readSeasons(seasons, currentSeason).map(season => (
                <option key={season} value={season}>{seasonLabel(season)}</option>
              ))}
            </select>
            </span>
          </div>
          {archivedSeason !== undefined && (
            <p role="status" className="mb-2 rounded-lg bg-amber-50 px-3 py-2 text-center text-xs text-amber-900">
              Stai guardando l'anno sportivo {seasonLabel(archivedSeason)}, concluso.{' '}
              <button type="button" onClick={() => selectSeason(currentSeason)} className="font-semibold underline">
                Torna al {seasonLabel(currentSeason)}
              </button>
            </p>
          )}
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
                    <button type="button" onClick={() => openTeam(team)} aria-label={`Pagina di ${team.name}`}
                      className="min-h-9 px-2 text-xs font-semibold text-blue-700 hover:underline">Pagina</button>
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

        <section
          aria-labelledby="favorite-teams-heading"
          className={`mt-3 rounded-2xl border shadow-sm ${favoriteState.teams.length === 0
            ? `border-amber-400 bg-amber-50 ${showFavoriteTeams ? '' : 'notice-pulse'}` : 'border-amber-200 bg-white'}`}
        >
          <h2 id="favorite-teams-heading" tabIndex={-1} className="text-lg font-bold text-gray-900">
            <button
              type="button"
              onClick={() => setShowFavoriteTeams(previous => !previous)}
              aria-expanded={showFavoriteTeams}
              aria-controls="favorite-teams-panel"
              className="flex min-h-11 w-full items-center justify-between gap-2 rounded-2xl px-4 py-2 text-left"
            >
              <span>⭐ Squadre preferite ({favoriteState.teams.length})</span>
              {showFavoriteTeams ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </button>
          </h2>
          {favoriteState.error && <p role="alert" className="px-4 pb-2 text-sm text-red-700">{favoriteState.error}</p>}
          {showFavoriteTeams && (
          <div id="favorite-teams-panel" className="px-4 pb-4">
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
                    <button type="button" onClick={() => openTeam(team)} aria-label={`Pagina di ${team.name}`}
                      className="min-h-9 px-1 text-xs font-semibold text-blue-700 hover:underline">Apri</button>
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
          {favoriteState.teams.length > 0 && (
            <button
              type="button"
              onClick={() => setShowFavoriteGames(previous => !previous)}
              aria-expanded={showFavoriteGames}
              aria-controls="favorite-games-results"
              className="mt-3 inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
            >
              Gare delle squadre selezionate {showFavoriteGames ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
            </button>
          )}
          {showFavoriteGames && favoriteState.teams.length > 0 && (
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
          </div>
          )}
        </section>
        <FollowedLeagues
          leagues={leagues}
          options={leagueOptions}
          error={leaguesError}
          only={onlyLeagues}
          opened={openedLeague}
          onAdd={league => saveLeagues(addLeague(leagues, league))}
          onRemove={league => saveLeagues(leagues.filter(item => leagueKey(item) !== leagueKey(league)))}
          onOnly={changeOnlyLeagues}
          onOpen={openLeague}
        />
        <NotificationSettings teams={favoriteState.teams} leagues={leagues} matches={followedState.matches} today={today} />

        {/* Fuori dal menu fisso: con molte dirette le schede devono scorrere con la pagina. */}
        {!selectedGroup && liveTickerMatches.length > 0 && (
          <section aria-labelledby="live-cards-heading" className="mt-3 rounded-2xl border border-red-200 bg-white p-4 shadow-sm">
            <h2 id="live-cards-heading" className="text-lg font-bold text-gray-900">
              Gare in diretta ({liveTickerMatches.length})
            </h2>
            <LiveMatchCards matches={liveTickerMatches} onSelect={openLiveMatch} />
          </section>
        )}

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
              {selectedGroupTable && !isInLeagues(selectedGroupTable, leagues) && (
                <button type="button" className="mt-2 min-h-10 rounded-xl border border-blue-300 bg-blue-50 px-3 text-sm font-semibold text-blue-800 hover:bg-blue-100"
                  onClick={() => saveLeagues(addLeague(leagues, leagueOptions.find(item => item.competition === selectedGroupTable.competition)?.groups.length
                    ? { competition: selectedGroupTable.competition, group: selectedGroupTable.group }
                    : { competition: selectedGroupTable.competition, group: ALL_GROUPS }))}>
                  🏆 Segui questo campionato
                </button>
              )}
              {selectedCupFilter && (
                <p className="mt-2 text-xs text-gray-600">
                  Mostra le prossime gare non disputate di {selectedCupFilter.name ?? selectedCupFilter.tournament} per {getCompetition(selectedCupFilter.competition).name}. Le gare giocate sono raccolte nell’elenco qui sotto.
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
                  if (onlyLeagues && !isInLeagues({ id: match.id, competition: match.competitionKey, group: match.group }, leagues)) return false;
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
      <main id="risultati-calendario" className="max-w-7xl mx-auto px-4 py-6">
        {(onlyLeagues || openedLeague) && !selectedTeam && !deferredSearchTerm.trim() && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-1 text-sm text-blue-950">
            <span className="py-1">🏆 {openedLeague ? `Vedi solo: ${selectedCupFilter?.name ?? selectedCupFilter?.tournament ?? [getCompetition(selectedCompetitions[0]).name, selectedGroupTable && getGroupLabel(selectedGroupTable, selectedGroupTable.group)].filter(Boolean).join(', ')}` : `Vedi solo i campionati che segui (${leagues.length})`}</span>
            <button type="button" onClick={() => { if (openedLeague) openLeague(null); else changeOnlyLeagues(false); }} className="min-h-11 font-bold text-blue-800 underline underline-offset-4">Mostra tutti</button>
          </div>
        )}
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
            {/* Sempre prima della giornata di oggi, anche quando ci sono gare in programma. */}
            {isDailyFocus && previousPlayedDay && (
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
                  {selectedCupFilter?.name && !playedMatches.length
                    ? 'In questa coppa non ci sono gare di squadre italiane in calendario.'
                    : selectedGroup || selectedTeam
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
          <p className="text-sm">🏐 Il Volley Nazionale {seasonLabel(shownSeason)}</p>
          <p className="text-xs mt-2 text-gray-500">
            Dati da <a href="https://www.legavolley.it" target="_blank" rel="noopener noreferrer" className="underline">Lega Pallavolo Serie A</a> • 
            <a href="https://www.legavolleyfemminile.it" target="_blank" rel="noopener noreferrer" className="underline ml-1">Lega Volley Femminile</a> • 
            <a href="https://www.federvolley.it" target="_blank" rel="noopener noreferrer" className="underline ml-1">Federvolley</a>
          </p>
          <p className="text-xs mt-1 text-gray-500">
            Ultimo aggiornamento del feed: {lastUpdate ?? 'non disponibile'}
          </p>
          <p className="text-xs mt-2 text-gray-500">
            <a href={`${import.meta.env.BASE_URL}privacy.html`} className="underline">Informativa privacy</a> • <a href="mailto:info@volleycloud.it" className="underline">info@volleycloud.it</a>
          </p>
        </div>
      </footer>
    </div>
    </TeamPageContext.Provider>
    </FollowedMatchesContext.Provider>
    </ForecastContext.Provider>
  );
}
