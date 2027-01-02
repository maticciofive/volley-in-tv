export const THEME_KEY = 'volley-in-tv-theme';
export const THEME_MODES = ['auto', 'light', 'dark'] as const;
export type ThemeMode = typeof THEME_MODES[number];

/** Automatico: scuro se lo è il dispositivo, e comunque di sera e di notte (20-7). */
export function isDarkTheme(mode: ThemeMode, deviceDark: boolean, hour: number): boolean {
  if (mode !== 'auto') return mode === 'dark';
  return deviceDark || hour >= 20 || hour < 7;
}

export function readThemeMode(): ThemeMode {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    return THEME_MODES.find(mode => mode === saved) ?? 'auto';
  } catch {
    return 'auto';
  }
}

/** La prima applicazione avviene in index.html, prima che la pagina si disegni. */
export function applyTheme(): void {
  const dark = isDarkTheme(readThemeMode(), window.matchMedia('(prefers-color-scheme: dark)').matches, new Date().getHours());
  document.documentElement.classList.toggle('scuro', dark);
  // Colore messo da index.html solo per il primo istante.
  document.documentElement.style.removeProperty('background-color');
}

export function saveThemeMode(mode: ThemeMode): void {
  try {
    window.localStorage.setItem(THEME_KEY, mode);
  } catch (error) {
    console.warn('Tema non salvato:', error);
  }
  applyTheme();
}

/** Segue i cambi del dispositivo e l'orario anche se l'app resta aperta. */
export function startTheme(): void {
  applyTheme();
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', applyTheme);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') applyTheme(); });
  window.setInterval(applyTheme, 60_000);
}
