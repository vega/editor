import * as defaultVega from 'vega';
import defaultSchema from 'vega/vega-schema.json';
import {satisfies, valid} from 'semver';
import {loader} from '@monaco-editor/react';
import addProjections from './addProjections.js';
import {createValidator} from './validate.js';

export type Vega = typeof defaultVega;

// 6.3.0 contains the 5.33.1 build. The others shipped without build artifacts.
const invalidBuilds = new Set(['6.1.0', '6.1.1', '6.3.0', '6.4.1']);

// Only exact releases can become part of a module URL
export function isSupportedVersion(version: unknown): version is string {
  return (
    typeof version === 'string' &&
    valid(version) === version &&
    satisfies(version, '>=5.8.0') &&
    !invalidBuilds.has(version)
  );
}

function createRuntime(vega: Vega, schema: object) {
  const validate = createValidator(schema);
  addProjections(vega.projection);
  const major = vega.version.split('.')[0];
  return {vega, schema, schemaUrl: `https://vega.github.io/schema/vega/v${major}.json`, validate};
}

export const defaultRuntime = createRuntime(defaultVega, defaultSchema);
export type VegaRuntime = typeof defaultRuntime;

// Monaco caches failed AMD requests by module ID. Retry with a fresh ID.
const retries = new Map<string, number>();
const timeout = 30000;

// Only retry when the user selects the failed version again.
async function loadBundle(url: string) {
  // Load the release's self-contained bundle. Rebuilding its dependency graph with
  // +esm can mix incompatible versions of the dataflow and view packages.
  // Monaco installs an AMD loader, which Vega's UMD bundle automatically detects.
  await loader.init();
  const amd = window.require as unknown as (
    modules: string[],
    onLoad: (vega: Vega) => void,
    onError: (error: Error) => void,
  ) => void;
  const attempt = retries.get(url) ?? 0;
  const id = attempt ? `${url}?retry=${attempt}` : url;
  return new Promise<Vega>((resolve, reject) => {
    const timer = setTimeout(() => fail(new Error('Vega download timed out.')), timeout);
    function fail(error: Error) {
      clearTimeout(timer);
      retries.set(url, attempt + 1);
      reject(error);
    }
    amd(
      [id],
      (vega) => {
        clearTimeout(timer);
        resolve(vega);
      },
      fail,
    );
  });
}

export async function loadVegaRelease(version: string): Promise<VegaRuntime> {
  if (!isSupportedVersion(version)) {
    throw new Error('Unsupported Vega version.');
  }
  const base = `https://cdn.jsdelivr.net/npm/vega@${version}`;
  const [vega, response] = await Promise.all([
    // 5.16.0 shipped a global script without AMD support so dynamically import instead
    version === '5.16.0' ? import(/* @vite-ignore */ `${base}/+esm`) : loadBundle(`${base}/build/vega.min.js`),
    fetch(`${base}/build/vega-schema.json`, {signal: AbortSignal.timeout(timeout)}),
  ]);
  if (!response.ok || vega.version !== version || !vega.View || !vega.parse) {
    throw new Error(`The Vega ${version} module or schema is unavailable.`);
  }
  return createRuntime(vega, await response.json());
}
