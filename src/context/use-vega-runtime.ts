import {useEffect} from 'react';
import {
  createRuntime,
  defaultRuntime,
  isSupportedVersion,
  loadVegaRelease,
  VegaRuntime,
} from '../utils/vega-runtime.js';
import type {Library} from '../utils/release.js';
import {setVegaSchema} from '../utils/monaco.js';
import {useLibrary} from './use-library.js';

const library: Library<VegaRuntime> = {
  label: 'Vega',
  packageName: 'vega',
  linked: import.meta.env.VEGA_LINKED === true,
  defaultRuntime,
  fallbackVersions: [
    '6.5.0',
    '6.4.6',
    '6.4.5',
    '6.4.4',
    '6.4.3',
    '6.4.2',
    '6.4.0',
    '6.3.1',
    '6.2.0',
    '6.1.2',
    '6.0.0',
    '5.33.1',
    '5.30.0',
    '5.25.0',
  ],
  isSupportedVersion,
  getVersion: ({vega}) => vega.version,
  loadRelease: (version) => loadVegaRelease(version),
  createRuntime: (vega, schema) => createRuntime(vega, schema, {includeSankey: true}),
};

export function useVegaRuntime() {
  const runtime = useLibrary(library);
  const {active} = runtime;

  useEffect(() => {
    setVegaSchema(active.schema, active.schemaUrl);
    const debug = (window as any).VEGA_DEBUG;
    debug.vega = active.vega;
    debug.VEGA_VERSION = active.vega.version;
  }, [active]);

  return runtime;
}
