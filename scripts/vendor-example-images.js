import {mkdir, readdir, readFile, rm, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {Buffer} from 'node:buffer';
import process from 'node:process';
import {loadImage} from 'canvas';

// Follow the gallery index so we ship only the thumbnails the editor displays.
// Use the editor's filenames and validate each PNG here so missing or broken
// images fail the build instead of leaving blank gallery tiles.
const [index, sourceDir, destination, extension] = process.argv.slice(2);
const gallery = JSON.parse(await readFile(index, 'utf8'));
const categories = extension === 'vl'
  ? Object.values(gallery).flatMap(group => Object.values(group))
  : Object.values(gallery);
const names = new Set(categories.flat().map(example => example.name));
const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const overrideDir = join(import.meta.dirname, 'thumbnail-overrides');
const overrides = new Set(await readdir(overrideDir).catch(error => {
  if (error.code === 'ENOENT') return [];
  throw error;
}));

await rm(destination, {recursive: true, force: true});

try {
  await mkdir(destination, {recursive: true});
  for (const name of names) {
    const filename = `${name}.${extension}.png`;
    const source = overrides.has(filename)
      ? join(overrideDir, filename)
      : join(sourceDir, `${name}.png`);
    try {
      const image = await readFile(source);
      if (!image.subarray(0, 8).equals(pngSignature)) {
        throw new Error('not a PNG image');
      }
      await loadImage(image);
      await writeFile(join(destination, filename), image);
    } catch (error) {
      throw new Error(`Unable to copy thumbnail for ${name} (${extension}): ${error.message}`, {cause: error});
    }
  }
} catch (error) {
  await rm(destination, {recursive: true, force: true});
  throw error;
}
