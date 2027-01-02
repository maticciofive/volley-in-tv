import { createHash } from 'node:crypto';
import { readdir, readFile, writeFile } from 'node:fs/promises';

export async function writeFeedManifest(outputDirectory = 'public/') {
  const feedPath = `${outputDirectory}matches.json`;
  const content = await readFile(feedPath);
  const feed = JSON.parse(content.toString('utf8'));
  const revision = createHash('sha256').update(content).digest('hex').slice(0, 16);
  const boxScores = await readdir(`${outputDirectory}box-scores`, { recursive: true }).then(files => files.filter(file => file.endsWith('.json')).length, () => 0);
  const manifest = {
    revision,
    generatedAt: feed.generatedAt,
    matches: Array.isArray(feed.matches) ? feed.matches.length : 0,
    // Un tabellino nuovo va pubblicato anche se il calendario non cambia.
    ...(boxScores > 0 && { boxScores }),
  };
  await writeFile(
    `${outputDirectory}feed-manifest.json`,
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  return manifest;
}
