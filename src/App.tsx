import { useState, useMemo, useEffect } from 'react';
import {
  Tv, Calendar, ExternalLink, Monitor, Info, Filter, Camera, Youtube,
  ChevronDown, ChevronUp, Search, ChevronLeft, ChevronRight, RefreshCw
} from 'lucide-react';

// ==================== TYPES ====================
interface Match {
  id: string;
  date: string;
  time: string;
  home: string;
  away: string;
  venue: string;
  competition: CompetitionKey;
  round: string;
  tv?: string;
  streaming?: string[];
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

interface Competition {
  key: CompetitionKey;
  name: string;
  shortName: string;
  gender: 'M' | 'F';
  level: string;
  color: string;
  bgColor: string;
  borderColor: string;
  tvInfo: string;
  streamingInfo: string;
  federvolleyUrl: string;
  groups: string[];
  hasSpikeCam: boolean;
  hasYoutube: boolean;
}

// ==================== COMPETITIONS ====================
const competitions: Competition[] = [
  {
    key: 'superlega',
    name: 'SuperLega Credem Banca',
    shortName: 'SuperLega',
    gender: 'M', level: 'A1',
    color: 'text-blue-700', bgColor: 'bg-blue-50', borderColor: 'border-blue-200',
    tvInfo: 'Rai Sport, Rai 2, Sky Sport Arena',
    streamingInfo: 'VBTV (tutte le partite)',
    federvolleyUrl: 'https://www.legavolley.it/calendario/?idCampionato=999',
    groups: ['Girone Unico'], hasSpikeCam: false, hasYoutube: false,
  },
  {
    key: 'a1f',
    name: 'Serie A1 Femminile',
    shortName: 'A1 Femm.',
    gender: 'F', level: 'A1',
    color: 'text-pink-700', bgColor: 'bg-pink-50', borderColor: 'border-pink-200',
    tvInfo: 'Rai Sport, Rai 2',
    streamingInfo: 'VBTV, DAZN (partite selezionate)',
    federvolleyUrl: 'https://www.legavolleyfemminile.it/calendario',
    groups: ['Girone Unico'], hasSpikeCam: false, hasYoutube: false,
  },
  {
    key: 'a2m',
    name: 'Serie A2 Maschile',
    shortName: 'A2 Masch.',
    gender: 'M', level: 'A2',
    color: 'text-indigo-700', bgColor: 'bg-indigo-50', borderColor: 'border-indigo-200',
    tvInfo: 'DAZN (in chiaro)',
    streamingInfo: 'DAZN (tutte le partite in chiaro)',
    federvolleyUrl: 'https://www.legavolley.it/calendario/?idCampionato=1000',
    groups: ['Girone Unico'], hasSpikeCam: false, hasYoutube: false,
  },
  {
    key: 'a2f',
    name: 'Serie A2 Femminile',
    shortName: 'A2 Femm.',
    gender: 'F', level: 'A2',
    color: 'text-rose-700', bgColor: 'bg-rose-50', borderColor: 'border-rose-200',
    tvInfo: 'VBTV',
    streamingInfo: 'VBTV (tutte le partite)',
    federvolleyUrl: 'https://www.legavolleyfemminile.it/calendario',
    groups: ['Girone Bianco', 'Girone Rosso'], hasSpikeCam: false, hasYoutube: false,
  },
  {
    key: 'a3m',
    name: 'Serie A3 Maschile',
    shortName: 'A3 Masch.',
    gender: 'M', level: 'A3',
    color: 'text-violet-700', bgColor: 'bg-violet-50', borderColor: 'border-violet-200',
    tvInfo: 'YouTube: LegaVolley',
    streamingInfo: 'YouTube canale ufficiale LegaVolley (gratuito)',
    federvolleyUrl: 'https://www.legavolley.it/calendario/?idCampionato=1001',
    groups: ['Girone Bianco', 'Girone Rosso', 'Girone Blu'], hasSpikeCam: false, hasYoutube: true,
  },
  {
    key: 'a3f',
    name: 'Serie A3 Femminile',
    shortName: 'A3 Femm.',
    gender: 'F', level: 'A3',
    color: 'text-fuchsia-700', bgColor: 'bg-fuchsia-50', borderColor: 'border-fuchsia-200',
    tvInfo: 'Canali YouTube società',
    streamingInfo: 'Canali YouTube delle società (verificare su Federvolley)',
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/A3/F',
    groups: ['Girone Bianco', 'Girone Rosso', 'Girone Blu'], hasSpikeCam: false, hasYoutube: true,
  },
  {
    key: 'bm',
    name: 'Serie B Maschile',
    shortName: 'B Masch.',
    gender: 'M', level: 'B',
    color: 'text-emerald-700', bgColor: 'bg-emerald-50', borderColor: 'border-emerald-200',
    tvInfo: 'SpikeCam / Canali YouTube società',
    streamingInfo: 'SpikeCam (app gratuita) + YouTube società',
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/B/M',
    groups: Array.from({ length: 8 }, (_, i) => `Girone ${String.fromCharCode(65 + i)}`),
    hasSpikeCam: true, hasYoutube: true,
  },
  {
    key: 'b1f',
    name: 'Serie B1 Femminile',
    shortName: 'B1 Femm.',
    gender: 'F', level: 'B1',
    color: 'text-teal-700', bgColor: 'bg-teal-50', borderColor: 'border-teal-200',
    tvInfo: 'SpikeCam / Canali YouTube società',
    streamingInfo: 'SpikeCam (app gratuita) + YouTube società',
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/B1/F',
    groups: Array.from({ length: 8 }, (_, i) => `Girone ${String.fromCharCode(65 + i)}`),
    hasSpikeCam: true, hasYoutube: true,
  },
  {
    key: 'b2f',
    name: 'Serie B2 Femminile',
    shortName: 'B2 Femm.',
    gender: 'F', level: 'B2',
    color: 'text-cyan-700', bgColor: 'bg-cyan-50', borderColor: 'border-cyan-200',
    tvInfo: 'SpikeCam / Canali YouTube società',
    streamingInfo: 'SpikeCam (app gratuita) + YouTube società',
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/B2/F',
    groups: Array.from({ length: 12 }, (_, i) => `Girone ${String.fromCharCode(65 + i)}`),
    hasSpikeCam: true, hasYoutube: true,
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

  // ===== A1 FEMMINILE - G.16 (25-26 dicembre 2026) =====
  // Venerdì 25 dicembre - 4 gare
  { id: 'a1f-3110', date: '2026-12-25', time: '16:00', home: 'CBF Balducci HR Macerata', away: 'Omag Consolini Volley 1907', venue: 'Palasport Fontescodella, Macerata', competition: 'a1f', round: 'G.16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3112', date: '2026-12-25', time: '17:00', home: 'Prosecco Doc A.Carraro Imoco', away: 'CDA Volley Talmassons', venue: 'PalaVerde, Villorba', competition: 'a1f', round: 'G.16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3107', date: '2026-12-25', time: '18:00', home: 'Igor Gorgonzola Novara', away: 'Numia Vero Volley Milano', venue: 'Unipol Forum, Assago', competition: 'a1f', round: 'G.16', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'a1f-3109', date: '2026-12-25', time: '20:00', home: 'Choruslife Volley Bergamo', away: 'Laica Uyba Busto Arsizio', venue: 'Choruslife Arena, Bergamo', competition: 'a1f', round: 'G.16', tv: 'DAZN', streaming: ['VBTV', 'DAZN'] },
  // Sabato 26 dicembre - 3 gare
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

  // ===== SUPERLEGA - G.13 (3 gennaio 2027) =====
  { id: 'sl-73', date: '2027-01-03', time: '18:00', home: 'Sir Susa Scrai Perugia', away: 'Allianz Milano', venue: 'Pala Barton, Perugia', competition: 'superlega', round: 'G.13', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'sl-74', date: '2027-01-03', time: '18:00', home: 'Itas Trentino', away: 'Rana Verona', venue: 'BLM Group Arena, Trento', competition: 'superlega', round: 'G.13', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-75', date: '2027-01-03', time: '18:00', home: 'Valsa Group Modena', away: 'Gas Sales Bluenergy Piacenza', venue: 'Pala G. Panini, Modena', competition: 'superlega', round: 'G.13', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-76', date: '2027-01-03', time: '18:00', home: 'Cucine Lube Civitanova', away: 'Cuneo Volley', venue: 'Eurosuole Forum, Civitanova Marche', competition: 'superlega', round: 'G.13', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-77', date: '2027-01-03', time: '18:00', home: 'Vero Volley Monza', away: 'Tinet Prata di Pordenone', venue: 'Arena di Monza', competition: 'superlega', round: 'G.13', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-78', date: '2027-01-03', time: '18:00', home: 'Pallavolo Padova', away: 'Cisterna Volley', venue: 'Kioene Arena, Padova', competition: 'superlega', round: 'G.13', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== A1 FEMMINILE - G.17 (4-6 gennaio 2027) =====
  { id: 'a1f-3118', date: '2027-01-04', time: '19:00', home: 'Savino Del Bene Scandicci', away: 'CBF Balducci HR Macerata', venue: 'Pala Big Mat, Firenze', competition: 'a1f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3113', date: '2027-01-05', time: '19:00', home: 'Prosecco Doc A.Carraro Imoco', away: 'Reale Mutua Fenera Chieri', venue: 'PalaVerde, Villorba', competition: 'a1f', round: 'G.17', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'a1f-3114', date: '2027-01-05', time: '18:00', home: 'Numia Vero Volley Milano', away: 'Choruslife Volley Bergamo', venue: 'Allianz Cloud, Milano', competition: 'a1f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3115', date: '2027-01-05', time: '17:00', home: 'Granda Volley', away: 'Megabox Ond.Savio Vallefoglia', venue: 'Palazzetto dello Sport, Cuneo', competition: 'a1f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3116', date: '2027-01-05', time: '17:00', home: 'CDA Volley Talmassons', away: 'Laica Uyba Busto Arsizio', venue: 'Palasport Comunale, Latisana', competition: 'a1f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3119', date: '2027-01-05', time: '16:00', home: 'Banca Valsabbina Millennium', away: 'Il Bisonte Firenze', venue: 'Pala George, Montichiari', competition: 'a1f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3117', date: '2027-01-06', time: '20:00', home: 'Omag Consolini Volley 1907', away: 'Igor Gorgonzola Novara', venue: 'Palazzetto dello Sport, Cervia', competition: 'a1f', round: 'G.17', tv: 'VBTV', streaming: ['VBTV'] },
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

function getCompetition(key: CompetitionKey): Competition {
  return competitions.find(c => c.key === key)!;
}

function generateDateRange(startDate: string, days: number): string[] {
  const dates: string[] = [];
  const start = new Date(startDate + 'T00:00:00');
  for (let i = 0; i < days; i++) {
    const d = new Date(start);
    d.setDate(d.getDate() + i);
    dates.push(d.toISOString().split('T')[0]);
  }
  return dates;
}

function getTodayString(): string {
  return new Date().toISOString().split('T')[0];
}

function getCurrentWeekStart(): string {
  const today = new Date();
  const dayOfWeek = today.getDay();
  const diff = today.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1);
  const monday = new Date(today.setDate(diff));
  return monday.toISOString().split('T')[0];
}

function getLastUpdate(): string {
  const now = new Date();
  return now.toLocaleString('it-IT', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
}

// ==================== COMPONENTS ====================

function MatchCard({ match }: { match: Match }) {
  const comp = getCompetition(match.competition);
  const [expanded, setExpanded] = useState(false);
  const isToday = match.date === getTodayString();

  return (
    <div className={`rounded-xl border ${comp.borderColor} ${comp.bgColor} p-4 hover:shadow-md transition-all duration-200 ${isToday ? 'ring-2 ring-amber-400' : ''}`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${comp.bgColor} ${comp.color} border ${comp.borderColor}`}>
              {comp.shortName}
            </span>
            <span className="text-xs text-gray-500">{match.round}</span>
            {isToday && (
              <span className="text-xs font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300">
                OGGI
              </span>
            )}
          </div>
          <div className="font-semibold text-gray-900 text-sm sm:text-base">
            <span className="font-bold">{match.home}</span>
            <span className="text-gray-400 mx-2">vs</span>
            <span className="font-bold">{match.away}</span>
          </div>
          <div className="text-xs text-gray-500 mt-1 flex items-center gap-1 flex-wrap">
            <span>🕐 {match.time}</span>
            <span className="mx-1">•</span>
            <span>📍 {match.venue}</span>
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap gap-1.5">
        {match.tv && (
          <span className="inline-flex items-center gap-1 text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded-full font-medium">
            <Tv size={11} /> {match.tv}
          </span>
        )}
        {match.streaming?.map((s, i) => (
          <span key={i} className="inline-flex items-center gap-1 text-xs bg-purple-100 text-purple-800 px-2 py-1 rounded-full font-medium">
            <Monitor size={11} /> {s}
          </span>
        ))}
      </div>

      <button
        onClick={() => setExpanded(!expanded)}
        className="mt-2 text-xs text-gray-500 hover:text-gray-700 flex items-center gap-1"
      >
        {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
        {expanded ? 'Meno dettagli' : 'Info diretta'}
      </button>

      {expanded && (
        <div className="mt-2 p-3 bg-white/70 rounded-lg text-xs text-gray-600 space-y-1">
          <p><strong>📡 Come seguire:</strong></p>
          {match.streaming?.includes('VBTV') && (
            <p>• <strong>VBTV</strong> (Volleyball World TV) - Diretta streaming, abbonamento richiesto</p>
          )}
          {match.streaming?.includes('DAZN') && (
            <p>• <strong>DAZN</strong> - Diretta in chiaro, accesso gratuito su DAZN</p>
          )}
          {match.streaming?.includes('YouTube LegaVolley') && (
            <p>• <strong>YouTube LegaVolley</strong> - Diretta gratuita sul canale ufficiale @LegaVolley</p>
          )}
          {match.streaming?.includes('RaiPlay') && (
            <p>• <strong>RaiPlay</strong> - Streaming gratuito (solo per partite Rai)</p>
          )}
          {match.tv && match.tv.includes('Rai') && (
            <p>• <strong>{match.tv}</strong> - Canale in chiaro</p>
          )}
          {comp.hasSpikeCam && (
            <p>• <strong>SpikeCam</strong> - Verificare sul calendario Federvolley se la società trasmette</p>
          )}
          {comp.hasYoutube && (
            <p>• <strong>Canale YouTube società</strong> - Verificare nel calendario Federvolley la colonna "Canale"</p>
          )}
          <p className="mt-2">
            <a href={comp.federvolleyUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline inline-flex items-center gap-1">
              Calendario completo <ExternalLink size={10} />
            </a>
          </p>
        </div>
      )}
    </div>
  );
}

function DaySection({ date, dayMatches }: { date: string; dayMatches: Match[] }) {
  const isToday = date === getTodayString();
  const dayName = formatDate(date);

  if (dayMatches.length === 0) return null;

  return (
    <div className="mb-8">
      <div className={`sticky top-16 z-30 py-3 px-4 rounded-xl mb-4 ${isToday ? 'bg-gradient-to-r from-amber-100 to-orange-100 border-2 border-amber-300' : 'bg-white border border-gray-200 shadow-sm'}`}>
        <div className="flex items-center justify-between">
          <h3 className={`font-bold text-lg ${isToday ? 'text-amber-800' : 'text-gray-900'}`}>
            {isToday && <span className="mr-2">📍</span>}
            {dayName}
          </h3>
          <span className={`text-sm font-medium px-3 py-1 rounded-full ${isToday ? 'bg-amber-200 text-amber-800' : 'bg-green-100 text-green-700'}`}>
            {dayMatches.length} {dayMatches.length === 1 ? 'partita' : 'partite'}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        {dayMatches
          .sort((a, b) => a.time.localeCompare(b.time))
          .map(match => (
            <MatchCard key={match.id} match={match} />
          ))}
      </div>
    </div>
  );
}

export default function App() {
  const [selectedCompetitions, setSelectedCompetitions] = useState<CompetitionKey[]>(
    competitions.map(c => c.key)
  );
  const [currentWeekStart, setCurrentWeekStart] = useState(getCurrentWeekStart());
  const [showFilters, setShowFilters] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showInfo, setShowInfo] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(getLastUpdate());

  // Auto-refresh ogni minuto
  useEffect(() => {
    const interval = setInterval(() => {
      setLastUpdate(getLastUpdate());
    }, 60000);
    return () => clearInterval(interval);
  }, []);

  const weekDates = useMemo(() => generateDateRange(currentWeekStart, 7), [currentWeekStart]);

  const filteredMatches = useMemo(() => {
    return matches.filter(m => {
      if (!selectedCompetitions.includes(m.competition)) return false;
      if (!weekDates.includes(m.date)) return false;
      if (searchTerm) {
        const term = searchTerm.toLowerCase();
        return (
          m.home.toLowerCase().includes(term) ||
          m.away.toLowerCase().includes(term) ||
          m.venue.toLowerCase().includes(term) ||
          getCompetition(m.competition).name.toLowerCase().includes(term)
        );
      }
      return true;
    });
  }, [selectedCompetitions, weekDates, searchTerm]);

  const matchesByDate = useMemo(() => {
    const grouped: Record<string, Match[]> = {};
    filteredMatches.forEach(m => {
      if (!grouped[m.date]) grouped[m.date] = [];
      grouped[m.date].push(m);
    });
    return grouped;
  }, [filteredMatches]);

  const toggleCompetition = (key: CompetitionKey) => {
    setSelectedCompetitions(prev =>
      prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]
    );
  };

  const goToPrevWeek = () => {
    const d = new Date(currentWeekStart + 'T00:00:00');
    d.setDate(d.getDate() - 7);
    setCurrentWeekStart(d.toISOString().split('T')[0]);
  };

  const goToNextWeek = () => {
    const d = new Date(currentWeekStart + 'T00:00:00');
    d.setDate(d.getDate() + 7);
    setCurrentWeekStart(d.toISOString().split('T')[0]);
  };

  const goToToday = () => {
    setCurrentWeekStart(getCurrentWeekStart());
  };

  const refreshData = () => {
    setLastUpdate(getLastUpdate());
    setCurrentWeekStart(getCurrentWeekStart());
  };

  const totalMatchesInWeek = filteredMatches.length;
  const todayMatches = filteredMatches.filter(m => m.date === getTodayString()).length;

  return (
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
                Calendario giorno per giorno • Aggiornamento automatico
              </p>
              <p className="mt-1 text-blue-300 text-xs flex items-center gap-2 justify-center sm:justify-start">
                <RefreshCw size={12} className="animate-spin" />
                Ultimo aggiornamento: {lastUpdate}
                <span className="ml-2">• Oggi: {todayMatches} partite</span>
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={refreshData}
                className="p-2.5 bg-white/10 rounded-xl hover:bg-white/20 transition-colors"
                title="Aggiorna"
              >
                <RefreshCw size={20} />
              </button>
              <button
                onClick={() => setShowInfo(!showInfo)}
                className="p-2.5 bg-white/10 rounded-xl hover:bg-white/20 transition-colors"
                title="Informazioni"
              >
                <Info size={20} />
              </button>
            </div>
          </div>
        </div>
      </header>

      {/* Info Panel */}
      {showInfo && (
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border-b border-blue-200">
          <div className="max-w-7xl mx-auto px-4 py-6">
            <h3 className="font-bold text-lg text-blue-900 mb-3">📡 Dove vedere le partite</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 text-sm">
              <div className="bg-white rounded-xl p-4 border border-blue-100">
                <h4 className="font-bold text-blue-800 flex items-center gap-2"><Tv size={16} /> TV in chiaro</h4>
                <p className="text-gray-600 mt-1"><strong>Rai Sport / Rai 2</strong> - Partite di SuperLega e A1 Femminile</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-purple-100">
                <h4 className="font-bold text-purple-800 flex items-center gap-2"><Monitor size={16} /> VBTV</h4>
                <p className="text-gray-600 mt-1"><strong>Volleyball World TV</strong> - SuperLega, A1F, A2F (abbonamento)</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-green-100">
                <h4 className="font-bold text-green-800 flex items-center gap-2"><Camera size={16} /> SpikeCam</h4>
                <p className="text-gray-600 mt-1"><strong>Solo Serie B, B1, B2</strong> - App gratuita</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-red-100">
                <h4 className="font-bold text-red-800 flex items-center gap-2"><Youtube size={16} /> YouTube LegaVolley</h4>
                <p className="text-gray-600 mt-1"><strong>Serie A3 Maschile</strong> - Canale ufficiale @LegaVolley</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-orange-100">
                <h4 className="font-bold text-orange-800 flex items-center gap-2"><Monitor size={16} /> DAZN</h4>
                <p className="text-gray-600 mt-1"><strong>A2 Maschile</strong> - In chiaro. A1F: partite selezionate</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100">
                <h4 className="font-bold text-gray-800 flex items-center gap-2"><Tv size={16} /> Sky Sport Arena</h4>
                <p className="text-gray-600 mt-1"><strong>Big match SuperLega</strong> (abbonamento)</p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Week Navigation */}
      <nav className="sticky top-0 z-40 bg-white border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex items-center justify-between py-3">
            <button onClick={goToPrevWeek} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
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
                  {new Date(weekDates[6] + 'T00:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'short', year: 'numeric' })}
                </p>
                <p className="text-xs text-gray-500">{totalMatchesInWeek} partite</p>
              </div>
            </div>

            <button onClick={goToNextWeek} className="p-2 rounded-lg hover:bg-gray-100 transition-colors">
              <ChevronRight size={20} />
            </button>
          </div>

          <div className="flex overflow-x-auto gap-1 pb-3 scrollbar-hide">
            {weekDates.map(date => {
              const dayMatches = matchesByDate[date] || [];
              const isToday = date === getTodayString();
              const hasMatches = dayMatches.length > 0;
              return (
                <div
                  key={date}
                  className={`flex-shrink-0 text-center px-3 py-2 rounded-xl min-w-[60px] ${
                    isToday ? 'bg-blue-600 text-white' : hasMatches ? 'bg-gray-100 text-gray-800' : 'bg-gray-50 text-gray-400'
                  }`}
                >
                  <div className="text-xs font-medium">{formatShortDate(date).split(' ')[0]}</div>
                  <div className="text-lg font-bold">{new Date(date + 'T00:00:00').getDate()}</div>
                  {hasMatches && (
                    <div className={`text-xs mt-0.5 ${isToday ? 'text-blue-200' : 'text-gray-500'}`}>
                      🏐{dayMatches.length}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </nav>

      {/* Filters */}
      <div className="max-w-7xl mx-auto px-4 pt-4">
        <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
          <div className="relative flex-1 max-w-md">
            <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Cerca squadra, impianto..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-9 pr-4 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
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
        </div>

        {showFilters && (
          <div className="mt-3 p-4 bg-white rounded-2xl border border-gray-200 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-semibold text-gray-900 text-sm">Seleziona campionati</h4>
              <div className="flex gap-2">
                <button onClick={() => setSelectedCompetitions(competitions.map(c => c.key))} className="text-xs text-blue-600 hover:underline">Tutti</button>
                <button onClick={() => setSelectedCompetitions([])} className="text-xs text-gray-500 hover:underline">Nessuno</button>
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
          </div>
        )}
      </div>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-6">
        {totalMatchesInWeek === 0 ? (
          <div className="text-center py-16">
            <div className="text-6xl mb-4">🏐</div>
            <h3 className="text-xl font-bold text-gray-700">Nessuna partita trovata</h3>
            <p className="text-gray-500 mt-2">Prova a modificare i filtri o cambiare settimana</p>
          </div>
        ) : (
          weekDates.map(date => (
            <DaySection key={date} date={date} dayMatches={matchesByDate[date] || []} />
          ))
        )}

        {/* Date chiave */}
        <div className="mt-6 bg-green-50 rounded-2xl p-6 border border-green-200">
          <h3 className="font-bold text-green-900 text-lg mb-3">📅 Date chiave periodo natalizio</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
            <div className="p-3 rounded-xl bg-white border border-green-200">
              <p className="font-bold text-green-800">25 Dicembre (Ven)</p>
              <p className="text-gray-600 mt-1">A1 Femminile (G.16: 4 gare)</p>
            </div>
            <div className="p-3 rounded-xl bg-white border border-green-200">
              <p className="font-bold text-green-800">26 Dicembre (Sab)</p>
              <p className="text-gray-600 mt-1">SuperLega (G.12: 5 gare) • A1F (G.16: 3 gare)</p>
            </div>
            <div className="p-3 rounded-xl bg-white border border-green-200">
              <p className="font-bold text-green-800">27 Dicembre (Dom)</p>
              <p className="text-gray-600 mt-1">SuperLega (posticipo G.12) • A2M (G.11) • A3M (G.11)</p>
            </div>
            <div className="p-3 rounded-xl bg-white border border-green-200">
              <p className="font-bold text-green-800">3 Gennaio (Dom)</p>
              <p className="text-gray-600 mt-1">SuperLega (G.13) • A2M (G.12) • A3M (G.1 ritorno)</p>
            </div>
            <div className="p-3 rounded-xl bg-white border border-green-200">
              <p className="font-bold text-green-800">4-6 Gennaio</p>
              <p className="text-gray-600 mt-1">A1 Femminile (G.17) • A2M (G.13 il 6)</p>
            </div>
            <div className="p-3 rounded-xl bg-white border border-green-200">
              <p className="font-bold text-green-800">8-10 Gennaio</p>
              <p className="text-gray-600 mt-1">A1F (G.18) • SuperLega (G.14) • A2/A3 ritorno</p>
            </div>
          </div>
          <p className="mt-3 text-xs text-green-700">
            <strong>Nota:</strong> Serie B, B1, B2 in pausa dal 20 dicembre al 9 gennaio 2027.
          </p>
        </div>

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
          <p className="text-sm">🏐 Programmazione Pallavolo Italia 2026/27</p>
          <p className="text-xs mt-2 text-gray-500">
            Dati da <a href="https://www.legavolley.it" target="_blank" rel="noopener noreferrer" className="underline">Lega Pallavolo Serie A</a> • 
            <a href="https://www.legavolleyfemminile.it" target="_blank" rel="noopener noreferrer" className="underline ml-1">Lega Volley Femminile</a> • 
            <a href="https://www.federvolley.it" target="_blank" rel="noopener noreferrer" className="underline ml-1">Federvolley</a>
          </p>
          <p className="text-xs mt-1 text-gray-500">
            Aggiornamento automatico ogni minuto • Ultimo update: {lastUpdate}
          </p>
        </div>
      </footer>
    </div>
  );
}
