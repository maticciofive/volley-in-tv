import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parsePallavoloCalendar, parsePallavoloStandings } from './pallavolo-source.mjs';

const normalize = value => value.toLowerCase().replace(/\s+/g, ' ').trim();
const text = value => value.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim();
const previous = Array.from({ length: 26 }, (_, index) => ({
  id: String(index + 1), round: `Giornata ${index + 1} - Girone A`,
  date: '2026-10-17', time: '18:00', home: 'Squadra A', away: 'Squadra B',
}));
const makePage = (home = 'Squadra A') => `stagione 2026/27${previous.map((match, index) => `
  <section class="pcn-calendar__round"><h3><span>${index + 1}ª giornata</span></h3>
  ${index === 0
    ? `<div class="pcn-calendar__match pcn-calendar__match--completed">
        <strong class="pcn-calendar__completed-team pcn-calendar__completed-home">${home}</strong>
        <strong class="pcn-calendar__completed-team pcn-calendar__completed-away">Squadra B</strong>
        <span class="pcn-calendar__completed-score">3-1</span>
        <span class="pcn-calendar__completed-sets">(25-20, 20-25, 25-18, 25-22)</span></div>`
    : `<div class="pcn-calendar__match"><time class="pcn-calendar__date" datetime="2027-01-09 20:30:00"></time>
        <strong class="pcn-calendar__team">Squadra A</strong>
        <strong class="pcn-calendar__team pcn-calendar__team--away">Squadra B</strong></div>`}
  </section>`).join('')}`;

test('updates verified results and schedules without losing match identities', () => {
  const matches = parsePallavoloCalendar(makePage(), previous, 2026, normalize, text);
  assert.equal(matches[0].id, '1');
  assert.equal(matches[0].result.homeSets, 3);
  assert.equal(matches[0].result.setPoints.length, 4);
  assert.equal(matches[1].date, '2027-01-09');
  assert.equal(matches[1].time, '20:30');
});

test('rejects unknown teams and incomplete calendars instead of guessing', () => {
  assert.throws(() => parsePallavoloCalendar(makePage('Altra squadra'), previous, 2026, normalize, text), /non associabile/);
  assert.throws(() => parsePallavoloCalendar('stagione 2026/27', previous, 2026, normalize, text), /incompleto/);
});

test('skips empty rows where both sides rest', () => {
  const empty = `<div class="pcn-calendar__match"><strong class="pcn-calendar__team">RIPOSA</strong>
    <strong class="pcn-calendar__team pcn-calendar__team--away">RIPOSA</strong></div></section>`;
  const matches = parsePallavoloCalendar(makePage().replaceAll('</section>', empty), previous, 2026, normalize, text);
  assert.deepEqual(matches.map(match => match.id), previous.map(match => match.id));
});

test('preserves existing set scores only when the match result is unchanged', () => {
  const withResult = [{ ...previous[0], result: { homeSets: 3, awaySets: 1, setPoints: [{ home: 25, away: 20 }] } }, ...previous.slice(1)];
  const html = makePage().replace('<span class="pcn-calendar__completed-sets">(25-20, 20-25, 25-18, 25-22)</span>', '');
  const matches = parsePallavoloCalendar(html, withResult, 2026, normalize, text);
  assert.deepEqual(matches[0].result.setPoints, withResult[0].result.setPoints);
  const changed = parsePallavoloCalendar(html.replace('3-1</span>', '3-0</span>'), withResult, 2026, normalize, text);
  assert.equal(changed[0].result.setPoints, undefined);
});

test('matches standings by team and retains the source timestamp', () => {
  const table = { teams: [{ id: 'a', name: 'Squadra A', recent: [] }] };
  const html = `stagione 2026/27 <section class="pcn-calendar__standings">
    Ultimo aggiornamento ore <time datetime="2026-12-26T08:08:11+00:00"></time>
    <table><tbody><tr><td>1</td><td>Squadra A</td><td>12</td><td>5</td><td>4</td><td>1</td></tr></tbody></table>
    </section>`;
  const result = parsePallavoloStandings(html, table, 2026, normalize, text);
  assert.equal(result.updatedAt, '2026-12-26T08:08:11+00:00');
  assert.deepEqual(result.table.teams[0], { id: 'a', name: 'Squadra A', recent: [], position: 1, points: 12, played: 5, won: 4, lost: 1 });
});
