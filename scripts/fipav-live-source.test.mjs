import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseFipavLiveScore } from './fipav-live-source.mjs';

const fixture = {
  id: '42', codice_girone: 'abc', season: '2026', date: '2026-12-27',
  team1: { id: '123' }, team2: { id: '456' },
  serie: 'B', sesso: 'M', status: 'RUNNING', 'team1-setwin': 1, 'team2-setwin': 0,
};

test('separates live, provisional and official scores for the four FIPAV competitions', () => {
  const { matches, rejected } = parseFipavLiveScore({ matches: [
    fixture,
    { ...fixture, id: '43', serie: 'B1', sesso: 'F', status: 'END', 'team1-setwin': 3 },
    { ...fixture, id: '44', serie: 'B2', sesso: 'F', status: 'END', 'team2-setwin': 3, ris_ufficiale: '1' },
    { ...fixture, id: '45', serie: 'A3', sesso: 'F', status: 'running' },
    { ...fixture, id: '46', status: 'TO_START' },
    { ...fixture, id: '47', serie: 'A2', sesso: 'F' },
  ] });
  assert.deepEqual(matches.map(({ competition, status, official }) => ({ competition, status, official })), [
    { competition: 'bm', status: 'live', official: false },
    { competition: 'b1f', status: 'finished', official: false },
    { competition: 'b2f', status: 'finished', official: true },
    { competition: 'a3f', status: 'live', official: false },
  ]);
  assert.deepEqual(rejected, []);
});

test('rejects unknown status, invalid identities and impossible final scores explicitly', () => {
  const { matches, rejected } = parseFipavLiveScore({ matches: [
    { ...fixture, status: 'SUSPENDED' },
    { ...fixture, team2: { id: '123' } },
    { ...fixture, team1: { id: '9999' } },
    { ...fixture, status: 'END', 'team1-setwin': 2 },
    { ...fixture, status: 'END', 'team1-setwin': 3, 'team2-setwin': 3 },
    { ...fixture, season: '' },
  ] });
  assert.deepEqual(matches, []);
  assert.deepEqual(rejected.map(entry => entry.index), [0, 1, 2, 3, 4, 5]);
  assert.throws(() => parseFipavLiveScore({ matches: null }), /non valido/);
});
