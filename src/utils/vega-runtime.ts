import * as defaultVega from 'vega';
import defaultSchema from 'vega/vega-schema.json';
import {gt} from 'semver';
import addProjections from './addProjections.js';
import {fetchRelease, isExactVersion} from './release.js';
import {createValidator} from './validate.js';

export type Vega = typeof defaultVega;

// 6.3.0 contains the 5.33.1 build. The others shipped without build artifacts.
const invalidBuilds = new Set(['6.1.0', '6.1.1', '6.3.0', '6.4.1']);

export function isSupportedVersion(version: unknown): version is string {
  return isExactVersion(version, '>=5.8.0', invalidBuilds);
}

export function createRuntime(vega: Vega, schema: object) {
  const validate = createValidator(schema);
  addProjections(vega.projection);
  const major = vega.version.split('.')[0];
  return {vega, schema, schemaUrl: `https://vega.github.io/schema/vega/v${major}.json`, validate};
}

export const defaultRuntime = createRuntime(defaultVega, defaultSchema);
export type VegaRuntime = typeof defaultRuntime;

export async function loadLatestVega(signal: AbortSignal): Promise<VegaRuntime> {
  const response = await fetch('https://data.jsdelivr.com/v1/package/npm/vega', {
    signal: AbortSignal.any([signal, AbortSignal.timeout(5000)]),
  });
  if (!response.ok) {
    throw new Error(`Could not look up the latest Vega release (HTTP ${response.status}).`);
  }
  const {tags} = await response.json();
  const version = tags?.latest;
  if (!isSupportedVersion(version) || !gt(version, defaultVega.version)) {
    return defaultRuntime;
  }
  signal.throwIfAborted();
  return loadVegaRelease(version);
}

export async function loadVegaRelease(version: string): Promise<VegaRuntime> {
  if (!isSupportedVersion(version)) {
    throw new Error('Unsupported Vega version.');
  }
  const {module, schema} = await fetchRelease<Vega>(
    'vega',
    version,
    // 5.16.0 shipped a global script without AMD support so dynamically import instead
    version === '5.16.0' ? (base) => import(/* @vite-ignore */ `${base}/+esm`) : undefined,
  );
  return createRuntime(module, schema);
}
