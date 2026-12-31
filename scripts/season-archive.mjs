import { mkdir, readdir, writeFile } from 'node:fs/promises';
import { writeFeedManifest } from './feed-manifest.mjs';

/** Conserva l'anno sportivo concluso prima che il calendario passi a quello nuovo. */
export async function archiveSeason(outputDirectory, season, content) {
  if (!Number.isInteger(season)) throw new Error('Anno sportivo da archiviare non riconosciuto');
  const folder = `${outputDirectory}seasons/${season}/`;
  await mkdir(folder, { recursive: true });
  await writeFile(`${folder}matches.json`, content);
  await writeFeedManifest(folder);
}

export async function listArchivedSeasons(outputDirectory) {
  try {
    return (await readdir(`${outputDirectory}seasons`, { withFileTypes: true }))
      .filter(entry => entry.isDirectory() && /^\d{4}$/.test(entry.name))
      .map(entry => Number(entry.name)).sort((a, b) => a - b);
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}
