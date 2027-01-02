import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { writeFeedManifest } from './feed-manifest.mjs';

test('writes a stable feed manifest tied to the public calendar payload', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'volley-feed-'));
  try {
    await writeFile(join(directory, 'matches.json'), JSON.stringify({
      generatedAt: '2026-12-27T22:20:11.196Z',
      matches: [{ id: 'match-1' }],
      standings: [],
    }));
    const first = await writeFeedManifest(directory.endsWith('/') ? directory : `${directory}/`);
    const second = await writeFeedManifest(directory.endsWith('/') ? directory : `${directory}/`);
    assert.equal(first.revision, second.revision);
    assert.match(first.revision, /^[a-f0-9]{16}$/);
    assert.equal(first.matches, 1);
    const manifest = JSON.parse(await readFile(join(directory, 'feed-manifest.json'), 'utf8'));
    assert.deepEqual(manifest, first);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});
