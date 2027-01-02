import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { attackEfficiency, hasLeagueBoxScore, readLeagueBoxScore } from '../src/league-box-score.ts';
import { boxScoreSource, parseLeagueBoxScore } from './league-box-score.mjs';
import { updateBoxScores } from './update-box-scores.mjs';

const match = { id: 'fipav-A3-M-B-1261', date: '2026-12-27', time: '19:00', competition: 'a3m', home: 'BCC TECBUS CASTELLANAGROTTE BA',
  away: 'GREEN VOLLEY GALATONE LE', result: { homeSets: 3, awaySets: 0 }, detailUrl: 'https://ww2.legavolley.it/Tabellino.asp?IdGara=41014' };
const cells = values => values.map(value => `<td align="center">${value}</td>`).join('\n');
const row = values => `<tr>${cells(values)}</tr>`;
// Modello ufficiale ridotto: le tabelle femminili non hanno il voto, quelle di A3 hanno le invasioni a muro.
const team = (name, { vote, net }) => {
  const extra = net ? ['5'] : [];
  return `<table><tr><th>${name}</th>${vote ? '<th>Voto</th>' : ''}<th>SET</th></tr>
  <tr><th>Allenatore</th>${['1', '2', '3', '4', '5', 'Tot', 'BP', 'VP', '', 'Err', 'Pt', '', 'Err', 'Pos%', 'Prf%', '', 'Err', 'Mur', 'Pt', 'Pt%', ...(net ? ['Inv'] : []), 'Pt'].map(value => `<th>${value}</th>`).join('')}</tr>
  ${row(['5', 'Rossi Anna (C)', ...(vote ? ['.'] : []), '5', '5', '5', '&nbsp;', '', '12', '3', '-2', '20', '4', '2', '31', '1', '58%', '13%', '20', '2', '3', '9', '45%', ...extra, '1'])}
  ${row(['7', 'Bianchi Eva (L)', ...(vote ? ['.'] : []), '*', '', '', '', '', ...Array(net ? 17 : 16).fill('.')])}
  ${row(['8', 'Mai Entrata', ...(vote ? ['.'] : []), '', '', '', '', '', ...Array(net ? 17 : 16).fill('.')])}
  <tr><td colspan="8">Totali squadra</td>${cells(['12', '3', '-2', '20', '4', '2', '31', '1', '58%', '13%', '20', '2', '3', '9', '45%', ...extra, '1'])}</tr>
  <tr><th>Punti Vinti</th><th>Bat</th></tr>
  ${[1, 2, 3].map(set => row([`${set}&#176; Set`, '1', '3', '.', `${set + 3}`, '8', '1', '1', '10', '.', '50%', '10%', '7', '1', '1', '3', '43%', ...extra, '.'])).join('')}</table>`;
};
const page = (options, { home = 'BCC Tecbus Castellana Grotte', away = 'Green Volley Galatone', stats = true } = {}) => `<table>
  <tr><td class="DettaglioA">${home}</td> <td class="HighCol">3</td></tr><tr><td class="DettaglioA">${away}</td> <td class="HighCol">0</td></tr></table>
  <table><tr><th>Data</th><th>Ora</th></tr><tr><td>27/12/2026</td><td>19:00</td></tr></table>
  <table><tr><th>Set</th><th>Durata</th><th>Parziali</th><th>Punteggio</td></tr>
  ${[1, 2, 3].map(set => row([set, "26'", '7-8', '25-20'])).join('')}<tr><th>TOT</th><td>01:16</td></tr></table>
  ${stats ? team(home, options) + team(away, options) : ''}`;

test('reads team, set and player statistics from every layout of the league box score', () => {
  for (const options of [{ vote: true, net: true }, { vote: true, net: false }, { vote: false, net: false }]) {
    const box = parseLeagueBoxScore(page(options), match, boxScoreSource(match).url);
    assert.equal(box.minutes, 76);
    assert.equal(box.sets.length, 3);
    assert.equal(box.total.home.opponentErrors, 15);
    assert.deepEqual([box.total.away.spikes, box.total.away.blocks, box.total.away.receptionPct], [9, 1, 58]);
    assert.deepEqual([box.sets[1].home.spikes, box.sets[1].home.serves, box.sets[1].home.blocks], [3, 8, 0]);
    assert.deepEqual(box.players.home.map(player => [player.number, player.name, player.libero]), [[5, 'Rossi Anna', undefined], [7, 'Bianchi Eva', true]]);
    assert.equal(box.players.home[0].balance, -2);
    assert.equal(attackEfficiency(box.players.home[0]), 20);
    assert.deepEqual(readLeagueBoxScore(JSON.parse(JSON.stringify(box))), box);
  }
});

test('refuses another match and waits for unpublished statistics', () => {
  const options = { vote: true, net: false };
  assert.throws(() => parseLeagueBoxScore(page(options, { home: 'Itas Trentino' }), match, ''));
  assert.throws(() => parseLeagueBoxScore(page(options), { ...match, date: '2026-12-20' }, ''));
  assert.equal(parseLeagueBoxScore(page(options, { stats: false }), match, ''), undefined);
  assert.equal(parseLeagueBoxScore(page(options), { ...match, result: { homeSets: 3, awaySets: 1 } }, ''), undefined);
});

test('uses the official source of each league and leaves out the women A3', () => {
  const women = { ...match, id: 'lvf-a1f-3106', competition: 'a1f', detailUrl: 'https://www.legavolleyfemminile.it/match-center/748087/' };
  assert.equal(boxScoreSource(match).url, 'https://ww2.legavolley.it/TabellinoGara.asp?IdGara=41014');
  assert.equal(boxScoreSource(women).url, 'https://ww5.legavolleyfemminile.it/TabellinoGara_i.asp?IdGara=748087');
  assert.deepEqual([match, women].map(hasLeagueBoxScore), [true, true]);
  for (const other of [{ ...women, competition: 'a3f' }, { ...match, id: 'cev-x-1' }]) {
    assert.equal(boxScoreSource(other), undefined);
    assert.equal(hasLeagueBoxScore(other), false);
  }
});

test('saves one file per match and rereads the provisional one once', async () => {
  const directory = `${await mkdtemp(join(tmpdir(), 'box-'))}/`;
  let requests = 0;
  const update = (day, load = async () => page({ vote: true, net: true })) => updateBoxScores(directory, [match], {
    now: new Date(`${day}T21:30:00Z`), load: async url => { requests++; return load(url); } });
  try {
    assert.equal(await update('2026-12-27'), 1);
    assert.equal(await update('2026-12-27'), 0);
    assert.equal(requests, 1);
    assert.equal(await update('2026-12-28', async () => { throw new Error('HTTP 500'); }), 0);
    assert.equal(JSON.parse(await readFile(`${directory}2026/${match.id}.json`, 'utf8')).readOn, '2026-12-27');
    assert.equal(await update('2026-12-28'), 1);
    assert.equal(await update('2026-12-29'), 0);
    assert.equal(requests, 3);
  } finally {
    await rm(directory, { recursive: true });
  }
});
