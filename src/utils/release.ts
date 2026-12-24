import {satisfies, valid} from 'semver';
import {loader} from '@monaco-editor/react';

/** A library whose published releases can replace the copy that ships with the editor. */
export interface Library<Runtime extends {schema: object}> {
  label: string;
  packageName: string;
  linked: boolean;
  defaultRuntime: Runtime;
  // Offered when the list of releases cannot be fetched.
  fallbackVersions: string[];
  isSupportedVersion: (version: unknown) => version is string;
  getVersion: (runtime: Runtime) => string;
  loadDefault?: (signal: AbortSignal) => Promise<Runtime>;
  loadRelease: (version: string) => Promise<Runtime>;
  createRuntime: (module: any, schema: object) => Runtime;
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

// Monaco caches failed AMD requests by module ID. Retry with a fresh ID.
const retries = new Map<string, number>();
const timeout = 30000;

// Only retry when the user selects the failed version again.
async function loadBundle<Module>(url: string) {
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

/** Downloads the bundle and the schema of an exact release. */
export async function fetchRelease<Module extends {version: string}>(
  packageName: string,
  version: string,
  loadModule: (base: string) => Promise<Module> = (base) => loadBundle(`${base}/build/${packageName}.min.js`),
) {
  const base = `https://cdn.jsdelivr.net/npm/${packageName}@${version}`;
  const [module, response] = await Promise.all([
    loadModule(base),
    fetch(`${base}/build/${packageName}-schema.json`, {signal: AbortSignal.timeout(timeout)}),
  ]);
  if (!response.ok || module.version !== version) {
    throw new Error(`The ${packageName} ${version} module or schema is unavailable.`);
  }
  return {module, schema: (await response.json()) as object};
}
