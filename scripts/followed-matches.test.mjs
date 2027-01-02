import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FOLLOWED_MATCHES_KEY, followedMatchKey, readFollowedMatches, writeFollowedMatches } from '../src/followed-matches.ts';

const match = { id: '42', competition: 'a1f', date: '2026-10-10', home: 'Casa', away: 'Trasferta' };

test('stores and restores followed matches without duplicates', () => {
  const values = new Map();
  const storage = {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  assert.deepEqual(readFollowedMatches(storage), []);
  writeFollowedMatches(storage, [match, match]);
  assert.ok(values.has(FOLLOWED_MATCHES_KEY));
  assert.deepEqual(readFollowedMatches(storage), [match]);
  writeFollowedMatches(storage, []);
  assert.deepEqual(readFollowedMatches(storage), []);
});

test('keeps an identifier stable across a season but distinct from other seasons and competitions', () => {
  assert.equal(followedMatchKey(match), followedMatchKey({ ...match, date: '2027-04-20' }));
  assert.notEqual(followedMatchKey(match), followedMatchKey({ ...match, date: '2027-10-10' }));
  assert.notEqual(followedMatchKey(match), followedMatchKey({ ...match, competition: 'a2f' }));
});

test('reports malformed or inaccessible saved data', () => {
  assert.throws(() => readFollowedMatches({ getItem: () => '{' }), SyntaxError);
  assert.throws(() => readFollowedMatches({ getItem: () => '[{"id":42}]' }), /non validi/);
  assert.throws(() => readFollowedMatches({ getItem: () => { throw new Error('storage blocked'); } }), /storage blocked/);
  assert.throws(() => writeFollowedMatches({ setItem: () => { throw new Error('storage blocked'); } }, [match]), /storage blocked/);
});
