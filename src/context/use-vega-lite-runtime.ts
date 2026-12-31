import {useEffect} from 'react';
import {
  createRuntime,
  defaultRuntime,
  isSupportedVersion,
  loadVegaLiteRelease,
  VegaLiteRuntime,
} from '../utils/vega-lite-runtime.js';
import type {Library} from '../utils/release.js';
import {setVegaLiteSchema} from '../utils/monaco.js';
import {useLibrary} from './use-library.js';

const library: Library<VegaLiteRuntime> = {
  label: 'Vega-Lite',
  packageName: 'vega-lite',
  linked: import.meta.env.VEGA_LITE_LINKED === true,
  defaultRuntime,
  fallbackVersions: [
    '6.6.0',
    '6.5.0',
    '6.4.3',
    '6.3.1',
    '6.2.0',
    '6.1.0',
    '5.23.0',
    '5.20.1',
    '5.16.3',
    '5.8.0',
    '4.17.0',
  ],
  isSupportedVersion,
  getVersion: ({vegaLite}) => vegaLite.version,
  loadRelease: (version) => loadVegaLiteRelease(version),
  createRuntime,
};

export function useVegaLiteRuntime() {
  const runtime = useLibrary(library);
  const {active} = runtime;

  useEffect(() => {
    setVegaLiteSchema(active.schema, active.schemaUrl);
    const debug = (window as any).VEGA_DEBUG;
    debug.vegaLite = active.vegaLite;
    debug.VEGA_LITE_VERSION = active.vegaLite.version;
  }, [active]);

  return runtime;
}
