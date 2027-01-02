/// <reference types="vitest" />
import {defineConfig} from 'vitest/config';
import react from '@vitejs/plugin-react';
import {resolve, dirname} from 'path';
import {readdirSync, lstatSync, existsSync, realpathSync, readFileSync} from 'fs';
import {execSync} from 'child_process';
import packageJson from './package.json' with {type: 'json'};

const commitHash = execSync('git rev-parse HEAD', {encoding: 'utf8'}).trim();

const nodeModulesPath = resolve(import.meta.dirname, 'node_modules');
const editorEntry = resolve(import.meta.dirname, 'index.html');

const vegaVersion = packageJson.dependencies['vega-cli'];
const vegaCdn = `https://cdn.jsdelivr.net/npm/vega@${vegaVersion}`;
const vegaSchemaImport = 'vega/vega-schema.json';
const vegaSchemaPath = resolve(nodeModulesPath, 'vega/build/vega-schema.json');
const vegaSchemaModule = '\0vega-cdn-schema';
const installedVega = resolve(nodeModulesPath, 'vega/package.json');
const hasDefaultSchema =
  existsSync(vegaSchemaPath) &&
  JSON.parse(readFileSync(installedVega, 'utf8')).version === vegaVersion;

const isVegaPackage = (packageName: string): boolean => packageName === 'vega' || packageName.startsWith('vega-');

const getVegaPackageNames = (): string[] => readdirSync(nodeModulesPath).filter(isVegaPackage);

// Vega packages symlinked into node modules mapped
// to their specific source entry point so edits are picked up without rebuilding.
const getLinkedVegaPackages = (): Map<string, {entry: string; srcDir: string}> => {
  const linked = new Map<string, {entry: string; srcDir: string}>();
  for (const packageName of getVegaPackageNames()) {
    const packagePath = resolve(nodeModulesPath, packageName);
    if (!lstatSync(packagePath).isSymbolicLink()) continue;

    const realPath = realpathSync(packagePath);
    const entry = [
      resolve(realPath, 'index.js'),
      resolve(realPath, 'src', 'index.js'),
      resolve(realPath, 'src', 'index.ts'),
      resolve(realPath, 'build', `${packageName}.module.js`),
    ].find(existsSync);
    if (entry) {
      // Vega's monorepo package has a root index.js and no src directory.
      const srcDir = resolve(realPath, 'src');
      linked.set(packageName, {entry, srcDir: existsSync(srcDir) ? srcDir : realPath});
    }
  }
  return linked;
};

const linkedPackages = getLinkedVegaPackages();
const sankeyPackagePath = resolve(nodeModulesPath, 'vega-sankey');
const normalizeModulePath = (modulePath: string) => modulePath.replace(/[?#].*$/, '').replaceAll('\\', '/');
const sankeyRealRoot = existsSync(sankeyPackagePath) ? normalizeModulePath(realpathSync(sankeyPackagePath)) : null;

export function isSankeyImporter(importer: string | undefined, sankeyRoot: string | null = sankeyRealRoot): boolean {
  if (!importer) return false;
  const normalized = normalizeModulePath(importer);
  if (normalized.includes('/vega-sankey/')) return true;
  if (!sankeyRoot) return false;
  const root = normalizeModulePath(sankeyRoot).replace(/\/+$/, '');
  return normalized === root || normalized.startsWith(`${root}/`);
}

function createVegaHMRPlugin() {
  return {
    name: 'vega-packages-hmr',
    apply: 'serve' as const,
    enforce: 'pre' as const,

    configureServer(server: {watcher: {add: (path: string) => void}}) {
      for (const {srcDir} of linkedPackages.values()) {
        server.watcher.add(srcDir);
      }
    },

    // Make each linked package's entry module accept
    // updates for the whole package tree, so propagation stops there.
    // Skip vega-sankey so linked edits trigger a clean reload and never split its WeakMap registry.
    transform(code: string, id: string) {
      for (const [packageName, {entry}] of linkedPackages) {
        if (packageName === 'vega-sankey') continue;
        if (id === entry) {
          return {
            code: `${code}
if (import.meta.hot) {
  import.meta.hot.accept((newModule) => {
    window.dispatchEvent(
      new CustomEvent('vega-package-hmr', {detail: {packageName: ${JSON.stringify(packageName)}, module: newModule}}),
    );
  });
}
`,
            map: null,
          };
        }
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [
    react(),
    createVegaHMRPlugin(),
    {
      name: 'vega-packages',
      enforce: 'pre',
      resolveId(source, importer) {
        // Vega re-exports its scenegraph, including the renderer registry used by WebGPU.
        if (!process.env.VITEST && source === 'vega-scenegraph' && importer?.includes('/vega-webgpu/')) {
          return this.resolve('vega', importer, {skipSelf: false});
        }
        // Vega re-exports vega-dataflow and vega-util, including the tuple ID symbol used by transforms.
        // Resolve from editorEntry so symlinked or renamed vega-sankey checkouts share the editor's Vega runtime too.
        if ((source === 'vega-dataflow' || source === 'vega-util') && isSankeyImporter(importer)) {
          return this.resolve('vega', editorEntry, {skipSelf: false});
        }
        const building = this.environment.mode === 'build';
        if (source === vegaSchemaImport && linkedPackages.has('vega')) {
          if (existsSync(vegaSchemaPath)) return vegaSchemaPath;
          if (building) {
            this.error('Build the linked Vega package before building the editor to generate its JSON schema.');
          }
        }
        const linked = linkedPackages.get(source);
        if (linked) {
          // Resolve the installed package's browser exports in production. Some source
          // entry points are Node-specific (for example, vega-loader).
          return building ? this.resolve(source, editorEntry, {skipSelf: true}) : linked.entry;
        }
        if (process.env.VITEST) return null;
        if (source === vegaSchemaImport) {
          return hasDefaultSchema ? vegaSchemaPath : vegaSchemaModule;
        }
        return source === 'vega' ? {id: `${vegaCdn}/+esm`, external: true} : null;
      },
      async load(id) {
        if (id !== vegaSchemaModule) {
          return null;
        }
        const response = await fetch(`${vegaCdn}/build/vega-schema.json`);
        if (!response.ok) {
          this.error(`Loading the Vega JSON schema from jsDelivr failed with HTTP ${response.status}.`);
        }
        return `export default ${JSON.stringify(await response.json())};`;
      },
    },
  ],

  define: {
    'import.meta.env.VEGA_LINKED': linkedPackages.has('vega'),
    'import.meta.env.VEGA_LITE_LINKED': linkedPackages.has('vega-lite'),
    'process.env.VITE_COMMIT_HASH': JSON.stringify(commitHash),
    'process.env.NODE_ENV': JSON.stringify(process.env.NODE_ENV),
  },

  base: '/editor/',

  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },

  resolve: {
    alias: {
      'vega-lite/vega-lite-schema.json': resolve(nodeModulesPath, 'vega-lite/build/vega-lite-schema.json'),
    },
    preserveSymlinks: false,
  },

  server: {
    port: 1234,
    open: true,
    fs: {
      allow: [
        '..',
        resolve(import.meta.dirname, '../..'),
        ...Array.from(linkedPackages.values(), ({entry}) => dirname(entry)),
      ],
    },
  },

  optimizeDeps: {
    include: [],
    exclude: [...new Set(['vega', ...getVegaPackageNames()])],
  },

  publicDir: 'public',

  test: {
    projects: [
      {
        test: {
          include: ['tests/unit/*.test.{ts,tsx}'],
          name: 'unit',
          environment: 'jsdom',
          globals: true,
          setupFiles: ['tests/setup.tsx'],
        },
      },
    ],
  },
});
