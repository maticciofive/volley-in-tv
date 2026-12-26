import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatMatchUpdate, getMatchUpdate } from '../src/match-update.ts';

const status = (updatedAt, stale = false) => ({ label: 'Fonte', updatedAt, stale });

test('uses the oldest applicable source for mixed and retained match data', () => {
  const statuses = {
    'calendar:B:M:A': status('2026-12-25T10:00:00Z', true),
    'pallavolo-calendar:B:M:A': status('2026-12-26T09:00:00Z'),
    'calendar:B:M:B': status('2026-12-01T10:00:00Z', true),
  };
  assert.equal(getMatchUpdate({ id: 'fipav-B-M-A-1', competition: 'bm', group: 'A' }, statuses), '2026-12-25T10:00:00Z');
  assert.equal(formatMatchUpdate('2026-12-25T10:00:00Z'), '25/12/26 - 11:00');
});

test('selects tournament sources separately and does not invent an unknown date', () => {
  const statuses = {
    'cups:lega-f': status('2026-12-26T09:00:00Z'),
    'league:a1f': status('2026-12-25T09:00:00Z'),
  };
  assert.equal(getMatchUpdate({ id: 'lvf-a1f-1', competition: 'a1f', tournament: 'Coppa Italia' }, statuses), '2026-12-26T09:00:00Z');
  assert.equal(getMatchUpdate({ id: 'unknown', competition: 'bm', group: 'A' }, statuses), undefined);
});
