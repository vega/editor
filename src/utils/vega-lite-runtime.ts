import * as vega from 'vega';
import * as defaultVegaLite from 'vega-lite';
import defaultSchema from 'vega-lite/vega-lite-schema.json';
import {loader} from '@monaco-editor/react';
import {isExactVersion, loadBundle, loadSchema, releaseUrl} from './release.js';
import {createValidator} from './validate.js';

export type VegaLite = typeof defaultVegaLite;

// 4.16.4 and 4.16.5 shipped without build artifacts. The others report the version of an earlier release.
const invalidBuilds = new Set(['4.16.4', '4.16.5', '5.3.0', '5.4.0', '5.5.0', '5.6.0']);

// 4.0.0 is the first release whose compiler returns the normalized spec.
export function isSupportedVersion(version: unknown): version is string {
  return isExactVersion(version, '>=4.0.0', invalidBuilds);
}

function createRuntime(vegaLite: VegaLite, schema: object) {
  const major = vegaLite.version.split('.')[0];
  return {
    vegaLite,
    schema,
    schemaUrl: `https://vega.github.io/schema/vega-lite/v${major}.json`,
    validate: createValidator(schema),
  };
}

export const defaultRuntime = createRuntime(defaultVegaLite, defaultSchema);
export type VegaLiteRuntime = typeof defaultRuntime;

let dependencies: Promise<void> | undefined;

// Vega-Lite bundles leave out Vega, from which they only use utilities. The editor's own Vega has
// all of them, while the selected release can be too old for the selected Vega-Lite.
function provideDependencies() {
  dependencies ??= loader.init().then(() => {
    const {define} = window as unknown as {define: (id: string, modules: string[], factory: () => unknown) => void};
    define('vega', [], () => vega);
    define('vega-util', [], () => vega);
  });
  return dependencies;
}

export async function loadVegaLiteRelease(version: string): Promise<VegaLiteRuntime> {
  if (!isSupportedVersion(version)) {
    throw new Error('Unsupported Vega-Lite version.');
  }
  const base = releaseUrl('vega-lite', version);
  await provideDependencies();
  const [vegaLite, schema] = await Promise.all([
    loadBundle<VegaLite>(`${base}/build/vega-lite.min.js`),
    loadSchema(`${base}/build/vega-lite-schema.json`),
  ]);
  if (vegaLite.version !== version || !vegaLite.compile) {
    throw new Error(`The Vega-Lite ${version} module is unavailable.`);
  }
  return createRuntime(vegaLite, schema);
}
