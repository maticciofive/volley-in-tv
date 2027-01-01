import { Moon, Sun, SunMoon } from 'lucide-react';
import { useState } from 'react';
import { readThemeMode, saveThemeMode, THEME_MODES, type ThemeMode } from './theme';

const names: Record<ThemeMode, string> = {
  auto: 'Tema automatico: segue il telefono ed è scuro dalle 20 alle 7',
  light: 'Tema sempre chiaro',
  dark: 'Tema sempre scuro',
};
const icons = { auto: SunMoon, light: Sun, dark: Moon };

export function ThemeButton({ onChange }: { onChange: (message: string) => void }) {
  const [mode, setMode] = useState<ThemeMode>(() => typeof window === 'undefined' ? 'auto' : readThemeMode());
  const Icon = icons[mode];
  return (
    <button
      type="button"
      onClick={() => {
        const next = THEME_MODES[(THEME_MODES.indexOf(mode) + 1) % THEME_MODES.length];
        setMode(next);
        saveThemeMode(next);
        onChange(names[next]);
      }}
      className="p-2.5 bg-white/10 rounded-xl hover:bg-white/20 transition-colors"
      title={names[mode]}
      aria-label={`${names[mode]}. Tocca per cambiare`}
    >
      <Icon size={20} />
    </button>
  );
}
