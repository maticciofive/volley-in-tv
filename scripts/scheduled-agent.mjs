import { readFile, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { appendFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getRomeDateTime } from '../src/forecast.ts';
import { saveTeamSnapshots, SNAPSHOT_DAYS_AHEAD } from '../src/team-snapshots.ts';
import { mergeCalendarFromDate } from './calendar-merge.mjs';
import { getMatchdayWindow } from './matchday-window.mjs';
import { writeFeedManifest } from './feed-manifest.mjs';
import { matchesOfSeason } from '../src/seasons.ts';
import { serializeFeed } from './feed-file.mjs';
import { BACKUP_SCHEDULE, INTERVAL_SCHEDULE, shouldRefreshFeed } from './refresh-policy.mjs';

export function createOperationPlan(
  schedule,
  matches,
  now = new Date(),
  refreshCalendar = schedule !== INTERVAL_SCHEDULE,
) {
  const matchday = getMatchdayWindow(matches, now);
  return {
    matchday: Boolean(matchday),
    window: matchday,
    tasks: [
      ...(refreshCalendar
        ? [{ name: 'calendar', script: 'scripts/update-calendars.mjs', required: false }] : []),
      ...(matchday ? [
        { name: 'live-results', script: 'scripts/update-live-results.mjs', required: false },
        { name: 'worker-routes', script: 'scripts/verify-live-worker.mjs', required: false },
      ] : []),
      { name: 'set-points', script: 'scripts/update-set-points.mjs', required: false },
      { name: 'box-scores', script: 'scripts/update-box-scores.mjs', required: false },
      ...((schedule === '*/15 * * * *' || schedule === 'workflow_dispatch')
        ? [{ name: 'highlights', script: 'scripts/update-highlights.mjs', required: false }] : []),
      { name: 'validate-feed', script: 'scripts/validate-feed.mjs', required: true },
    ],
  };
}

function getTaskOutcomes(results = []) {
  return results
    .filter(result => result.name !== 'calendar')
    .map(({ name, success, attempt, output }) => ({
      name,
      success,
      attempt,
      ...(!success && { output }),
    }));
}

export function operationStatusChanged(previous, next) {
  if (!previous ||
      previous.matchday !== next.matchday ||
      previous.success !== next.success ||
      previous.lastCalendarAttemptAt !== next.lastCalendarAttemptAt ||
      previous.lastCalendarAttemptSuccess !== next.lastCalendarAttemptSuccess ||
      JSON.stringify(previous.window ?? null) !== JSON.stringify(next.window ?? null)) {
    return true;
  }
  return JSON.stringify(getTaskOutcomes(previous.results)) !==
    JSON.stringify(getTaskOutcomes(next.results));
}

async function runNode(script, retries = 3) {
  let last = '';
  for (let attempt = 1; attempt <= retries; attempt++) {
    const result = spawnSync(process.execPath, [script], {
      encoding: 'utf8',
      timeout: 180000,
      env: process.env,
    });
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}${result.error ? `${result.error.message}\n` : ''}`.trim();
    if (result.status === 0) return { success: true, attempt, output };
    last = output || `Processo terminato con stato ${result.status ?? 'sconosciuto'}`;
    if (attempt < retries) await delay(Math.min(1000 * 2 ** (attempt - 1), 10000));
  }
  return { success: false, attempt: retries, output: last };
}

async function readPreviousStatus(path) {
  try {
    const previous = JSON.parse(await readFile(path, 'utf8'));
    if (!previous || typeof previous !== 'object' || Array.isArray(previous) ||
        (previous.results !== undefined && !Array.isArray(previous.results))) {
      throw new Error('Lo stato degli aggiornamenti non è valido');
    }
    return previous;
  } catch (error) {
    if (error.code === 'ENOENT') return undefined;
    throw error;
  }
}

/** Legge un file dall'ultimo commit; il limite predefinito di spawnSync (1 MB) non basta per il feed. */
export function readCommittedFile(path, cwd) {
  const result = spawnSync('git', ['show', `HEAD:${path}`], {
    encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, cwd,
  });
  return result.status === 0 && result.stdout ? result.stdout : undefined;
}

async function restoreVerifiedFeed(matchesPath, manifestPath) {
  const matches = readCommittedFile('public/matches.json');
  const manifest = readCommittedFile('public/feed-manifest.json');
  if (matches === undefined || manifest === undefined) return false;
  await writeFile(matchesPath, matches);
  await writeFile(manifestPath, manifest);
  return (await runNode('scripts/validate-feed.mjs', 1)).success;
}

async function main() {
  const matchesPath = fileURLToPath(new URL('../public/matches.json', import.meta.url));
  const manifestPath = fileURLToPath(new URL('../public/feed-manifest.json', import.meta.url));
  const statusPath = fileURLToPath(new URL('../public/operation-status.json', import.meta.url));
  const previousStatus = await readPreviousStatus(statusPath);
  const feed = JSON.parse(await readFile(matchesPath, 'utf8'));
  if (!Array.isArray(feed.matches)) throw new Error('Feed calendario non valido');
  feed.matches = matchesOfSeason(feed.matches, feed.season);
  const schedule = process.env.SCHEDULE ?? 'workflow_dispatch';
  const startedAt = new Date();
  const preTaskMatches = saveTeamSnapshots(feed.matches, feed.matches, startedAt, feed.standings);
  const currentDate = getRomeDateTime(startedAt).slice(0, 10);
  const previousCalendarResult = previousStatus?.results?.find(result => result.name === 'calendar');
  const previousCalendarAttemptAt = previousStatus?.lastCalendarAttemptAt ??
    (previousCalendarResult ? previousStatus.checkedAt : undefined);
  const previousCalendarAttemptSuccess = previousStatus?.lastCalendarAttemptSuccess ??
    previousCalendarResult?.success;
  const refreshCalendar = shouldRefreshFeed(
    schedule, feed.generatedAt, startedAt.getTime(), previousCalendarAttemptAt,
  );
  const effectiveSchedule = schedule === BACKUP_SCHEDULE && !refreshCalendar
    ? INTERVAL_SCHEDULE : schedule;
  const plan = createOperationPlan(effectiveSchedule, feed.matches, startedAt, refreshCalendar);
  const results = [];

  for (const task of plan.tasks) {
    if (task.name === 'validate-feed') continue;
    const result = await runNode(task.script, 3);
    results.push({ name: task.name, ...result });
  }

  let validation = await runNode('scripts/validate-feed.mjs', 3);
  if (!validation.success) {
    const restored = await restoreVerifiedFeed(matchesPath, manifestPath);
    validation = restored
      ? { success: true, attempt: 1, output: 'Feed ripristinato dall’ultimo commit verificato.' }
      : { success: false, attempt: 2, output: 'Nessun feed verificato disponibile per il ripristino.' };
  }
  results.push({ name: 'validate-feed', ...validation });

  const refreshed = JSON.parse(await readFile(matchesPath, 'utf8'));
  // Al cambio di stagione le gare vecchie restano nell'archivio e non entrano nel calendario nuovo.
  const sameSeason = refreshed.season === feed.season;
  const matchesFromToday = saveTeamSnapshots(
    mergeCalendarFromDate(refreshed.matches, sameSeason ? feed.matches : [], currentDate),
    sameSeason ? preTaskMatches : [], new Date(), refreshed.standings, { daysAhead: SNAPSHOT_DAYS_AHEAD },
  );
  const matchesChanged = JSON.stringify(refreshed.matches) !== JSON.stringify(matchesFromToday);
  refreshed.matches = matchesFromToday;
  const failedTasks = results.filter(result => result.name !== 'validate-feed' && !result.success);
  const calendarResult = results.find(result => result.name === 'calendar');
  const lastCalendarAttemptAt = calendarResult
    ? startedAt.toISOString() : previousCalendarAttemptAt;
  const lastCalendarAttemptSuccess = calendarResult?.success ?? previousCalendarAttemptSuccess;
  const candidateStatus = {
    checkedAt: new Date().toISOString(),
    startedAt: startedAt.toISOString(),
    schedule: effectiveSchedule,
    matchday: plan.matchday,
    window: plan.window,
    success: validation.success,
    results,
    ...(lastCalendarAttemptAt && { lastCalendarAttemptAt }),
    ...(lastCalendarAttemptSuccess !== undefined && { lastCalendarAttemptSuccess }),
  };
  const statusChanged = operationStatusChanged(previousStatus, candidateStatus);
  const status = statusChanged ? candidateStatus : previousStatus;
  const calendarFailureUnrepaired = lastCalendarAttemptSuccess === false &&
    (!Number.isFinite(Date.parse(refreshed.generatedAt)) ||
      !Number.isFinite(Date.parse(lastCalendarAttemptAt)) ||
      Date.parse(refreshed.generatedAt) <= Date.parse(lastCalendarAttemptAt));
  const automationStale = !validation.success || failedTasks.length > 0 || calendarFailureUnrepaired;
  const automationStatus = refreshed.sourceStatus?.['automation:scheduled-agent'];
  const automationChanged = statusChanged || !automationStatus ||
    automationStatus.stale !== automationStale;
  if (automationChanged) {
    refreshed.sourceStatus = {
      ...(refreshed.sourceStatus ?? {}),
      'automation:scheduled-agent': {
        label: 'Supervisore aggiornamenti',
        updatedAt: statusChanged ? status.checkedAt : new Date().toISOString(),
        stale: automationStale,
        tasks: status.results,
        ...(lastCalendarAttemptAt && { lastCalendarAttemptAt }),
      },
    };
  }
  if (matchesChanged || automationChanged) {
    await writeFile(matchesPath, serializeFeed(refreshed));
  }
  if (statusChanged) await writeFile(statusPath, `${JSON.stringify(status, null, 2)}\n`);
  await writeFeedManifest(fileURLToPath(new URL('../public/', import.meta.url)));

  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `agent_success=${status.success ? 'true' : 'false'}\n`);
  }
  // Nel log va il giro appena eseguito, anche quando lo stato pubblicato resta quello precedente.
  console.log(JSON.stringify(candidateStatus, null, 2));
  if (!status.success) process.exitCode = 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch(error => {
    console.error(`Supervisore aggiornamenti: ${error}`);
    process.exitCode = 1;
  });
}
