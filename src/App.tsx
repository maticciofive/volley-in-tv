import { useState } from 'react';
import { Tv, Radio, Globe, Trophy, Calendar, Play, Monitor, Star, ChevronDown, ChevronUp } from 'lucide-react';

type TabKey = 'canali' | 'superlega' | 'a1femminile' | 'internazionali' | 'streaming';

interface ScheduleItem {
  date: string;
  time: string;
  match: string;
  competition: string;
  channel: string;
  type: 'maschile' | 'femminile';
}

const scheduleData: ScheduleItem[] = [
  { date: 'Domenica 29 Dicembre', time: '18:00', match: 'Cucine Lube Civitanova – Gas Sales Piacenza', competition: 'SuperLega', channel: 'Rai Sport', type: 'maschile' },
  { date: 'Domenica 29 Dicembre', time: '17:00', match: 'Imoco Conegliano – Vero Volley Monza', competition: 'Serie A1 Femminile', channel: 'Rai Sport', type: 'femminile' },
  { date: 'Sabato 4 Gennaio', time: '18:30', match: 'Itas Trentino – Rana Verona', competition: 'SuperLega', channel: 'Rai 2', type: 'maschile' },
  { date: 'Domenica 5 Gennaio', time: '17:00', match: 'Igor Gorgonzola Novara – Savino Del Bene Scandicci', competition: 'Serie A1 Femminile', channel: 'Rai Sport', type: 'femminile' },
  { date: 'Sabato 11 Gennaio', time: '20:30', match: 'Diatec Trentino – Allianz Milano', competition: 'SuperLega', channel: 'Sky Sport Arena', type: 'maschile' },
  { date: 'Domenica 12 Gennaio', time: '18:00', match: 'Vero Volley Monza – Imoco Conegliano', competition: 'Serie A1 Femminile', channel: 'DAZN', type: 'femminile' },
  { date: 'Sabato 18 Gennaio', time: '18:00', match: 'Gas Sales Piacenza – Cucine Lube Civitanova', competition: 'SuperLega', channel: 'Rai Sport', type: 'maschile' },
  { date: 'Domenica 19 Gennaio', time: '17:00', match: 'Savino Del Bene Scandicci – Igor Gorgonzola Novara', competition: 'Serie A1 Femminile', channel: 'Rai Sport', type: 'femminile' },
  { date: 'Sabato 25 Gennaio', time: '20:30', match: 'Allianz Milano – Itas Trentino', competition: 'SuperLega', channel: 'Sky Sport Arena', type: 'maschile' },
  { date: 'Domenica 26 Gennaio', time: '18:00', match: 'Imoco Conegliano – Igor Gorgonzola Novara', competition: 'Serie A1 Femminile', channel: 'Rai 2', type: 'femminile' },
];

const channels = [
  {
    name: 'Rai Sport / Rai 2',
    type: 'Gratuito',
    description: 'Canale in chiaro della RAI dedicato allo sport. Trasmette 2 partite a turno di SuperLega e Serie A1 femminile, oltre alle gare della Nazionale.',
    features: ['Partite SuperLega (2 a turno)', 'Partite Serie A1 Femminile', 'Nazionale Italiana', 'Europei e Mondiali'],
    color: 'from-blue-600 to-blue-800',
    icon: '📺',
  },
  {
    name: 'Sky Sport',
    type: 'Abbonamento',
    description: 'Piattaforma pay-TV satellitare e streaming. Offre copertura completa della SuperLega con tutte le partite in esclusiva.',
    features: ['Tutte le partite SuperLega', 'Sky Sport Arena', 'Multisport', 'Streaming Sky Go'],
    color: 'from-sky-500 to-sky-700',
    icon: '🛰️',
  },
  {
    name: 'DAZN',
    type: 'Abbonamento',
    description: 'Piattaforma streaming che trasmette partite di Serie A1 femminile e competizioni internazionali di pallavolo.',
    features: ['Serie A1 Femminile', 'Competizioni internazionali', 'Streaming multi-dispositivo', 'On-demand'],
    color: 'from-gray-800 to-gray-950',
    icon: '🎬',
  },
  {
    name: 'VBTV (Volleyball World TV)',
    type: 'Abbonamento',
    description: 'Piattaforma ufficiale della Lega Pallavolo Serie A. Trasmette tutte le partite di SuperLega e Serie A1 in diretta streaming.',
    features: ['Tutte le partite SuperLega', 'Tutte le partite A1 Femminile', 'Serie A2', 'Contenuti esclusivi'],
    color: 'from-orange-500 to-red-600',
    icon: '🏐',
  },
];

const competitions = [
  {
    name: 'Europei Maschili 2026',
    period: 'Settembre 2026',
    description: 'Campionato Europeo di pallavolo maschile. L\'Italia gioca in casa con partite a Napoli e Modena.',
    tv: 'Rai 2, Rai Sport',
    status: 'upcoming',
    icon: '🇮🇹',
  },
  {
    name: 'Europei Femminili 2026',
    period: 'Agosto - Settembre 2026',
    description: 'Campionato Europeo femminile. Le Azzurre di Velasco partono da Goteborg come favorite.',
    tv: 'Rai 2, DAZN',
    status: 'upcoming',
    icon: '🏆',
  },
  {
    name: 'Volleyball Nations League 2026',
    period: 'Maggio - Luglio 2026',
    description: 'La competizione internazionale più prestigiosa per nazionali. Fase a gironi e Finali.',
    tv: 'Sky Sport, VBTV',
    status: 'upcoming',
    icon: '🌍',
  },
  {
    name: 'Mondiale per Club 2026',
    period: 'Dicembre 2026',
    description: 'Il torneo mondiale per club di pallavolo. Semifinali e finali in diretta.',
    tv: 'DAZN, VBTV',
    status: 'upcoming',
    icon: '🥇',
  },
];

function ChannelCard({ channel }: { channel: typeof channels[0] }) {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="bg-white rounded-2xl shadow-lg overflow-hidden border border-gray-100 hover:shadow-xl transition-shadow duration-300">
      <div className={`bg-gradient-to-r ${channel.color} p-6 text-white`}>
        <div className="flex items-center gap-3">
          <span className="text-3xl">{channel.icon}</span>
          <div>
            <h3 className="text-xl font-bold">{channel.name}</h3>
            <span className="text-sm opacity-90 bg-white/20 px-2 py-0.5 rounded-full">{channel.type}</span>
          </div>
        </div>
      </div>
      <div className="p-6">
        <p className="text-gray-600 mb-4">{channel.description}</p>
        <button
          onClick={() => setExpanded(!expanded)}
          className="flex items-center gap-1 text-blue-600 font-medium hover:text-blue-800 transition-colors"
        >
          {expanded ? 'Nascondi dettagli' : 'Mostra dettagli'}
          {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
        {expanded && (
          <ul className="mt-4 space-y-2">
            {channel.features.map((f, i) => (
              <li key={i} className="flex items-center gap-2 text-gray-700">
                <span className="w-2 h-2 bg-blue-500 rounded-full"></span>
                {f}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

function CompetitionCard({ comp }: { comp: typeof competitions[0] }) {
  return (
    <div className="bg-white rounded-2xl shadow-lg p-6 border border-gray-100 hover:shadow-xl transition-all duration-300 hover:-translate-y-1">
      <div className="flex items-start justify-between mb-4">
        <span className="text-4xl">{comp.icon}</span>
        <span className="bg-green-100 text-green-800 text-xs font-semibold px-3 py-1 rounded-full">
          2026
        </span>
      </div>
      <h3 className="text-lg font-bold text-gray-900 mb-2">{comp.name}</h3>
      <p className="text-sm text-gray-500 mb-3 flex items-center gap-1">
        <Calendar size={14} /> {comp.period}
      </p>
      <p className="text-gray-600 text-sm mb-4">{comp.description}</p>
      <div className="flex items-center gap-2 text-sm">
        <Tv size={14} className="text-blue-600" />
        <span className="text-blue-700 font-medium">{comp.tv}</span>
      </div>
    </div>
  );
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('canali');
  const [filter, setFilter] = useState<'tutti' | 'maschile' | 'femminile'>('tutti');

  const filteredSchedule = scheduleData.filter(item =>
    filter === 'tutti' ? true : item.type === filter
  );

  const tabs: { key: TabKey; label: string; icon: React.ReactNode }[] = [
    { key: 'canali', label: 'Canali TV', icon: <Tv size={18} /> },
    { key: 'superlega', label: 'SuperLega', icon: <Trophy size={18} /> },
    { key: 'a1femminile', label: 'A1 Femminile', icon: <Star size={18} /> },
    { key: 'internazionali', label: 'Internazionali', icon: <Globe size={18} /> },
    { key: 'streaming', label: 'Streaming', icon: <Monitor size={18} /> },
  ];

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 via-white to-orange-50">
      {/* Header */}
      <header className="bg-gradient-to-r from-blue-900 via-blue-800 to-indigo-900 text-white">
        <div className="max-w-7xl mx-auto px-4 py-8 sm:py-12">
          <div className="flex flex-col md:flex-row items-center gap-6">
            <div className="text-6xl sm:text-7xl">🏐</div>
            <div className="text-center md:text-left">
              <h1 className="text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight">
                Programmazione TV Pallavolo
              </h1>
              <p className="mt-3 text-blue-200 text-lg max-w-2xl">
                Guida completa ai canali, orari e streaming per seguire la pallavolo italiana e internazionale nel 2026
              </p>
            </div>
          </div>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className="sticky top-0 z-50 bg-white/80 backdrop-blur-lg border-b border-gray-200 shadow-sm">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex overflow-x-auto gap-1 py-2 scrollbar-hide">
            {tabs.map(tab => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-xl font-medium text-sm whitespace-nowrap transition-all ${
                  activeTab === tab.key
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {tab.icon}
                {tab.label}
              </button>
            ))}
          </div>
        </div>
      </nav>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 py-8 sm:py-12">
        {/* CANALI TV */}
        {activeTab === 'canali' && (
          <section>
            <div className="mb-8">
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 flex items-center gap-3">
                <Tv className="text-blue-600" />
                Dove vedere la pallavolo in TV
              </h2>
              <p className="mt-2 text-gray-600 max-w-3xl">
                La pallavolo italiana è visibile su diversi canali, sia in chiaro che a pagamento. Ecco una guida completa per non perdere nessuna partita.
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {channels.map((ch, i) => (
                <ChannelCard key={i} channel={ch} />
              ))}
            </div>

            {/* Info Box */}
            <div className="mt-10 bg-gradient-to-r from-amber-50 to-orange-50 border border-amber-200 rounded-2xl p-6">
              <div className="flex items-start gap-4">
                <span className="text-3xl">💡</span>
                <div>
                  <h3 className="font-bold text-amber-900 text-lg">Consiglio</h3>
                  <p className="text-amber-800 mt-1">
                    Per seguire tutta la SuperLega maschile e la Serie A1 femminile, l'abbonamento a <strong>VBTV (Volleyball World TV)</strong> è la soluzione più completa. Per le partite della Nazionale e i grandi eventi, <strong>Rai Sport</strong> offre una copertura gratuita in chiaro.
                  </p>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* SUPERLEGA */}
        {activeTab === 'superlega' && (
          <section>
            <div className="mb-8">
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 flex items-center gap-3">
                <Trophy className="text-blue-600" />
                SuperLega Credem Banca 2025/26
              </h2>
              <p className="mt-2 text-gray-600 max-w-3xl">
                Il massimo campionato italiano di pallavolo maschile. Tutte le informazioni sulla programmazione televisiva della stagione in corso.
              </p>
            </div>

            {/* Info cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
              <div className="bg-white rounded-xl p-5 shadow-md border border-gray-100">
                <div className="text-3xl mb-2">📺</div>
                <h4 className="font-bold text-gray-900">Rai Sport</h4>
                <p className="text-sm text-gray-600 mt-1">2 partite a turno in diretta, solitamente il sabato e la domenica</p>
              </div>
              <div className="bg-white rounded-xl p-5 shadow-md border border-gray-100">
                <div className="text-3xl mb-2">🛰️</div>
                <h4 className="font-bold text-gray-900">Sky Sport Arena</h4>
                <p className="text-sm text-gray-600 mt-1">Big match e anticipi/Posticipi del weekend</p>
              </div>
              <div className="bg-white rounded-xl p-5 shadow-md border border-gray-100">
                <div className="text-3xl mb-2">🏐</div>
                <h4 className="font-bold text-gray-900">VBTV</h4>
                <p className="text-sm text-gray-600 mt-1">Tutte le partite in diretta streaming, abbonamento necessario</p>
              </div>
            </div>

            {/* Schedule */}
            <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
              <div className="bg-gradient-to-r from-blue-700 to-blue-900 p-5 text-white">
                <h3 className="text-xl font-bold flex items-center gap-2">
                  <Calendar size={20} />
                  Prossime partite in TV
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Data</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Ora</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Partita</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Canale</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredSchedule.filter(s => s.type === 'maschile').map((item, i) => (
                      <tr key={i} className="hover:bg-blue-50 transition-colors">
                        <td className="px-4 py-3 text-sm text-gray-700 font-medium">{item.date}</td>
                        <td className="px-4 py-3 text-sm text-gray-600">{item.time}</td>
                        <td className="px-4 py-3 text-sm text-gray-900 font-medium">{item.match}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                            {item.channel}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-6 bg-blue-50 border border-blue-200 rounded-xl p-4">
              <p className="text-blue-800 text-sm">
                <strong>Nota:</strong> La programmazione è soggetta a variazioni. Si consiglia di verificare sempre sui siti ufficiali di Rai, Sky e VBTV per gli orari aggiornati. Tutte le partite sono comunque visibili in streaming su VBTV.
              </p>
            </div>
          </section>
        )}

        {/* A1 FEMMINILE */}
        {activeTab === 'a1femminile' && (
          <section>
            <div className="mb-8">
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 flex items-center gap-3">
                <Star className="text-pink-600" />
                Serie A1 Femminile 2025/26
              </h2>
              <p className="mt-2 text-gray-600 max-w-3xl">
                Il campionato italiano di pallavolo femminile di massima serie. Conegliano, Novara, Scandicci e le altre big del volley rosa.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
              <div className="bg-white rounded-xl p-5 shadow-md border border-gray-100">
                <div className="text-3xl mb-2">📺</div>
                <h4 className="font-bold text-gray-900">Rai Sport / Rai 2</h4>
                <p className="text-sm text-gray-600 mt-1">Partite in chiaro, big match del weekend e gare della Nazionale</p>
              </div>
              <div className="bg-white rounded-xl p-5 shadow-md border border-gray-100">
                <div className="text-3xl mb-2">🎬</div>
                <h4 className="font-bold text-gray-900">DAZN</h4>
                <p className="text-sm text-gray-600 mt-1">Partite selezionate in streaming, inclusi i grandi derby</p>
              </div>
              <div className="bg-white rounded-xl p-5 shadow-md border border-gray-100">
                <div className="text-3xl mb-2">🏐</div>
                <h4 className="font-bold text-gray-900">VBTV</h4>
                <p className="text-sm text-gray-600 mt-1">Tutte le partite della Serie A1 in diretta streaming</p>
              </div>
            </div>

            <div className="bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
              <div className="bg-gradient-to-r from-pink-600 to-purple-700 p-5 text-white">
                <h3 className="text-xl font-bold flex items-center gap-2">
                  <Calendar size={20} />
                  Prossime partite in TV
                </h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Data</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Ora</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Partita</th>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Canale</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {filteredSchedule.filter(s => s.type === 'femminile').map((item, i) => (
                      <tr key={i} className="hover:bg-pink-50 transition-colors">
                        <td className="px-4 py-3 text-sm text-gray-700 font-medium">{item.date}</td>
                        <td className="px-4 py-3 text-sm text-gray-600">{item.time}</td>
                        <td className="px-4 py-3 text-sm text-gray-900 font-medium">{item.match}</td>
                        <td className="px-4 py-3">
                          <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-pink-100 text-pink-800">
                            {item.channel}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="mt-6 bg-pink-50 border border-pink-200 rounded-xl p-4">
              <p className="text-pink-800 text-sm">
                <strong>Nota:</strong> La domenica di pallavolo femminile è coperta integralmente dalle piattaforme streaming. L'appuntamento in chiaro su Rai Sport è per il match serale del weekend.
              </p>
            </div>
          </section>
        )}

        {/* INTERNAZIONALI */}
        {activeTab === 'internazionali' && (
          <section>
            <div className="mb-8">
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 flex items-center gap-3">
                <Globe className="text-green-600" />
                Competizioni Internazionali 2026
              </h2>
              <p className="mt-2 text-gray-600 max-w-3xl">
                I grandi tornei internazionali di pallavolo del 2026, con le nazionali italiane protagoniste.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {competitions.map((comp, i) => (
                <CompetitionCard key={i} comp={comp} />
              ))}
            </div>

            {/* Timeline */}
            <div className="mt-10 bg-white rounded-2xl shadow-lg p-6 border border-gray-100">
              <h3 className="text-xl font-bold text-gray-900 mb-6 flex items-center gap-2">
                <Calendar className="text-green-600" />
                Calendario eventi 2026
              </h3>
              <div className="space-y-4">
                {[
                  { month: 'Maggio - Luglio', event: 'Volleyball Nations League', detail: 'Fase a gironi e Finali' },
                  { month: 'Agosto', event: 'Europei Femminili', detail: 'Goteborg e altre sedi' },
                  { month: 'Settembre', event: 'Europei Maschili', detail: 'Italia (Napoli, Modena)' },
                  { month: 'Ottobre', event: 'Inizio campionati 2026/27', detail: 'SuperLega e A1 Femminile' },
                  { month: 'Dicembre', event: 'Mondiale per Club', detail: 'Semifinali e finali' },
                ].map((item, i) => (
                  <div key={i} className="flex items-center gap-4">
                    <div className="w-28 text-sm font-semibold text-green-700 shrink-0">{item.month}</div>
                    <div className="w-3 h-3 bg-green-500 rounded-full shrink-0"></div>
                    <div>
                      <p className="font-medium text-gray-900">{item.event}</p>
                      <p className="text-sm text-gray-500">{item.detail}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}

        {/* STREAMING */}
        {activeTab === 'streaming' && (
          <section>
            <div className="mb-8">
              <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 flex items-center gap-3">
                <Monitor className="text-purple-600" />
                Streaming e App
              </h2>
              <p className="mt-2 text-gray-600 max-w-3xl">
                Come seguire la pallavolo in streaming su qualsiasi dispositivo: smartphone, tablet, smart TV e computer.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {/* VBTV */}
              <div className="bg-white rounded-2xl shadow-lg p-6 border border-gray-100">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 bg-gradient-to-br from-orange-500 to-red-600 rounded-xl flex items-center justify-center text-white text-xl font-bold">
                    VB
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900">VBTV - Volleyball World TV</h3>
                    <p className="text-sm text-gray-500">Piattaforma ufficiale</p>
                  </div>
                </div>
                <p className="text-gray-600 text-sm mb-4">
                  La piattaforma streaming ufficiale della Lega Pallavolo Serie A. Tutte le partite di SuperLega, Serie A1, A2 e competizioni internazionali.
                </p>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <Play size={14} className="text-green-600" />
                    <span>Tutte le partite in diretta</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Play size={14} className="text-green-600" />
                    <span>Replay on-demand</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Play size={14} className="text-green-600" />
                    <span>Multi-dispositivo</span>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-gray-100">
                  <span className="text-lg font-bold text-gray-900">€ 9,99/mese</span>
                  <span className="text-sm text-gray-500 ml-2">oppure € 79,99/anno</span>
                </div>
              </div>

              {/* RaiPlay */}
              <div className="bg-white rounded-2xl shadow-lg p-6 border border-gray-100">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-blue-700 rounded-xl flex items-center justify-center text-white text-xl font-bold">
                    RP
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900">RaiPlay</h3>
                    <p className="text-sm text-gray-500">Gratuito</p>
                  </div>
                </div>
                <p className="text-gray-600 text-sm mb-4">
                  La piattaforma streaming gratuita della RAI. Permette di seguire in diretta e rivedere le partite trasmesse su Rai Sport e Rai 2.
                </p>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <Play size={14} className="text-green-600" />
                    <span>Diretta Rai Sport</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Play size={14} className="text-green-600" />
                    <span>Replay gratuiti</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Play size={14} className="text-green-600" />
                    <span>Nessun abbonamento</span>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-gray-100">
                  <span className="text-lg font-bold text-green-700">Gratuito</span>
                </div>
              </div>

              {/* DAZN */}
              <div className="bg-white rounded-2xl shadow-lg p-6 border border-gray-100">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 bg-gradient-to-br from-gray-800 to-gray-950 rounded-xl flex items-center justify-center text-white text-xl font-bold">
                    DZ
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900">DAZN</h3>
                    <p className="text-sm text-gray-500">Abbonamento</p>
                  </div>
                </div>
                <p className="text-gray-600 text-sm mb-4">
                  Piattaforma streaming che offre partite di Serie A1 femminile, competizioni internazionali e contenuti sportivi.
                </p>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <Play size={14} className="text-green-600" />
                    <span>Serie A1 Femminile</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Play size={14} className="text-green-600" />
                    <span>Europei e competizioni</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Play size={14} className="text-green-600" />
                    <span>Streaming HD</span>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-gray-100">
                  <span className="text-lg font-bold text-gray-900">€ 29,99/mese</span>
                  <span className="text-sm text-gray-500 ml-2">piano Sport</span>
                </div>
              </div>

              {/* Sky Go */}
              <div className="bg-white rounded-2xl shadow-lg p-6 border border-gray-100">
                <div className="flex items-center gap-3 mb-4">
                  <div className="w-12 h-12 bg-gradient-to-br from-sky-400 to-sky-600 rounded-xl flex items-center justify-center text-white text-xl font-bold">
                    SG
                  </div>
                  <div>
                    <h3 className="font-bold text-gray-900">Sky Go / NOW</h3>
                    <p className="text-sm text-gray-500">Abbonamento</p>
                  </div>
                </div>
                <p className="text-gray-600 text-sm mb-4">
                  L'app streaming di Sky per seguire le partite di SuperLega in mobilità. NOW è l'alternativa senza vincoli.
                </p>
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-sm">
                    <Play size={14} className="text-green-600" />
                    <span>SuperLega su Sky Sport</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Play size={14} className="text-green-600" />
                    <span>VNL e competizioni</span>
                  </div>
                  <div className="flex items-center gap-2 text-sm">
                    <Play size={14} className="text-green-600" />
                    <span>Multi-dispositivo</span>
                  </div>
                </div>
                <div className="mt-4 pt-4 border-t border-gray-100">
                  <span className="text-lg font-bold text-gray-900">€ 34,99/mese</span>
                  <span className="text-sm text-gray-500 ml-2">Sky Sport</span>
                </div>
              </div>
            </div>

            {/* Comparison table */}
            <div className="mt-10 bg-white rounded-2xl shadow-lg border border-gray-100 overflow-hidden">
              <div className="bg-gradient-to-r from-purple-700 to-indigo-800 p-5 text-white">
                <h3 className="text-xl font-bold">Confronto piattaforme</h3>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase">Piattaforma</th>
                      <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase">SuperLega</th>
                      <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase">A1 Femm.</th>
                      <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase">Nazionale</th>
                      <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase">Prezzo</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    <tr>
                      <td className="px-4 py-3 font-medium">VBTV</td>
                      <td className="px-4 py-3 text-center text-green-600">✓ Tutte</td>
                      <td className="px-4 py-3 text-center text-green-600">✓ Tutte</td>
                      <td className="px-4 py-3 text-center text-green-600">✓ VNL</td>
                      <td className="px-4 py-3 text-center text-sm">€9,99/mese</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium">RaiPlay</td>
                      <td className="px-4 py-3 text-center text-yellow-600">~ 2/turno</td>
                      <td className="px-4 py-3 text-center text-yellow-600">~ 2/turno</td>
                      <td className="px-4 py-3 text-center text-green-600">✓ Tutte</td>
                      <td className="px-4 py-3 text-center text-sm font-bold text-green-700">Gratis</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium">DAZN</td>
                      <td className="px-4 py-3 text-center text-red-500">✗</td>
                      <td className="px-4 py-3 text-center text-green-600">✓ Selezionate</td>
                      <td className="px-4 py-3 text-center text-green-600">✓ Europei</td>
                      <td className="px-4 py-3 text-center text-sm">€29,99/mese</td>
                    </tr>
                    <tr>
                      <td className="px-4 py-3 font-medium">Sky Go / NOW</td>
                      <td className="px-4 py-3 text-center text-green-600">✓ Tutte</td>
                      <td className="px-4 py-3 text-center text-red-500">✗</td>
                      <td className="px-4 py-3 text-center text-green-600">✓ VNL</td>
                      <td className="px-4 py-3 text-center text-sm">€34,99/mese</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Footer */}
      <footer className="bg-gray-900 text-gray-400 py-8 mt-12">
        <div className="max-w-7xl mx-auto px-4 text-center">
          <p className="text-sm">
            🏐 Guida alla programmazione televisiva della pallavolo – Aggiornata al 2026
          </p>
          <p className="text-xs mt-2 text-gray-500">
            Le informazioni sono indicative. Verificare sempre sui siti ufficiali dei broadcaster per orari e canali aggiornati.
          </p>
        </div>
      </footer>
    </div>
  );
}
