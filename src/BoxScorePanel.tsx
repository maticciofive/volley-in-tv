import type { ReactNode } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';

/** Voce «Statistiche e tabellino» della scheda gara, uguale per coppe europee e Serie A. */
export function BoxScorePanel({ matchId, open, onToggle, children }: {
  matchId: string; open: boolean; onToggle: () => void; children: ReactNode;
}) {
  const panel = `tabellino-${matchId}`;
  return (
    <>
      <button type="button" onClick={onToggle} aria-expanded={open} aria-controls={panel}
        className="mt-3 flex w-full items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-left text-sm font-semibold text-blue-900 hover:bg-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
        {open ? <ChevronUp size={12} /> : <ChevronDown size={12} />} Statistiche e tabellino
      </button>
      {open && <div id={panel} className="mt-2 rounded-lg border border-blue-100 bg-white px-3 py-3 text-sm text-gray-700">{children}</div>}
    </>
  );
}

/** Scelta fra gara intera (0) e singolo set. */
export function SetTabs({ sets, selected, onSelect }: { sets: number; selected: number; onSelect: (set: number) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label="Statistiche per set">
      {['Gara', ...Array.from({ length: sets }, (_, index) => `Set ${index + 1}`)].map((label, index) => (
        <button key={label} type="button" aria-pressed={selected === index} onClick={() => onSelect(index)}
          className={`min-h-9 rounded-full border px-3 text-xs font-semibold ${selected === index ? 'border-blue-700 bg-blue-700 text-white' : 'border-gray-200 bg-white text-blue-700'}`}>{label}</button>
      ))}
    </div>
  );
}
