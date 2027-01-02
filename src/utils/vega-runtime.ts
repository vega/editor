import * as defaultVega from 'vega';
import defaultSchema from 'vega/vega-schema.json';
import addProjections from './addProjections.js';
import {fetchRelease, isExactVersion} from './release.js';
import {addSankeyTransforms, extendSchemaWithSankey} from './sankey.js';
import {createValidator} from './validate.js';

export type Vega = typeof defaultVega;

// 6.3.0 contains the 5.33.1 build. The others shipped without build artifacts.
const invalidBuilds = new Set(['6.1.0', '6.1.1', '6.3.0', '6.4.1']);

export function isSupportedVersion(version: unknown): version is string {
  return isExactVersion(version, '>=5.8.0', invalidBuilds);
}

export function createRuntime(vega: Vega, schema: object, {includeSankey = false} = {}) {
  const runtimeSchema = includeSankey ? extendSchemaWithSankey(schema) : schema;
  const validate = createValidator(runtimeSchema);
  addProjections(vega.projection);
  if (includeSankey) {
    addSankeyTransforms(vega);
  }
  const major = vega.version.split('.')[0];
  return {
    vega,
    schema: runtimeSchema,
    schemaUrl: `https://vega.github.io/schema/vega/v${major}.json`,
    validate,
  };
}

export const defaultRuntime = createRuntime(defaultVega, defaultSchema, {includeSankey: true});
export type VegaRuntime = typeof defaultRuntime;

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
