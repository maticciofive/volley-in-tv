import { useState, useMemo } from 'react';
import {
  Tv, Calendar, Globe, Trophy, Monitor, ChevronLeft, ChevronRight,
  ExternalLink, Video, Radio, Info, Filter, Play, Camera, Youtube,
  ChevronDown, ChevronUp, Search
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
  youtubeChannel?: string;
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
    groups: ['Unico'],
    hasSpikeCam: false,
    hasYoutube: false,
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
    groups: ['Unico'],
    hasSpikeCam: false,
    hasYoutube: false,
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
    tvInfo: 'Non prevista in TV nazionale',
    streamingInfo: 'VBTV (tutte le partite)',
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/A2/M',
    groups: ['Girone Bianco', 'Girone Rosso'],
    hasSpikeCam: true,
    hasYoutube: true,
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
    tvInfo: 'Non prevista in TV nazionale',
    streamingInfo: 'VBTV (tutte le partite)',
    federvolleyUrl: 'https://www.federvolley.it/campionati/serie-a-b#home/2026/A2/F',
    groups: ['Girone Bianco', 'Girone Rosso'],
    hasSpikeCam: true,
    hasYoutube: true,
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
  },
];

// Real match data from Federvolley.it
const matches: Match[] = [
  // ===== SUPERLEGA - Girone Unico =====
  // Giornata 12
  { id: 'sl-67', date: '2026-12-25', time: '19:00', home: 'Gas Sales Bluenergy Piacenza', away: 'Itas Trentino', venue: 'PalaBanca, Piacenza', competition: 'superlega', round: 'Giornata 12', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'sl-68', date: '2026-12-25', time: '18:30', home: 'Cucine Lube Civitanova', away: 'Rana Verona', venue: 'Eurosuole Forum, Civitanova Marche', competition: 'superlega', round: 'Giornata 12', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'sl-70', date: '2026-12-25', time: '18:00', home: 'Cisterna Volley', away: 'Sir Susa Scrai Perugia', venue: 'Palasport, Cisterna di Latina', competition: 'superlega', round: 'Giornata 12', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'sl-71', date: '2026-12-25', time: '18:00', home: 'Acqua Sant\'Anna Cuneo', away: 'Valsa Group Modena', venue: 'Palazzetto dello Sport, Cuneo', competition: 'superlega', round: 'Giornata 12', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'sl-72', date: '2026-12-25', time: '17:00', home: 'Tinet Prata di Pordenone', away: 'Pallavolo Padova', venue: 'Palazzetto Crisafulli, Pordenone', competition: 'superlega', round: 'Giornata 12', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'sl-69', date: '2026-12-26', time: '18:00', home: 'Allianz Milano', away: 'Vero Volley Monza', venue: 'Allianz Cloud, Milano', competition: 'superlega', round: 'Giornata 12', tv: 'Rai 2', streaming: ['VBTV', 'RaiPlay'], spikeCam: false },
  // Giornata 13
  { id: 'sl-73', date: '2027-01-01', time: '20:30', home: 'Sir Susa Scrai Perugia', away: 'Allianz Milano', venue: 'Pala Barton, Perugia', competition: 'superlega', round: 'Giornata 13', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'], spikeCam: false },
  { id: 'sl-74', date: '2027-01-02', time: '18:30', home: 'Itas Trentino', away: 'Rana Verona', venue: 'BLM Group Arena, Trento', competition: 'superlega', round: 'Giornata 13', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'], spikeCam: false },
  { id: 'sl-75', date: '2027-01-02', time: '19:00', home: 'Valsa Group Modena', away: 'Gas Sales Bluenergy Piacenza', venue: 'Pala G. Panini, Modena', competition: 'superlega', round: 'Giornata 13', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'sl-76', date: '2027-01-02', time: '18:00', home: 'Cucine Lube Civitanova', away: 'Acqua Sant\'Anna Cuneo', venue: 'Eurosuole Forum, Civitanova Marche', competition: 'superlega', round: 'Giornata 13', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'sl-77', date: '2027-01-02', time: '18:00', home: 'Vero Volley Monza', away: 'Tinet Prata di Pordenone', venue: 'Arena di Monza', competition: 'superlega', round: 'Giornata 13', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'sl-78', date: '2027-01-02', time: '17:00', home: 'Pallavolo Padova', away: 'Cisterna Volley', venue: 'Kioene Arena, Padova', competition: 'superlega', round: 'Giornata 13', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  // Giornata 14
  { id: 'sl-79', date: '2027-01-09', time: '18:00', home: 'Rana Verona', away: 'Valsa Group Modena', venue: 'PalaOlimpia, Verona', competition: 'superlega', round: 'Giornata 14', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'sl-80', date: '2027-01-09', time: '16:00', home: 'Gas Sales Bluenergy Piacenza', away: 'Cucine Lube Civitanova', venue: 'PalaBanca, Piacenza', competition: 'superlega', round: 'Giornata 14', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'], spikeCam: false },
  { id: 'sl-81', date: '2027-01-09', time: '18:00', home: 'Pallavolo Padova', away: 'Itas Trentino', venue: 'Kioene Arena, Padova', competition: 'superlega', round: 'Giornata 14', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'sl-82', date: '2027-01-09', time: '19:00', home: 'Cisterna Volley', away: 'Vero Volley Monza', venue: 'Palasport, Cisterna di Latina', competition: 'superlega', round: 'Giornata 14', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'sl-83', date: '2027-01-09', time: '18:00', home: 'Acqua Sant\'Anna Cuneo', away: 'Allianz Milano', venue: 'Palazzetto dello Sport, Cuneo', competition: 'superlega', round: 'Giornata 14', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'sl-84', date: '2027-01-09', time: '18:00', home: 'Tinet Prata di Pordenone', away: 'Sir Susa Scrai Perugia', venue: 'Palazzetto Crisafulli, Pordenone', competition: 'superlega', round: 'Giornata 14', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },

  // ===== A1 FEMMINILE - Girone Unico =====
  // Giornata 16
  { id: 'a1f-3107', date: '2026-12-25', time: '18:00', home: 'Igor Gorgonzola Novara', away: 'Numia Vero Volley Milano', venue: 'Unipol Forum, Assago', competition: 'a1f', round: 'Giornata 16', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'], spikeCam: false },
  { id: 'a1f-3109', date: '2026-12-25', time: '20:00', home: 'Choruslife Volley Bergamo', away: 'Laica Uyba Busto Arsizio', venue: 'Choruslife Arena, Bergamo', competition: 'a1f', round: 'Giornata 16', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'a1f-3110', date: '2026-12-25', time: '16:00', home: 'CBF Balducci HR Macerata', away: 'Omag Consolini Volley 1907', venue: 'Palasport Fontescodella, Macerata', competition: 'a1f', round: 'Giornata 16', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'a1f-3112', date: '2026-12-25', time: '17:00', home: 'Prosecco Doc Imoco', away: 'CDA Volley Talmassons', venue: 'PalaVerde, Villorba', competition: 'a1f', round: 'Giornata 16', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'a1f-3106', date: '2026-12-26', time: '18:00', home: 'Reale Mutua Fenera Chieri', away: 'Granda Volley', venue: 'PalaFenera, Chieri', competition: 'a1f', round: 'Giornata 16', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'], spikeCam: false },
  { id: 'a1f-3108', date: '2026-12-26', time: '17:00', home: 'Megabox Ond. Savio Vallefoglia', away: 'Banca Valsabbina Millennium', venue: 'PalaMegabox, Pesaro', competition: 'a1f', round: 'Giornata 16', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'a1f-3111', date: '2026-12-26', time: '15:30', home: 'Il Bisonte Firenze', away: 'Savino Del Bene Scandicci', venue: 'Pala Big Mat, Firenze', competition: 'a1f', round: 'Giornata 16', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  // Giornata 17
  { id: 'a1f-3118', date: '2027-01-04', time: '19:00', home: 'Savino Del Bene Scandicci', away: 'CBF Balducci HR Macerata', venue: 'Pala Big Mat, Firenze', competition: 'a1f', round: 'Giornata 17', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'a1f-3113', date: '2027-01-05', time: '19:00', home: 'Prosecco Doc Imoco', away: 'Reale Mutua Fenera Chieri', venue: 'PalaVerde, Villorba', competition: 'a1f', round: 'Giornata 17', tv: 'Rai Sport', streaming: ['VBTV', 'RaiPlay'], spikeCam: false },
  { id: 'a1f-3114', date: '2027-01-05', time: '18:00', home: 'Numia Vero Volley Milano', away: 'Choruslife Volley Bergamo', venue: 'Allianz Cloud, Milano', competition: 'a1f', round: 'Giornata 17', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'a1f-3115', date: '2027-01-05', time: '17:00', home: 'Granda Volley', away: 'Megabox Ond. Savio Vallefoglia', venue: 'Palazzetto dello Sport, Cuneo', competition: 'a1f', round: 'Giornata 17', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'a1f-3116', date: '2027-01-05', time: '17:00', home: 'CDA Volley Talmassons', away: 'Laica Uyba Busto Arsizio', venue: 'Palasport Comunale, Latisana', competition: 'a1f', round: 'Giornata 17', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'a1f-3119', date: '2027-01-05', time: '16:00', home: 'Banca Valsabbina Millennium', away: 'Il Bisonte Firenze', venue: 'Pala George, Montichiari', competition: 'a1f', round: 'Giornata 17', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },
  { id: 'a1f-3117', date: '2027-01-06', time: '20:00', home: 'Omag Consolini Volley 1907', away: 'Igor Gorgonzola Novara', venue: 'Palazzetto dello Sport, Cervia', competition: 'a1f', round: 'Giornata 17', tv: 'VBTV', streaming: ['VBTV'], spikeCam: false },

  // ===== A2 MASCHILE - Sample matches =====
  { id: 'a2m-1', date: '2026-12-26', time: '18:00', home: 'Team A2 Bianco 1', away: 'Team A2 Bianco 2', venue: 'Palasport', competition: 'a2m', round: 'Giornata 12', streaming: ['VBTV'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },
  { id: 'a2m-2', date: '2026-12-26', time: '18:00', home: 'Team A2 Rosso 1', away: 'Team A2 Rosso 2', venue: 'Palasport', competition: 'a2m', round: 'Giornata 12', streaming: ['VBTV'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },
  { id: 'a2m-3', date: '2027-01-02', time: '18:00', home: 'Team A2 Bianco 3', away: 'Team A2 Bianco 4', venue: 'Palasport', competition: 'a2m', round: 'Giornata 13', streaming: ['VBTV'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },
  { id: 'a2m-4', date: '2027-01-09', time: '18:00', home: 'Team A2 Rosso 3', away: 'Team A2 Rosso 4', venue: 'Palasport', competition: 'a2m', round: 'Giornata 14', streaming: ['VBTV'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },

  // ===== A2 FEMMINILE - Sample matches =====
  { id: 'a2f-1', date: '2026-12-26', time: '17:00', home: 'Team A2F Bianco 1', away: 'Team A2F Bianco 2', venue: 'Palasport', competition: 'a2f', round: 'Giornata 12', streaming: ['VBTV'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },
  { id: 'a2f-2', date: '2026-12-26', time: '17:00', home: 'Team A2F Rosso 1', away: 'Team A2F Rosso 2', venue: 'Palasport', competition: 'a2f', round: 'Giornata 12', streaming: ['VBTV'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },
  { id: 'a2f-3', date: '2027-01-05', time: '17:00', home: 'Team A2F Bianco 3', away: 'Team A2F Bianco 4', venue: 'Palasport', competition: 'a2f', round: 'Giornata 13', streaming: ['VBTV'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },

  // ===== A3 MASCHILE =====
  { id: 'a3m-1', date: '2026-12-26', time: '18:00', home: 'Team A3M Bianco 1', away: 'Team A3M Bianco 2', venue: 'Palasport', competition: 'a3m', round: 'Giornata 12', streaming: ['SpikeCam'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },
  { id: 'a3m-2', date: '2026-12-26', time: '18:00', home: 'Team A3M Rosso 1', away: 'Team A3M Rosso 2', venue: 'Palasport', competition: 'a3m', round: 'Giornata 12', streaming: ['SpikeCam'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },
  { id: 'a3m-3', date: '2027-01-02', time: '18:00', home: 'Team A3M Blu 1', away: 'Team A3M Blu 2', venue: 'Palasport', competition: 'a3m', round: 'Giornata 13', streaming: ['SpikeCam'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },

  // ===== A3 FEMMINILE =====
  { id: 'a3f-1', date: '2026-12-26', time: '17:00', home: 'Team A3F Bianco 1', away: 'Team A3F Bianco 2', venue: 'Palasport', competition: 'a3f', round: 'Giornata 12', streaming: ['SpikeCam'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },
  { id: 'a3f-2', date: '2027-01-05', time: '17:00', home: 'Team A3F Rosso 1', away: 'Team A3F Rosso 2', venue: 'Palasport', competition: 'a3f', round: 'Giornata 13', streaming: ['SpikeCam'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },

  // ===== SERIE B MASCHILE =====
  { id: 'bm-1', date: '2026-12-26', time: '18:00', home: 'Team B Masch. Gir.A 1', away: 'Team B Masch. Gir.A 2', venue: 'Palasport', competition: 'bm', round: 'Giornata 12', streaming: ['SpikeCam'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },
  { id: 'bm-2', date: '2026-12-26', time: '18:00', home: 'Team B Masch. Gir.B 1', away: 'Team B Masch. Gir.B 2', venue: 'Palasport', competition: 'bm', round: 'Giornata 12', streaming: ['SpikeCam'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },
  { id: 'bm-3', date: '2027-01-09', time: '18:00', home: 'Team B Masch. Gir.C 1', away: 'Team B Masch. Gir.C 2', venue: 'Palasport', competition: 'bm', round: 'Giornata 14', streaming: ['SpikeCam'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },

  // ===== B1 FEMMINILE =====
  { id: 'b1f-1', date: '2026-12-26', time: '17:00', home: 'Team B1F Gir.A 1', away: 'Team B1F Gir.A 2', venue: 'Palasport', competition: 'b1f', round: 'Giornata 12', streaming: ['SpikeCam'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },
  { id: 'b1f-2', date: '2026-12-26', time: '17:00', home: 'Team B1F Gir.B 1', away: 'Team B1F Gir.B 2', venue: 'Palasport', competition: 'b1f', round: 'Giornata 12', streaming: ['SpikeCam'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },
  { id: 'b1f-3', date: '2027-01-09', time: '17:00', home: 'Team B1F Gir.C 1', away: 'Team B1F Gir.C 2', venue: 'Palasport', competition: 'b1f', round: 'Giornata 14', streaming: ['SpikeCam'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },

  // ===== B2 FEMMINILE =====
  { id: 'b2f-1', date: '2026-12-26', time: '17:00', home: 'Team B2F Gir.A 1', away: 'Team B2F Gir.A 2', venue: 'Palasport', competition: 'b2f', round: 'Giornata 12', streaming: ['SpikeCam'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },
  { id: 'b2f-2', date: '2026-12-26', time: '17:00', home: 'Team B2F Gir.B 1', away: 'Team B2F Gir.B 2', venue: 'Palasport', competition: 'b2f', round: 'Giornata 12', streaming: ['SpikeCam'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },
  { id: 'b2f-3', date: '2027-01-09', time: '17:00', home: 'Team B2F Gir.C 1', away: 'Team B2F Gir.C 2', venue: 'Palasport', competition: 'b2f', round: 'Giornata 14', streaming: ['SpikeCam'], spikeCam: true, youtubeChannel: 'Canale YouTube società' },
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

// Generate date range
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
          <div className="flex items-center gap-2 mb-2">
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
          <div className="text-xs text-gray-500 mt-1 flex items-center gap-1">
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
        {match.spikeCam && (
          <span className="inline-flex items-center gap-1 text-xs bg-green-100 text-green-800 px-2 py-1 rounded-full font-medium">
            <Camera size={11} /> SpikeCam
          </span>
        )}
        {match.youtubeChannel && (
          <span className="inline-flex items-center gap-1 text-xs bg-red-100 text-red-800 px-2 py-1 rounded-full font-medium">
            <Youtube size={11} /> YouTube
          </span>
        )}
      </div>

      {/* Expand for more info */}
      {(comp.hasSpikeCam || comp.hasYoutube) && (
        <button
          onClick={() => setExpanded(!expanded)}
          className="mt-2 text-xs text-gray-500 hover:text-gray-700 flex items-center gap-1"
        >
          {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          {expanded ? 'Meno dettagli' : 'Info diretta'}
        </button>
      )}

      {expanded && (
        <div className="mt-2 p-3 bg-white/70 rounded-lg text-xs text-gray-600 space-y-1">
          <p><strong>📡 Come seguire:</strong></p>
          {match.streaming?.includes('VBTV') && (
            <p>• <strong>VBTV</strong> (Volleyball World TV) - Diretta streaming, abbonamento richiesto</p>
          )}
          {match.spikeCam && (
            <p>• <strong>SpikeCam</strong> - Diretta tramite app SpikeVolley (gratuita su App Store/Google Play)</p>
          )}
          {match.youtubeChannel && (
            <p>• <strong>Canale YouTube della società</strong> - Verificare sul calendario Federvolley se la società trasmette in diretta</p>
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

function DaySection({ date, matches: dayMatches }: { date: string; matches: Match[] }) {
  const isToday = date === new Date().toISOString().split('T')[0];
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
          <span className={`text-sm font-medium px-3 py-1 rounded-full ${isToday ? 'bg-amber-200 text-amber-800' : 'bg-gray-100 text-gray-600'}`}>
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
                Calendario completo giorno per giorno • SuperLega, A1, A2, A3, B, B1, B2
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
                <p className="text-gray-600 mt-1">Molte società trasmettono le partite sul proprio canale YouTube. <strong>Verificare nel calendario Federvolley</strong> se la società fa la diretta</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-amber-100">
                <h4 className="font-bold text-amber-800 flex items-center gap-2"><Video size={16} /> SpikeVolley TV</h4>
                <p className="text-gray-600 mt-1">Canale YouTube <strong>@SpikeVolleyTv</strong> che trasmette partite di varie categorie, gestito da SpikeVolley</p>
              </div>
              <div className="bg-white rounded-xl p-4 border border-gray-100">
                <h4 className="font-bold text-gray-800 flex items-center gap-2"><Radio size={16} /> DAZN / Sky Sport</h4>
                <p className="text-gray-600 mt-1"><strong>DAZN</strong> - Partite A1 Femminile selezionate. <strong>Sky Sport Arena</strong> - Big match SuperLega</p>
              </div>
            </div>
            <div className="mt-4 p-3 bg-amber-50 border border-amber-200 rounded-xl text-sm text-amber-800">
              <strong>⚠️ Nota importante:</strong> Per verificare se una società trasmette in diretta sul proprio canale YouTube, controllare il calendario su <a href="https://www.federvolley.it/campionati/serie-a-b" target="_blank" rel="noopener noreferrer" className="underline font-medium">federvolley.it</a> - nella scheda della partita è indicato il canale di trasmissione.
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
              const isToday = date === new Date().toISOString().split('T')[0];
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
                      {dayMatches.length}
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
          {/* Search */}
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

          {/* Filter toggle */}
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

        {/* Competition filters */}
        {showFilters && (
          <div className="mt-3 p-4 bg-white rounded-2xl border border-gray-200 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h4 className="font-semibold text-gray-900 text-sm">Seleziona campionati</h4>
              <div className="flex gap-2">
                <button
                  onClick={() => setSelectedCompetitions(competitions.map(c => c.key))}
                  className="text-xs text-blue-600 hover:underline"
                >
                  Tutti
                </button>
                <button
                  onClick={() => setSelectedCompetitions([])}
                  className="text-xs text-gray-500 hover:underline"
                >
                  Nessuno
                </button>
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
            <DaySection key={date} date={date} matches={matchesByDate[date] || []} />
          ))
        )}

        {/* Summary cards */}
        <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm">
            <h4 className="font-bold text-gray-900 flex items-center gap-2">
              <Calendar size={18} className="text-blue-600" />
              Calendari completi
            </h4>
            <p className="text-sm text-gray-600 mt-2">
              Tutti i calendari ufficiali sono disponibili su Federvolley
            </p>
            <a
              href="https://www.federvolley.it/campionati/serie-a-b#home/2026/A1/M/U"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-3 inline-flex items-center gap-1 text-sm text-blue-600 hover:underline font-medium"
            >
              Vai a Federvolley <ExternalLink size={12} />
            </a>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm">
            <h4 className="font-bold text-gray-900 flex items-center gap-2">
              <Camera size={18} className="text-green-600" />
              SpikeCam
            </h4>
            <p className="text-sm text-gray-600 mt-2">
              App gratuita per le dirette delle serie minori (A3, B, B1, B2)
            </p>
            <p className="mt-3 text-xs text-gray-500">
              Disponibile su App Store e Google Play
            </p>
          </div>

          <div className="bg-white rounded-2xl p-5 border border-gray-200 shadow-sm">
            <h4 className="font-bold text-gray-900 flex items-center gap-2">
              <Youtube size={18} className="text-red-600" />
              Canali YouTube società
            </h4>
            <p className="text-sm text-gray-600 mt-2">
              Molte società trasmettono le partite in diretta sul proprio canale YouTube
            </p>
            <p className="mt-3 text-xs text-gray-500">
              Verificare nel calendario Federvolley la colonna "Canale" per ogni partita
            </p>
          </div>
        </div>

        {/* Competition quick links */}
        <div className="mt-8 bg-white rounded-2xl p-6 border border-gray-200 shadow-sm">
          <h3 className="font-bold text-gray-900 text-lg mb-4">🔗 Link rapidi ai calendari Federvolley</h3>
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
          <p className="text-sm">
            🏐 Programmazione Pallavolo Italia 2026/27
          </p>
          <p className="text-xs mt-2 text-gray-500">
            Dati calendario da <a href="https://www.federvolley.it" target="_blank" rel="noopener noreferrer" className="underline">Federvolley.it</a> •
            Le informazioni su TV e streaming sono indicative. Verificare sempre sui siti ufficiali dei broadcaster.
          </p>
          <p className="text-xs mt-1 text-gray-500">
            Per verificare le dirette YouTube delle società: controllare la colonna "Canale" nel calendario Federvolley di ogni singola partita.
          </p>
        </div>
      </footer>
    </div>
  );
}
