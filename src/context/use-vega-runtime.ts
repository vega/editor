import {useEffect, useRef, useState} from 'react';
import {defaultRuntime, loadVegaRelease, Vega, VegaRuntime} from '../utils/vega-runtime.js';
import {setVegaSchema} from '../utils/monaco.js';
import addProjections from '../utils/addProjections.js';

export function useVegaRuntime() {
  const [base, setBase] = useState(defaultRuntime);
  const [release, setRelease] = useState<VegaRuntime | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0); // nonce to ensure version request validity
  const active = release ?? base;

  useEffect(() => {
    setVegaSchema(active.schema, active.schemaUrl);
    const debug = (window as any).VEGA_DEBUG;
    debug.vega = active.vega;
    debug.VEGA_VERSION = active.vega.version;
  }, [active]);

  useEffect(() => {
    if (!import.meta.hot) return;
    const onUpdate = (event: Event) => {
      const {packageName, module} = (event as CustomEvent<{packageName: string; module: Vega}>).detail;
      if (packageName === 'vega' && module) {
        addProjections(module.projection);
        setBase({...defaultRuntime, vega: module});
      }
    };
    window.addEventListener('vega-package-hmr', onUpdate);
    return () => window.removeEventListener('vega-package-hmr', onUpdate);
  }, []);

  async function selectVersion(version: string | null) {
    const id = ++request.current;
    setError(null);
    setLoading(version);
    if (version === null) {
      setRelease(null);
      return;
    }
    try {
      const next = await loadVegaRelease(version);
      if (id === request.current) {
        setRelease(next);
      }
    } catch (cause) {
      if (id === request.current) {
        console.error(cause);
        setError(`Could not load Vega ${version}. Still using ${active.vega.version}.`);
      }
    } finally {
      if (id === request.current) setLoading(null);
    }
  }

  return {active, base, selectVersion, loading, error};
}
