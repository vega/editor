import {satisfies, valid} from 'semver';
import {loader} from '@monaco-editor/react';

/** A library whose published releases can replace the copy that ships with the editor. */
export interface Library<Runtime> {
  label: string;
  packageName: string;
  linked: boolean;
  defaultRuntime: Runtime;
  // Offered when the list of releases cannot be fetched.
  fallbackVersions: string[];
  isSupportedVersion: (version: unknown) => version is string;
  getVersion: (runtime: Runtime) => string;
  loadRelease: (version: string) => Promise<Runtime>;
  /** Runtime for the module that Vite hot reloads from a linked checkout. */
  hotReload: (module: any) => Runtime;
}

// Only exact releases can become part of a module URL
export function isExactVersion(version: unknown, range: string, invalidBuilds: Set<string>): version is string {
  return (
    typeof version === 'string' &&
    valid(version) === version &&
    satisfies(version, range) &&
    !invalidBuilds.has(version)
  );
}

export const releaseUrl = (packageName: string, version: string) =>
  `https://cdn.jsdelivr.net/npm/${packageName}@${version}`;

// Monaco caches failed AMD requests by module ID. Retry with a fresh ID.
const retries = new Map<string, number>();
const timeout = 30000;

// Only retry when the user selects the failed version again.
export async function loadBundle<Module>(url: string) {
  // Load the release's self-contained bundle. Rebuilding its dependency graph with
  // +esm can mix incompatible versions of the dataflow and view packages.
  // Monaco installs an AMD loader, which the UMD bundles automatically detect.
  await loader.init();
  const amd = window.require as unknown as (
    modules: string[],
    onLoad: (module: Module) => void,
    onError: (error: Error) => void,
  ) => void;
  const attempt = retries.get(url) ?? 0;
  const id = attempt ? `${url}?retry=${attempt}` : url;
  return new Promise<Module>((resolve, reject) => {
    const timer = setTimeout(() => fail(new Error(`Download of ${url} timed out.`)), timeout);
    function fail(error: Error) {
      clearTimeout(timer);
      retries.set(url, attempt + 1);
      reject(error);
    }
    amd(
      [id],
      (module) => {
        clearTimeout(timer);
        resolve(module);
      },
      fail,
    );
  });
}

export async function loadSchema(url: string): Promise<object> {
  const response = await fetch(url, {signal: AbortSignal.timeout(timeout)});
  if (!response.ok) {
    throw new Error(`The schema ${url} is unavailable.`);
  }
  return response.json();
}
