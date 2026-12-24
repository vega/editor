import {useEffect, useRef, useState} from 'react';
import type {Library} from '../utils/release.js';

/** Tracks which release of a library the editor uses. */
export function useLibrary<Runtime extends {schema: object}>(library: Library<Runtime>) {
  const [base, setBase] = useState(library.defaultRuntime);
  const [release, setRelease] = useState<Runtime | null>(null);
  const [loading, setLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0); // nonce to ensure version request validity
  const active = release ?? base;

  useEffect(() => {
    if (library.linked || !library.loadDefault) return;
    const controller = new AbortController();
    library.loadDefault(controller.signal).then(
      (runtime) => {
        if (!controller.signal.aborted) setBase(runtime);
      },
      () => {
        // The editor already has a working runtime if the latest release is unavailable.
      },
    );
    return () => controller.abort();
  }, [library]);

  useEffect(() => {
    if (!import.meta.hot) return;
    const onUpdate = (event: Event) => {
      const {packageName, module} = (event as CustomEvent<{packageName: string; module: unknown}>).detail;
      if (packageName === library.packageName && module) {
        setBase(library.createRuntime(module, library.defaultRuntime.schema));
      }
    };
    window.addEventListener('vega-package-hmr', onUpdate);
    return () => window.removeEventListener('vega-package-hmr', onUpdate);
  }, [library]);

  async function selectVersion(version: string | null) {
    const id = ++request.current;
    setError(null);
    setLoading(version);
    if (version === null) {
      setRelease(null);
      return;
    }
    try {
      const next = await library.loadRelease(version);
      if (id === request.current) {
        setRelease(next);
      }
    } catch (cause) {
      if (id === request.current) {
        console.error(cause);
        setError(`Could not load ${library.label} ${version}. Still using ${library.getVersion(active)}.`);
      }
    } finally {
      if (id === request.current) setLoading(null);
    }
  }

  return {library, active, base, selectVersion, loading, error};
}
