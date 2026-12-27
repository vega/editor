import {copyFile, mkdir, readFile, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {Buffer} from 'node:buffer';
import process from 'node:process';
import {loadImage} from 'canvas';

const [docs, destination] = process.argv.slice(2);
const examples = JSON.parse(await readFile(join(docs, '_data/examples.json'), 'utf8'));

await rm(destination, {recursive: true, force: true});
await mkdir(destination, {recursive: true});

for (const category of Object.values(examples)) {
  for (const {name} of category) {
    const source = join(docs, 'examples/img', `${name}.png`);
    try {
      const image = await readFile(source);
      if (!image.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) {
        throw new Error('not a PNG image');
      }
      await loadImage(image);
      await copyFile(source, join(destination, `${name}.vg.png`));
    } catch (error) {
      throw new Error(`Unable to copy thumbnail for Vega example ${name}: ${error.message}`, {cause: error});
    }
  }
}
