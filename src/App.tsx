import { useState, useMemo } from 'react';
import {
  Tv, Calendar, ExternalLink, Monitor, Info, Filter, Camera, Youtube,
  ChevronDown, ChevronUp, Search, ChevronLeft, ChevronRight, Pause, Play
} from 'lucide-react';

// ==================== TYPES ====================
interface Match {
  id: string;
  date: string; // YYYY-MM-DD
  time: string;
  home: string;
  away: string;
  venue: string;
  competition: CompetitionKey;
  round: string;
  tv?: string;
  streaming?: string[];
  spikeCam?: boolean;
  youtubeChannel?: boolean;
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
  // Pausa natalizia
  lastMatchBeforeXmas?: string;
  resumeDate?: string;
  resumeNote?: string;
}

// ==================== DATA ====================
const competitions: Competition[] = [
  {
    key: 'superlega',
    name: 'SuperLega Credem Banca',
    shortName: 'SuperLega',
    gender: 'M',
    level: 'A1',
    color: 'text-blue-700',
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-200',
    tvInfo: 'Rai Sport, Rai 2, Sky Sport Arena',
    streamingInfo: 'VBTV (tutte le partite)',
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/A1/M/U',
    groups: ['Girone Unico'],
    hasSpikeCam: false,
    hasYoutube: false,
    lastMatchBeforeXmas: '2026-12-26',
    resumeDate: '2027-01-01',
    resumeNote: 'G.13 il 1-2 gennaio 2027',
  },
  {
    key: 'a1f',
    name: 'Serie A1 Femminile',
    shortName: 'A1 Femm.',
    gender: 'F',
    level: 'A1',
    color: 'text-pink-700',
    bgColor: 'bg-pink-50',
    borderColor: 'border-pink-200',
    tvInfo: 'Rai Sport, Rai 2',
    streamingInfo: 'VBTV, DAZN (partite selezionate)',
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/A1/F/U',
    groups: ['Girone Unico'],
    hasSpikeCam: false,
    hasYoutube: false,
    lastMatchBeforeXmas: '2026-12-26',
    resumeDate: '2027-01-04',
    resumeNote: 'G.17 il 4-6 gennaio 2027',
  },
  {
    key: 'a2m',
    name: 'Serie A2 Maschile',
    shortName: 'A2 Masch.',
    gender: 'M',
    level: 'A2',
    color: 'text-indigo-700',
    bgColor: 'bg-indigo-50',
    borderColor: 'border-indigo-200',
    tvInfo: 'Non in TV nazionale',
    streamingInfo: 'VBTV (tutte le partite)',
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/A2/M',
    groups: ['Girone Bianco', 'Girone Rosso'],
    hasSpikeCam: true,
    hasYoutube: true,
    lastMatchBeforeXmas: '2026-12-20',
    resumeDate: '2027-01-10',
    resumeNote: 'Inizio girone di ritorno il 10 gennaio 2027',
  },
  {
    key: 'a2f',
    name: 'Serie A2 Femminile',
    shortName: 'A2 Femm.',
    gender: 'F',
    level: 'A2',
    color: 'text-rose-700',
    bgColor: 'bg-rose-50',
    borderColor: 'border-rose-200',
    tvInfo: 'Non in TV nazionale',
    streamingInfo: 'VBTV (tutte le partite)',
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/A2/F',
    groups: ['Girone Bianco', 'Girone Rosso'],
    hasSpikeCam: true,
    hasYoutube: true,
    lastMatchBeforeXmas: '2026-12-20',
    resumeDate: '2027-01-10',
    resumeNote: 'Inizio girone di ritorno il 10 gennaio 2027',
  },
  {
    key: 'a3m',
    name: 'Serie A3 Maschile',
    shortName: 'A3 Masch.',
    gender: 'M',
    level: 'A3',
    color: 'text-violet-700',
    bgColor: 'bg-violet-50',
    borderColor: 'border-violet-200',
    tvInfo: 'Non prevista',
    streamingInfo: 'SpikeCam / Canali YouTube società',
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/A3/M',
    groups: ['Girone Bianco', 'Girone Rosso', 'Girone Blu'],
    hasSpikeCam: true,
    hasYoutube: true,
    lastMatchBeforeXmas: '2026-12-20',
    resumeDate: '2027-01-10',
    resumeNote: 'Inizio girone di ritorno il 10 gennaio 2027',
  },
  {
    key: 'a3f',
    name: 'Serie A3 Femminile',
    shortName: 'A3 Femm.',
    gender: 'F',
    level: 'A3',
    color: 'text-fuchsia-700',
    bgColor: 'bg-fuchsia-50',
    borderColor: 'border-fuchsia-200',
    tvInfo: 'Non prevista',
    streamingInfo: 'SpikeCam / Canali YouTube società',
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/A3/F',
    groups: ['Girone Bianco', 'Girone Rosso', 'Girone Blu'],
    hasSpikeCam: true,
    hasYoutube: true,
    lastMatchBeforeXmas: '2026-12-20',
    resumeDate: '2027-01-09',
    resumeNote: 'Ripresa sabato 9 gennaio 2027',
  },
  {
    key: 'bm',
    name: 'Serie B Maschile',
    shortName: 'B Masch.',
    gender: 'M',
    level: 'B',
    color: 'text-emerald-700',
    bgColor: 'bg-emerald-50',
    borderColor: 'border-emerald-200',
    tvInfo: 'Non prevista',
    streamingInfo: 'SpikeCam / Canali YouTube società',
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/B/M',
    groups: Array.from({ length: 8 }, (_, i) => `Girone ${String.fromCharCode(65 + i)}`),
    hasSpikeCam: true,
    hasYoutube: true,
    lastMatchBeforeXmas: '2026-12-20',
    resumeDate: '2027-01-09',
    resumeNote: 'Ripresa sabato 9 gennaio 2027',
  },
  {
    key: 'b1f',
    name: 'Serie B1 Femminile',
    shortName: 'B1 Femm.',
    gender: 'F',
    level: 'B1',
    color: 'text-teal-700',
    bgColor: 'bg-teal-50',
    borderColor: 'border-teal-200',
    tvInfo: 'Non prevista',
    streamingInfo: 'SpikeCam / Canali YouTube società',
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/B1/F',
    groups: Array.from({ length: 8 }, (_, i) => `Girone ${String.fromCharCode(65 + i)}`),
    hasSpikeCam: true,
    hasYoutube: true,
    lastMatchBeforeXmas: '2026-12-20',
    resumeDate: '2027-01-09',
    resumeNote: 'Ripresa sabato 9 gennaio 2027',
  },
  {
    key: 'b2f',
    name: 'Serie B2 Femminile',
    shortName: 'B2 Femm.',
    gender: 'F',
    level: 'B2',
    color: 'text-cyan-700',
    bgColor: 'bg-cyan-50',
    borderColor: 'border-cyan-200',
    tvInfo: 'Non prevista',
    streamingInfo: 'SpikeCam / Canali YouTube società',
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/B2/F',
    groups: Array.from({ length: 12 }, (_, i) => `Girone ${String.fromCharCode(65 + i)}`),
    hasSpikeCam: true,
    hasYoutube: true,
    lastMatchBeforeXmas: '2026-12-20',
    resumeDate: '2027-01-09',
    resumeNote: 'Ripresa sabato 9 gennaio 2027',
  },
];

// Real match data from Federvolley.it - SUPERLEGA
const matches: Match[] = [
  // ===== SUPERLEGA - Girone Unico - Giornata 12 =====
  { id: 'sl-67', date: '2026-12-25', time: '19:00', home: 'Gas Sales Bluenergy Piacenza', away: 'Itas Trentino', venue: 'PalaBanca, Piacenza', competition: 'superlega', round: 'Giornata 12', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-68', date: '2026-12-25', time: '18:30', home: 'Cucine Lube Civitanova', away: 'Rana Verona', venue: 'Eurosuole Forum, Civitanova Marche', competition: 'superlega', round: 'Giornata 12', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-70', date: '2026-12-25', time: '18:00', home: 'Cisterna Volley', away: 'Sir Susa Scrai Perugia', venue: 'Palasport, Cisterna di Latina', competition: 'superlega', round: 'Giornata 12', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-71', date: '2026-12-25', time: '18:00', home: 'Acqua Sant\'Anna Cuneo', away: 'Valsa Group Modena', venue: 'Palazzetto dello Sport, Cuneo', competition: 'superlega', round: 'Giornata 12', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-72', date: '2026-12-25', time: '17:00', home: 'Tinet Prata di Pordenone', away: 'Pallavolo Padova', venue: 'Palazzetto Crisafulli, Pordenone', competition: 'superlega', round: 'Giornata 12', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-69', date: '2026-12-26', time: '18:00', home: 'Allianz Milano', away: 'Vero Volley Monza', venue: 'Allianz Cloud, Milano', competition: 'superlega', round: 'Giornata 12', tv: 'Rai 2', streaming: ['VBTV', 'RaiPlay'] },

  // ===== SUPERLEGA - Girone Unico - Giornata 13 =====
  { id: 'sl-73', date: '2027-01-01', time: '20:30', home: 'Sir Susa Scrai Perugia', away: 'Allianz Milano', venue: 'Pala Barton, Perugia', competition: 'superlega', round: 'Giornata 13', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'sl-74', date: '2027-01-02', time: '18:30', home: 'Itas Trentino', away: 'Rana Verona', venue: 'BLM Group Arena, Trento', competition: 'superlega', round: 'Giornata 13', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'sl-75', date: '2027-01-02', time: '19:00', home: 'Valsa Group Modena', away: 'Gas Sales Bluenergy Piacenza', venue: 'Pala G. Panini, Modena', competition: 'superlega', round: 'Giornata 13', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-76', date: '2027-01-02', time: '18:00', home: 'Cucine Lube Civitanova', away: 'Acqua Sant\'Anna Cuneo', venue: 'Eurosuole Forum, Civitanova Marche', competition: 'superlega', round: 'Giornata 13', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-77', date: '2027-01-02', time: '18:00', home: 'Vero Volley Monza', away: 'Tinet Prata di Pordenone', venue: 'Arena di Monza', competition: 'superlega', round: 'Giornata 13', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-78', date: '2027-01-02', time: '17:00', home: 'Pallavolo Padova', away: 'Cisterna Volley', venue: 'Kioene Arena, Padova', competition: 'superlega', round: 'Giornata 13', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== SUPERLEGA - Girone Unico - Giornata 14 =====
  { id: 'sl-79', date: '2027-01-09', time: '18:00', home: 'Rana Verona', away: 'Valsa Group Modena', venue: 'PalaOlimpia, Verona', competition: 'superlega', round: 'Giornata 14', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-80', date: '2027-01-09', time: '16:00', home: 'Gas Sales Bluenergy Piacenza', away: 'Cucine Lube Civitanova', venue: 'PalaBanca, Piacenza', competition: 'superlega', round: 'Giornata 14', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'sl-81', date: '2027-01-09', time: '18:00', home: 'Pallavolo Padova', away: 'Itas Trentino', venue: 'Kioene Arena, Padova', competition: 'superlega', round: 'Giornata 14', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-82', date: '2027-01-09', time: '19:00', home: 'Cisterna Volley', away: 'Vero Volley Monza', venue: 'Palasport, Cisterna di Latina', competition: 'superlega', round: 'Giornata 14', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-83', date: '2027-01-09', time: '18:00', home: 'Acqua Sant\'Anna Cuneo', away: 'Allianz Milano', venue: 'Palazzetto dello Sport, Cuneo', competition: 'superlega', round: 'Giornata 14', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'sl-84', date: '2027-01-09', time: '18:00', home: 'Tinet Prata di Pordenone', away: 'Sir Susa Scrai Perugia', venue: 'Palazzetto Crisafulli, Pordenone', competition: 'superlega', round: 'Giornata 14', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== A1 FEMMINILE - Girone Unico - Giornata 16 =====
  { id: 'a1f-3107', date: '2026-12-25', time: '18:00', home: 'Igor Gorgonzola Novara', away: 'Numia Vero Volley Milano', venue: 'Unipol Forum, Assago', competition: 'a1f', round: 'Giornata 16', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'a1f-3109', date: '2026-12-25', time: '20:00', home: 'Choruslife Volley Bergamo', away: 'Laica Uyba Busto Arsizio', venue: 'Choruslife Arena, Bergamo', competition: 'a1f', round: 'Giornata 16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3110', date: '2026-12-25', time: '16:00', home: 'CBF Balducci HR Macerata', away: 'Omag Consolini Volley 1907', venue: 'Palasport Fontescodella, Macerata', competition: 'a1f', round: 'Giornata 16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3112', date: '2026-12-25', time: '17:00', home: 'Prosecco Doc Imoco', away: 'CDA Volley Talmassons', venue: 'PalaVerde, Villorba', competition: 'a1f', round: 'Giornata 16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3106', date: '2026-12-26', time: '18:00', home: 'Reale Mutua Fenera Chieri', away: 'Granda Volley', venue: 'PalaFenera, Chieri', competition: 'a1f', round: 'Giornata 16', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'a1f-3108', date: '2026-12-26', time: '17:00', home: 'Megabox Ond. Savio Vallefoglia', away: 'Banca Valsabbina Millennium', venue: 'PalaMegabox, Pesaro', competition: 'a1f', round: 'Giornata 16', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3111', date: '2026-12-26', time: '15:30', home: 'Il Bisonte Firenze', away: 'Savino Del Bene Scandicci', venue: 'Pala Big Mat, Firenze', competition: 'a1f', round: 'Giornata 16', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== A1 FEMMINILE - Girone Unico - Giornata 17 =====
  { id: 'a1f-3118', date: '2027-01-04', time: '19:00', home: 'Savino Del Bene Scandicci', away: 'CBF Balducci HR Macerata', venue: 'Pala Big Mat, Firenze', competition: 'a1f', round: 'Giornata 17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3113', date: '2027-01-05', time: '19:00', home: 'Prosecco Doc Imoco', away: 'Reale Mutua Fenera Chieri', venue: 'PalaVerde, Villorba', competition: 'a1f', round: 'Giornata 17', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'] },
  { id: 'a1f-3114', date: '2027-01-05', time: '18:00', home: 'Numia Vero Volley Milano', away: 'Choruslife Volley Bergamo', venue: 'Allianz Cloud, Milano', competition: 'a1f', round: 'Giornata 17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3115', date: '2027-01-05', time: '17:00', home: 'Granda Volley', away: 'Megabox Ond. Savio Vallefoglia', venue: 'Palazzetto dello Sport, Cuneo', competition: 'a1f', round: 'Giornata 17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3116', date: '2027-01-05', time: '17:00', home: 'CDA Volley Talmassons', away: 'Laica Uyba Busto Arsizio', venue: 'Palasport Comunale, Latisana', competition: 'a1f', round: 'Giornata 17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3119', date: '2027-01-05', time: '16:00', home: 'Banca Valsabbina Millennium', away: 'Il Bisonte Firenze', venue: 'Pala George, Montichiari', competition: 'a1f', round: 'Giornata 17', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3117', date: '2027-01-06', time: '20:00', home: 'Omag Consolini Volley 1907', away: 'Igor Gorgonzola Novara', venue: 'Palazzetto dello Sport, Cervia', competition: 'a1f', round: 'Giornata 17', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== A1 FEMMINILE - Giornata 14 (recupero) =====
  { id: 'a1f-3097', date: '2027-01-19', time: '18:30', home: 'Granda Volley', away: 'Prosecco Doc Imoco', venue: 'Palazzetto dello Sport, Cuneo', competition: 'a1f', round: 'Giornata 14 (recupero)', tv: 'VBTV', streaming: ['VBTV'] },

  // ===== A1 FEMMINILE - Giornata 18 =====
  { id: 'a1f-3124', date: '2027-01-08', time: '18:00', home: 'Il Bisonte Firenze', away: 'Granda Volley', venue: 'Pala Big Mat, Firenze', competition: 'a1f', round: 'Giornata 18', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3120', date: '2027-01-09', time: '15:00', home: 'Reale Mutua Fenera Chieri', away: 'CDA Volley Talmassons', venue: 'PalaFenera, Chieri', competition: 'a1f', round: 'Giornata 18', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3121', date: '2027-01-09', time: '18:00', home: 'Laica Uyba Busto Arsizio', away: 'Numia Vero Volley Milano', venue: 'Hype Forum Biella', competition: 'a1f', round: 'Giornata 18', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3122', date: '2027-01-09', time: '17:00', home: 'Megabox Ond. Savio Vallefoglia', away: 'Prosecco Doc Imoco', venue: 'Vitrifrigo Arena, Pesaro', competition: 'a1f', round: 'Giornata 18', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3123', date: '2027-01-09', time: '17:00', home: 'Choruslife Volley Bergamo', away: 'Omag Consolini Volley 1907', venue: 'PalaFacchetti, Treviglio', competition: 'a1f', round: 'Giornata 18', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3125', date: '2027-01-09', time: '16:00', home: 'CBF Balducci HR Macerata', away: 'Banca Valsabbina Millennium', venue: 'Palasport Fontescodella, Macerata', competition: 'a1f', round: 'Giornata 18', tv: 'VBTV', streaming: ['VBTV'] },
  { id: 'a1f-3126', date: '2027-01-09', time: '16:00', home: 'Igor Gorgonzola Novara', away: 'Savino Del Bene Scandicci', venue: 'Pala Igor, Novara', competition: 'a1f', round: 'Giornata 18', tv: 'VBTV', streaming: ['VBTV'] },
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

function formatResumeDate(dateStr: string): string {
  const date = new Date(dateStr + 'T00:00:00');
  const days = ['domenica', 'lunedì', 'martedì', 'mercoledì', 'giovedì', 'venerdì', 'sabato'];
  const months = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
  return `${days[date.getDay()]} ${date.getDate()} ${months[date.getMonth()]}`;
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

// ==================== COMPONENTS ====================

function MatchCard({ match }: { match: Match }) {
  const comp = getCompetition(match.competition);
  const [expanded, setExpanded] = useState(false);

  return (
    <div className={`rounded-xl border ${comp.borderColor} ${comp.bgColor} p-4 hover:shadow-md transition-all duration-200`}>
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-2 flex-wrap">
            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${comp.bgColor} ${comp.color} border ${comp.borderColor}`}>
              {comp.shortName}
            </span>
            <span className="text-xs text-gray-500">{match.round}</span>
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

      {/* Viewing info */}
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

      {/* Expand for more info */}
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
          {match.streaming?.includes('RaiPlay') && (
            <p>• <strong>RaiPlay</strong> - Streaming gratuito (solo per partite Rai)</p>
          )}
          {match.tv && match.tv.includes('Rai') && (
            <p>• <strong>{match.tv}</strong> - Canale in chiaro</p>
          )}
          <p className="mt-2">
            <a href={comp.federvolleyUrl} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline inline-flex items-center gap-1">
              Calendario completo su Federvolley <ExternalLink size={10} />
            </a>
          </p>
        </div>
      )}
    </div>
  );
}

function PauseCard({ comp }: { comp: Competition }) {
  return (
    <div className={`rounded-xl border ${comp.borderColor} ${comp.bgColor} p-4 opacity-80`}>
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-amber-100 flex items-center justify-center">
          <Pause size={18} className="text-amber-600" />
        </div>
        <div className="flex-1">
          <div className="flex items-center gap-2 mb-1">
            <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${comp.bgColor} ${comp.color} border ${comp.borderColor}`}>
              {comp.shortName}
            </span>
          </div>
          <p className="text-sm text-gray-700 font-medium">⏸ Pausa natalizia</p>
          <p className="text-xs text-gray-500 mt-0.5">
            ▶ Ripresa: <strong>{formatResumeDate(comp.resumeDate!)}</strong>
          </p>
          {comp.resumeNote && (
            <p className="text-xs text-gray-500">{comp.resumeNote}</p>
          )}
          <a
            href={comp.federvolleyUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-xs text-blue-600 hover:underline inline-flex items-center gap-1 mt-1"
          >
            Vedi calendario <ExternalLink size={10} />
          </a>
        </div>
      </div>
    </div>
  );
}

function DaySection({ date, dayMatches, pausedCompetitions }: {
  date: string;
  dayMatches: Match[];
  pausedCompetitions: Competition[];
}) {
  const isToday = date === new Date().toISOString().split('T')[0];
  const dayName = formatDate(date);
  const totalItems = dayMatches.length + pausedCompetitions.length;

  if (totalItems === 0) return null;

  return (
    <div className="mb-8">
      <div className={`sticky top-16 z-30 py-3 px-4 rounded-xl mb-4 ${isToday ? 'bg-gradient-to-r from-amber-100 to-orange-100 border-2 border-amber-300' : 'bg-white border border-gray-200 shadow-sm'}`}>
        <div className="flex items-center justify-between">
          <h3 className={`font-bold text-lg ${isToday ? 'text-amber-800' : 'text-gray-900'}`}>
            {isToday && <span className="mr-2">📍</span>}
            {dayName}
          </h3>
          <div className="flex items-center gap-2">
            {dayMatches.length > 0 && (
              <span className="text-sm font-medium px-3 py-1 rounded-full bg-green-100 text-green-700">
                {dayMatches.length} {dayMatches.length === 1 ? 'partita' : 'partite'}
              </span>
            )}
            {pausedCompetitions.length > 0 && (
              <span className="text-sm font-medium px-3 py-1 rounded-full bg-amber-100 text-amber-700">
                {pausedCompetitions.length} in pausa
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Matches */}
      {dayMatches.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-4">
          {dayMatches
            .sort((a, b) => a.time.localeCompare(b.time))
            .map(match => (
              <MatchCard key={match.id} match={match} />
            ))}
        </div>
      )}

      {/* Paused competitions */}
      {pausedCompetitions.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {pausedCompetitions.map(comp => (
            <PauseCard key={comp.key} comp={comp} />
          ))}
        </div>
      )}
    </div>
  );
}

export default function App() {
  const [selectedCompetitions, setSelectedCompetitions] = useState<CompetitionKey[]>(
    competitions.map(c => c.key)
  );
  const [currentWeekStart, setCurrentWeekStart] = useState('2026-12-22');
  const [showFilters, setShowFilters] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [showInfo, setShowInfo] = useState(false);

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

  // Group matches by date
  const matchesByDate = useMemo(() => {
    const grouped: Record<string, Match[]> = {};
    filteredMatches.forEach(m => {
      if (!grouped[m.date]) grouped[m.date] = [];
      grouped[m.date].push(m);
    });
    return grouped;
  }, [filteredMatches]);

  // For each date, determine which selected competitions are in pause
  const pausedByDate = useMemo(() => {
    const result: Record<string, Competition[]> = {};
    weekDates.forEach(date => {
      const paused: Competition[] = [];
      competitions.forEach(comp => {
        if (!selectedCompetitions.includes(comp.key)) return;
        // Check if this competition has matches on this date
        const hasMatchesOnDate = filteredMatches.some(m => m.date === date && m.competition === comp.key);
        // Check if competition is in pause period
        if (comp.resumeDate && comp.lastMatchBeforeXmas) {
          const lastMatch = new Date(comp.lastMatchBeforeXmas + 'T00:00:00');
          const resume = new Date(comp.resumeDate + 'T00:00:00');
          const currentDate = new Date(date + 'T00:00:00');
          const isPaused = currentDate > lastMatch && currentDate < resume;
          if (isPaused && !hasMatchesOnDate) {
            paused.push(comp);
          }
        }
      });
      result[date] = paused;
    });
    return result;
  }, [weekDates, selectedCompetitions, filteredMatches]);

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
    const today = new Date();
    const monday = new Date(today);
    monday.setDate(today.getDate() - today.getDay() + 1);
    setCurrentWeekStart(monday.toISOString().split('T')[0]);
  };

  const totalMatchesInWeek = filteredMatches.length;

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
                Calendario giorno per giorno • SuperLega, A1, A2, A3, B, B1, B2
              </p>
              <p className="mt-1 text-blue-300 text-xs">
                Dati da <a href="https://www.federvolley.it/campionati/serie-a-b" target="_blank" rel="noopener noreferrer" className="underline hover:text-white">federvolley.it</a>
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setShowInfo(!showInfo)}
                className="p-2.5 bg-white/10 rounded-xl hover:bg-white/20 transition-colors"
                title="Informazioni"
              >
                <Info size={20} />
              </button>
              <a
                href="https://www.federvolley.it/campionati/serie-a-b#home/2026/A1/M/U"
                target="_blank"
                rel="noopener noreferrer"
                className="p-2.5 bg-white/10 rounded-xl hover:bg-white/20 transition-colors"
                title="Federvolley"
              >
                <ExternalLink size={20} />
              </a>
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
                <p className="text-gray-600 mt-1"><strong>Rai Sport / Rai 2</strong> - 2 partite a turno di SuperLega e A1 Femminile, oltre a tutte le gare della Nazionale</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-purple-100">
                <h4 className="font-bold text-purple-800 flex items-center gap-2"><Monitor size={16} /> VBTV</h4>
                <p className="text-gray-600 mt-1"><strong>Volleyball World TV</strong> - Tutte le partite di SuperLega, A1, A2 in diretta streaming (abbonamento)</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-green-100">
                <h4 className="font-bold text-green-800 flex items-center gap-2"><Camera size={16} /> SpikeCam</h4>
                <p className="text-gray-600 mt-1"><strong>SpikeCam</strong> - App gratuita per dirette delle serie minori (A3, B, B1, B2). Disponibile su App Store e Google Play</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-red-100">
                <h4 className="font-bold text-red-800 flex items-center gap-2"><Youtube size={16} /> Canali YouTube</h4>
                <p className="text-gray-600 mt-1">Molte società trasmettono le partite sul proprio canale YouTube. <strong>Verificare nel calendario Federvolley</strong> la colonna "Canale" per ogni partita</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-amber-100">
                <h4 className="font-bold text-amber-800 flex items-center gap-2"><Play size={16} /> SpikeVolley TV</h4>
                <p className="text-gray-600 mt-1">Canale YouTube <strong>@SpikeVolleyTv</strong> che trasmette partite di varie categorie</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100">
                <h4 className="font-bold text-gray-800 flex items-center gap-2"><Tv size={16} /> DAZN / Sky Sport</h4>
                <p className="text-gray-600 mt-1"><strong>DAZN</strong> - Partite A1 Femminile selezionate. <strong>Sky Sport Arena</strong> - Big match SuperLega</p>
              </div>
            </div>
            <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-800">
              <strong>⚠️ Nota importante:</strong> Per verificare se una società trasmette in diretta sul proprio canale YouTube, controllare il calendario su <a href="https://www.federvolley.it/campionati/serie-a-b" target="_blank" rel="noopener noreferrer" className="underline font-medium">federvolley.it</a> - nella scheda "Dettagli" della partita è indicato il canale di trasmissione.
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

          {/* Day pills */}
          <div className="flex overflow-x-auto gap-1 pb-3 scrollbar-hide">
            {weekDates.map(date => {
              const dayMatches = matchesByDate[date] || [];
              const paused = pausedByDate[date] || [];
              const isToday = date === new Date().toISOString().split('T')[0];
              const hasContent = dayMatches.length > 0 || paused.length > 0;
              return (
                <div
                  key={date}
                  className={`flex-shrink-0 text-center px-3 py-2 rounded-xl min-w-[60px] ${
                    isToday ? 'bg-blue-600 text-white' : hasContent ? 'bg-gray-100 text-gray-800' : 'bg-gray-50 text-gray-400'
                  }`}
                >
                  <div className="text-xs font-medium">{formatShortDate(date).split(' ')[0]}</div>
                  <div className="text-lg font-bold">{new Date(date + 'T00:00:00').getDate()}</div>
                  {hasContent && (
                    <div className={`text-xs mt-0.5 ${isToday ? 'text-blue-200' : 'text-gray-500'}`}>
                      {dayMatches.length > 0 && <span>🏐{dayMatches.length}</span>}
                      {paused.length > 0 && <span className="ml-1">⏸{paused.length}</span>}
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
        {/* Summary of the week */}
        <div className="mb-6 bg-white rounded-2xl p-5 border border-gray-200 shadow-sm">
          <h3 className="font-bold text-gray-900 mb-3">📋 Riepilogo settimana</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {competitions.filter(c => selectedCompetitions.includes(c.key)).map(comp => {
              const compMatches = filteredMatches.filter(m => m.competition === comp.key);
              const isPausedThisWeek = weekDates.some(d => {
                const paused = pausedByDate[d] || [];
                return paused.some(p => p.key === comp.key);
              });
              return (
                <div key={comp.key} className={`flex items-center gap-3 p-3 rounded-xl border ${comp.borderColor} ${comp.bgColor}`}>
                  <span className={`text-lg font-bold ${comp.color}`}>{comp.gender === 'M' ? '♂' : '♀'}</span>
                  <div className="flex-1 min-w-0">
                    <p className={`font-medium text-sm ${comp.color} truncate`}>{comp.shortName}</p>
                    <p className="text-xs text-gray-500">
                      {compMatches.length > 0
                        ? `${compMatches.length} partite questa settimana`
                        : isPausedThisWeek
                          ? '⏸ In pausa'
                          : 'Nessuna partita'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {totalMatchesInWeek === 0 && weekDates.every(d => (pausedByDate[d] || []).length === 0) ? (
          <div className="text-center py-16">
            <div className="text-6xl mb-4">🏐</div>
            <h3 className="text-xl font-bold text-gray-700">Nessuna partita trovata</h3>
            <p className="text-gray-500 mt-2">Prova a modificare i filtri o cambiare settimana</p>
          </div>
        ) : (
          weekDates.map(date => (
            <DaySection
              key={date}
              date={date}
              dayMatches={matchesByDate[date] || []}
              pausedCompetitions={pausedByDate[date] || []}
            />
          ))
        )}

        {/* Competition quick links */}
        <div className="mt-8 bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
          <h3 className="font-bold text-gray-900 text-lg mb-2">🔗 Calendari completi su Federvolley</h3>
          <p className="text-sm text-gray-500 mb-4">
            Clicca su ogni campionato per vedere il calendario completo con tutte le partite, orari e indicazioni sulla diretta (canale TV o streaming della società).
          </p>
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
                  <p className="text-xs text-gray-500">
                    {comp.resumeDate ? `Ripresa: ${formatResumeDate(comp.resumeDate)}` : `${comp.groups.length} ${comp.groups.length === 1 ? 'girone' : 'gironi'}`}
                  </p>
                </div>
                <ExternalLink size={14} className="text-gray-400" />
              </a>
            ))}
          </div>
        </div>

        {/* Pause schedule */}
        <div className="mt-6 bg-amber-50 rounded-2xl p-6 border border-amber-200">
          <h3 className="font-bold text-amber-900 text-lg mb-3">⏸ Pausa natalizia - Date di ripresa</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {competitions.map(comp => (
              <div key={comp.key} className={`p-3 rounded-xl bg-white border ${comp.borderColor}`}>
                <p className={`font-bold text-sm ${comp.color}`}>{comp.name}</p>
                <p className="text-xs text-gray-600 mt-1">
                  Ultima giornata prima Natale: <strong>{comp.lastMatchBeforeXmas ? new Date(comp.lastMatchBeforeXmas + 'T00:00:00').toLocaleDateString('it-IT', { day: 'numeric', month: 'long' }) : '-'}</strong>
                </p>
                <p className="text-xs text-green-700 mt-1 font-medium">
                  ▶ Ripresa: {comp.resumeDate ? formatResumeDate(comp.resumeDate) : '-'}
                </p>
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-gray-900 text-gray-400 py-8 mt-12">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <p className="text-sm">🏐 Programmazione Pallavolo Italia 2026/27</p>
          <p className="text-xs mt-2 text-gray-500">
            Dati calendario da <a href="https://www.federvolley.it" target="_blank" rel="noopener noreferrer" className="underline">Federvolley.it</a> •
            Le informazioni su TV e streaming sono indicative. Verificare sempre sui siti ufficiali.
          </p>
          <p className="text-xs mt-1 text-gray-500">
            Per le dirette YouTube delle società: controllare la colonna "Canale" nel calendario Federvolley di ogni partita.
          </p>
        </div>
      </footer>
    </div>
  );
}
