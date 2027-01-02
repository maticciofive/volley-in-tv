import { readFile } from 'node:fs/promises';
import { appendFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { getMatchdayWindow } from './matchday-window.mjs';

async function main() {
  const path = fileURLToPath(new URL('../public/matches.json', import.meta.url));
  const feed = JSON.parse(await readFile(path, 'utf8'));
  if (!Array.isArray(feed.matches)) throw new Error('Feed calendario non valido');
  const window = getMatchdayWindow(feed.matches);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `matchday_active=${window ? 'true' : 'false'}\n`);
  }
  if (window) {
    console.log(`Sessione risultati attiva: ${window.day}, ${window.firstTime}-${window.lastTime}`);
  } else {
    console.log('Sessione risultati fuori giornata: nessun controllo risultati.');
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
