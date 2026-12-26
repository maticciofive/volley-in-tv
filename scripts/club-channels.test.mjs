import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getClubChannelUrl } from '../src/club-channels.ts';

test('links the verified club channel by competition and team ID', () => {
  assert.equal(getClubChannelUrl('superlega', '7290', '2026-10-18'), 'https://www.youtube.com/channel/UCaqDD5gvrybIDsgltOQdzog');
  assert.equal(getClubChannelUrl('bm', '10411', '2027-01-18'), 'https://www.youtube.com/@BassanoVolley');
  assert.equal(getClubChannelUrl('a3f', '11493', '2026-10-18'), 'https://www.youtube.com/@newvolleyripalta');
  assert.equal(getClubChannelUrl('b1f', '11601', '2026-10-18'), 'https://www.youtube.com/@OrlandinaVolleyFemminile');
});

test('does not confuse similarly named teams or apply links to an unknown competition', () => {
  assert.equal(getClubChannelUrl('a3f', '11490', '2026-10-18'), 'https://www.youtube.com/@MODENAVOLLEY66');
  assert.equal(getClubChannelUrl('a3f', '11468', '2026-10-18'), 'https://www.youtube.com/channel/UClSseriWKA6dDuKStVhIzVw');
  assert.equal(getClubChannelUrl('a3f', 'unknown', '2026-10-18'), undefined);
  assert.equal(getClubChannelUrl('bm', '7290', '2026-10-18'), undefined);
  assert.equal(getClubChannelUrl('unknown', '7290', '2026-10-18'), undefined);
  assert.equal(getClubChannelUrl('superlega', undefined, '2026-10-18'), undefined);
});

test('does not use a channel association outside the 2026/27 season', () => {
  assert.equal(getClubChannelUrl('superlega', '7290', '2026-07-31'), undefined);
  assert.equal(getClubChannelUrl('superlega', '7290', '2026-08-01'), 'https://www.youtube.com/channel/UCaqDD5gvrybIDsgltOQdzog');
  assert.equal(getClubChannelUrl('superlega', '7290', '2027-07-31'), 'https://www.youtube.com/channel/UCaqDD5gvrybIDsgltOQdzog');
  assert.equal(getClubChannelUrl('superlega', '7290', '2027-08-01'), undefined);
});
