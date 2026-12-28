import { readFile, writeFile } from 'node:fs/promises';
import { appendFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getMatchdayWindow } from './matchday-window.mjs';
import { writeFeedManifest } from './feed-manifest.mjs';
import { BACKUP_SCHEDULE, shouldRefreshFeed } from './refresh-policy.mjs';

export function createOperationPlan(schedule, matches, now = new Date()) {
  const matchday = getMatchdayWindow(matches, now);
  const isInterval = schedule === '*/15 * * * *';
  return {
    matchday: Boolean(matchday),
    window: matchday,
    tasks: [
      ...(schedule !== '*/15 * * * *' || schedule === 'workflow_dispatch'
        ? [{ name: 'calendar', script: 'scripts/update-calendars.mjs', required: false }] : []),
      ...(matchday ? [
        { name: 'live-results', script: 'scripts/update-live-results.mjs', required: false },
        { name: 'worker-routes', script: 'scripts/verify-live-worker.mjs', required: false },
      ] : []),
      ...((schedule === '*/15 * * * *' || schedule === 'workflow_dispatch')
        ? [{ name: 'highlights', script: 'scripts/update-highlights.mjs', required: false }] : []),
      { name: 'validate-feed', script: 'scripts/validate-feed.mjs', required: true },
    ],
  };
}

function runNode(script, retries = 2) {
  let last;
  for (let attempt = 1; attempt <= retries; attempt++) {
    const result = spawnSync(process.execPath, [script], {
      encoding: 'utf8',
      timeout: 180000,
      env: process.env,
    });
    if (result.status === 0) return { success: true, attempt, output: `${result.stdout ?? ''}${result.stderr ?? ''}` };
    last = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
  }
  return { success: false, attempt: retries, output: last };
}

async function restoreVerifiedFeed(path, manifestPath, matchesPath) {
  const result = spawnSync('git', ['show', 'HEAD:public/matches.json'], { encoding: 'utf8' });
  if (result.status !== 0) return false;
  await writeFile(path, result.stdout);
  const manifest = spawnSync('git', ['show', 'HEAD:public/feed-manifest.json'], { encoding: 'utf8' });
  if (manifest.status === 0) await writeFile(manifestPath, manifest.stdout);
  const validation = runNode('scripts/validate-feed.mjs', 1);
  if (validation.success) return true;
  const matches = spawnSync('git', ['show', 'HEAD:public/matches.json'], { encoding: 'utf8' });
  return matches.status === 0 && Boolean(matches.stdout);
}

async function main() {
  const matchesPath = fileURLToPath(new URL('../public/matches.json', import.meta.url));
  const manifestPath = fileURLToPath(new URL('../public/feed-manifest.json', import.meta.url));
  const statusPath = fileURLToPath(new URL('../public/operation-status.json', import.meta.url));
  const feed = JSON.parse(await readFile(matchesPath, 'utf8'));
  if (!Array.isArray(feed.matches)) throw new Error('Feed calendario non valido');
  const schedule = process.env.SCHEDULE ?? 'workflow_dispatch';
  let effectiveSchedule = schedule;
  if (schedule === BACKUP_SCHEDULE &&
      !shouldRefreshFeed(schedule, feed.generatedAt, Date.now())) {
    effectiveSchedule = '*/15 * * * *';
  }
  const plan = createOperationPlan(effectiveSchedule, feed.matches);
  const startedAt = new Date();
  const results = [];

  for (const task of plan.tasks) {
    if (task.name === 'validate-feed') continue;
    const result = runNode(task.script, task.required ? 3 : 2);
    results.push({ name: task.name, ...result });
  }

  let validation = runNode('scripts/validate-feed.mjs', 2);
  if (!validation.success) {
    const restored = await restoreVerifiedFeed(matchesPath, manifestPath, matchesPath);
    validation = restored
      ? { success: true, attempt: 1, output: 'Feed ripristinato dall’ultimo commit verificato.' }
      : { success: false, attempt: 2, output: 'Nessun feed verificato disponibile per il ripristino.' };
  }
  results.push({ name: 'validate-feed', ...validation });

  await writeFeedManifest(fileURLToPath(new URL('../public/', import.meta.url)));
  const refreshed = JSON.parse(await readFile(matchesPath, 'utf8'));
  const failedTasks = results.filter(result => result.name !== 'validate-feed' && !result.success);
  refreshed.sourceStatus = {
    ...(refreshed.sourceStatus ?? {}),
    'automation:scheduled-agent': {
      label: 'Supervisore aggiornamenti',
      updatedAt: new Date().toISOString(),
      stale: !validation.success || failedTasks.length > 0,
      tasks: results,
    },
  };
  await writeFile(matchesPath, `${JSON.stringify(refreshed, null, 2)}\n`);

  const status = {
    checkedAt: new Date().toISOString(),
    startedAt: startedAt.toISOString(),
    schedule,
    matchday: plan.matchday,
    window: plan.window,
    success: validation.success,
    results,
  };
  await writeFile(statusPath, `${JSON.stringify(status, null, 2)}\n`);
  await writeFeedManifest(fileURLToPath(new URL('../public/', import.meta.url)));

  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `agent_success=${status.success ? 'true' : 'false'}\n`);
  }
  console.log(JSON.stringify(status, null, 2));
  if (!status.success) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(error => {
    console.error(`Supervisore aggiornamenti: ${error}`);
    process.exitCode = 1;
  });
}
