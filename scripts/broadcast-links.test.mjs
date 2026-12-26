import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getBroadcastUrl } from '../src/broadcast-links.ts';

test('links known broadcaster names to their official services', () => {
  assert.equal(getBroadcastUrl('DAZN', 'match', 'a1f'), 'https://www.dazn.com/it-IT');
  assert.equal(getBroadcastUrl('raiplay', 'match', 'a1f'), 'https://www.raiplay.it/dirette/raisport');
  assert.equal(getBroadcastUrl('Volleyball World TV', 'match', 'a1f'), 'https://tv.volleyballworld.com/');
  assert.equal(getBroadcastUrl('YouTube LegaVolley', 'match', 'a3m'), 'https://www.youtube.com/@LegaVolley');
  assert.equal(getBroadcastUrl('AWSN', 'match', 'a1f'), 'https://www.awsn.tv/');
  assert.equal(getBroadcastUrl('tiktok-lvf', 'match', 'a1f'), 'https://www.tiktok.com/@legavolleyfemminile');
});

test('only resolves a generic YouTube label when the source identifies LVF', () => {
  assert.equal(getBroadcastUrl('YouTube', 'lvf-a2f-123', 'a2f'), 'https://www.youtube.com/@legavolleyfemminile/streams');
  assert.equal(getBroadcastUrl('YouTube', 'match', 'a2f'), undefined);
  assert.equal(getBroadcastUrl('YouTube', 'lvf-bm-123', 'bm'), undefined);
  assert.equal(getBroadcastUrl('unknown', 'match', 'a1f'), undefined);
  assert.equal(getBroadcastUrl('constructor', 'match', 'a1f'), undefined);
});
