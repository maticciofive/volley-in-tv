import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { isDarkTheme } from '../src/theme.ts';

test('chooses the theme from the saved choice, the device and the hour', async () => {
  const page = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const script = /<script>([\s\S]*?)<\/script>/.exec(page)[1];
  // La pagina applica la stessa regola prima di caricare l'app.
  const early = (mode, device, hour) => {
    let dark = false;
    new Function('localStorage', 'matchMedia', 'document', 'Date', script)(
      { getItem: () => mode === 'auto' ? null : mode }, () => ({ matches: device }),
      { documentElement: { classList: { add: () => { dark = true; } }, style: {} } }, class { getHours() { return hour; } });
    return dark;
  };
  for (const mode of ['auto', 'light', 'dark']) for (const device of [true, false]) for (let hour = 0; hour < 24; hour++) {
    assert.equal(early(mode, device, hour), isDarkTheme(mode, device, hour), `${mode} ${device} ${hour}`);
  }
  assert.deepEqual([isDarkTheme('auto', false, 12), isDarkTheme('auto', true, 12), isDarkTheme('auto', false, 20), isDarkTheme('auto', false, 6), isDarkTheme('auto', false, 7),
    isDarkTheme('light', true, 23), isDarkTheme('dark', false, 12)], [false, true, true, true, false, false, true]);
});
