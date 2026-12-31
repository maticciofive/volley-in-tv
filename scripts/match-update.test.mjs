import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatMatchUpdate, getMatchUpdate } from '../src/match-update.ts';

const status = (updatedAt, stale = false) => ({ label: 'Fonte', updatedAt, stale });

test('uses the latest reading when the backup source replaces the Serie B calendar', () => {
  const statuses = {
    'calendar:B:M:A': status('2026-12-25T10:00:00Z', true),
    'pallavolo-calendar:B:M:A': status('2026-12-26T09:00:00Z'),
    'calendar:B:M:B': status('2026-12-01T10:00:00Z', true),
  };
  assert.equal(getMatchUpdate({ id: 'fipav-B-M-A-1', competition: 'bm', group: 'A' }, statuses), '2026-12-26T09:00:00Z');
  assert.equal(getMatchUpdate({ id: 'fipav-B-M-B-1', competition: 'bm', group: 'B' }, statuses), '2026-12-01T10:00:00Z');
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

test('includes the official legacy source date when its match details are used', () => {
  const statuses = {
    'calendar:A1:M:U': status('2026-12-26T09:00:00Z'),
    'league-legacy:A1:M:U': status('2026-12-25T09:00:00Z', true),
    'cups:lega-m': status('2026-12-26T09:00:00Z'),
    'cups:lega-m-legacy:1015': status('2026-12-25T09:00:00Z', true),
  };
  const detailUrl = 'https://ww2.legavolley.it/Tabellino.asp?IdGara=42';
  assert.equal(getMatchUpdate({ id: 'fipav-A1-M-U-1', competition: 'superlega', group: 'U', detailUrl }, statuses), '2026-12-25T09:00:00Z');
  assert.equal(getMatchUpdate({ id: 'legavolley-cup-1015-42', competition: 'superlega', tournament: 'Coppa Italia', detailUrl }, statuses), '2026-12-25T09:00:00Z');
});
