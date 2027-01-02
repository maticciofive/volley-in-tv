import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';

export async function writeFeedManifest(outputDirectory = 'public/') {
  const feedPath = `${outputDirectory}matches.json`;
  const content = await readFile(feedPath);
  const feed = JSON.parse(content.toString('utf8'));
  const revision = createHash('sha256').update(content).digest('hex').slice(0, 16);
  const manifest = {
    revision,
    generatedAt: feed.generatedAt,
    matches: Array.isArray(feed.matches) ? feed.matches.length : 0,
  };
  await writeFile(
    `${outputDirectory}feed-manifest.json`,
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  return manifest;
}
