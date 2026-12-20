import * as defaultVega from 'vega';
import defaultSchema from 'vega/vega-schema.json';
import addProjections from './addProjections.js';
import {isExactVersion, loadBundle, loadSchema, releaseUrl} from './release.js';
import {createValidator} from './validate.js';

export type Vega = typeof defaultVega;

// 6.3.0 contains the 5.33.1 build. The others shipped without build artifacts.
const invalidBuilds = new Set(['6.1.0', '6.1.1', '6.3.0', '6.4.1']);

export function isSupportedVersion(version: unknown): version is string {
  return isExactVersion(version, '>=5.8.0', invalidBuilds);
}

function createRuntime(vega: Vega, schema: object) {
  const validate = createValidator(schema);
  addProjections(vega.projection);
  const major = vega.version.split('.')[0];
  return {vega, schema, schemaUrl: `https://vega.github.io/schema/vega/v${major}.json`, validate};
}

export const defaultRuntime = createRuntime(defaultVega, defaultSchema);
export type VegaRuntime = typeof defaultRuntime;

export async function loadVegaRelease(version: string): Promise<VegaRuntime> {
  if (!isSupportedVersion(version)) {
    throw new Error('Unsupported Vega version.');
  }
  const base = releaseUrl('vega', version);
  const [vega, schema] = await Promise.all([
    // 5.16.0 shipped a global script without AMD support so dynamically import instead
    version === '5.16.0' ? import(/* @vite-ignore */ `${base}/+esm`) : loadBundle<Vega>(`${base}/build/vega.min.js`),
    loadSchema(`${base}/build/vega-schema.json`),
  ]);
  if (vega.version !== version || !vega.View || !vega.parse) {
    throw new Error(`The Vega ${version} module is unavailable.`);
  }
  return createRuntime(vega, schema);
}
