import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const routes = ['men', 'women', 'fipav'];
const results = [];
for (const route of routes) {
  try {
    const response = await fetch(`https://volley-in-tv-live-source.reportvolley.workers.dev/${route}`, {
      signal: AbortSignal.timeout(15000),
      cache: 'no-store',
    });
    const text = await response.text();
    let valid = false;
    try {
      const payload = JSON.parse(text);
      valid = response.status === 200 &&
        typeof payload === 'object' && payload !== null &&
        typeof payload.day === 'string' &&
        typeof payload.checkedAt === 'string';
    } catch {
      valid = false;
    }
    results.push({ route, status: response.status, success: valid });
  } catch (error) {
    results.push({
      route,
      status: 0,
      success: false,
      error: error instanceof Error ? error.message : String(error),
    });
  }
}
const status = {
  checkedAt: new Date().toISOString(),
  success: results.every(result => result.success),
  routes: results,
};
await writeFile(
  fileURLToPath(new URL('../public/live-worker-status.json', import.meta.url)),
  `${JSON.stringify(status, null, 2)}\n`,
);
console.log(JSON.stringify(status, null, 2));
