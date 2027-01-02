import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyVenueChanges } from './venue-changes.mjs';

const match = { competition: 'a2m', homeTeamId: '10439', awayTeamId: '10027', date: '2027-01-02', venue: 'PAL.B - PALAVESUVIO, PONTICELLI' };
const venueOf = changes => applyVenueChanges([{ ...match, ...changes }])[0].venue;

test('moves Union Napoli home matches to Aversa only in the announced period', () => {
  assert.equal(venueOf({}), 'PALAJACAZZI, AVERSA');
  assert.equal(venueOf({ date: '2027-02-01' }), 'PALAJACAZZI, AVERSA');
  assert.equal(venueOf({ date: '2027-02-13' }), 'PALAJACAZZI, AVERSA (DA CONFERMARE)');
  for (const date of ['2026-12-19', '2027-02-20']) assert.equal(venueOf({ date }), match.venue);
});

test('leaves away matches and any other officially published venue untouched', () => {
  assert.equal(venueOf({ homeTeamId: '11466', awayTeamId: '10439', venue: 'PALASAVELLI, PORTO SAN GIORGIO' }), 'PALASAVELLI, PORTO SAN GIORGIO');
  assert.equal(venueOf({ venue: 'PalaBarbuto Napoli (NA)' }), 'PalaBarbuto Napoli (NA)');
  assert.equal(venueOf({ tournament: 'Coppa Italia A2' }), match.venue);
});
