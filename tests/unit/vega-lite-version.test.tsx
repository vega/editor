import {fireEvent, screen, waitFor} from '@testing-library/react';
import {loader} from '@monaco-editor/react';
import * as vega from 'vega';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {renderApp, seedValidVegaLiteSpec} from '../setup';
import * as releases from '../../src/utils/vega-lite-runtime';

const {defaultRuntime} = releases;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function stubRelease(version: string) {
  const compile = vi.fn(defaultRuntime.vegaLite.compile);
  const vegaLite = {...defaultRuntime.vegaLite, version, compile};
  const schemaUrl = `https://vega.github.io/schema/vega-lite/v${version.split('.')[0]}.json`;
  vi.spyOn(releases, 'loadVegaLiteRelease').mockResolvedValue({...defaultRuntime, vegaLite, schemaUrl});
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ok: true, json: async () => ({versions: [version]})}));
  return vegaLite;
}

async function selectVersion(name: string | RegExp) {
  fireEvent.mouseDown(screen.getByRole('combobox', {name: 'Vega-Lite version'}));
  fireEvent.click(await screen.findByRole('option', {name}));
}

describe('Vega-Lite runtime selection', () => {
  it('accepts exact supported builds and rejects paths, ranges and broken builds', () => {
    const versions = [
      '6.5.0',
      '5.23.0',
      '4.0.0',
      '3.4.0',
      '4.16.4',
      '5.3.0',
      '5.6.0',
      'latest',
      '^6.0.0',
      '6.2.0/+esm',
    ];
    expect(versions.filter(releases.isSupportedVersion)).toEqual(['6.5.0', '5.23.0', '4.0.0']);
  });

  it('provides Vega to the bundle and uses the matching schema', async () => {
    vi.spyOn(loader, 'init').mockResolvedValue(undefined);
    const vegaLite = {...defaultRuntime.vegaLite, version: '5.8.0'};
    const define = vi.fn();
    vi.stubGlobal('define', define);
    const amd = vi.fn((_modules, resolve) => resolve(vegaLite));
    vi.stubGlobal('require', amd);
    const schema = {type: 'object'};
    const fetchSchema = vi.fn().mockResolvedValue({ok: true, json: async () => schema});
    vi.stubGlobal('fetch', fetchSchema);

    const loaded = await releases.loadVegaLiteRelease('5.8.0');
    expect(define.mock.calls.map(([id, , factory]) => [id, factory()])).toEqual([
      ['vega', vega],
      ['vega-util', vega],
    ]);
    const base = 'https://cdn.jsdelivr.net/npm/vega-lite@5.8.0/build';
    expect(amd.mock.calls[0][0]).toEqual([`${base}/vega-lite.min.js`]);
    expect(fetchSchema.mock.calls[0][0]).toBe(`${base}/vega-lite-schema.json`);
    expect(loaded.vegaLite).toBe(vegaLite);
    expect(loaded.schema).toBe(schema);
    expect(loaded.schemaUrl).toBe('https://vega.github.io/schema/vega-lite/v5.json');
  });

  it(
    'recompiles the current spec with the chosen Vega-Lite and can restore the default',
    {timeout: 15000},
    async () => {
      seedValidVegaLiteSpec();
      const vegaLite = stubRelease('5.8.0');
      renderApp();
      const debug = (window as any).VEGA_DEBUG;
      await waitFor(() => expect(debug.vegaLiteSpec?.mark).toBe('point'));
      const spec = JSON.stringify(debug.vegaLiteSpec);

      fireEvent.click(screen.getByText('Settings'));
      await selectVersion('5.8.0');
      await waitFor(() => expect(vegaLite.compile).toHaveBeenCalled());
      expect(debug.vegaLite).toBe(vegaLite);
      expect(debug.VEGA_LITE_VERSION).toBe('5.8.0');
      expect(JSON.stringify(debug.vegaLiteSpec)).toBe(spec);
      expect(document.querySelector('.versions')).toHaveTextContent('Vega-Lite 5.8.0');

      await selectVersion(/\(default\)/);
      await waitFor(() => expect(debug.vegaLite).toBe(defaultRuntime.vegaLite));
    },
  );

  it('recompiles when the user parses manually', async () => {
    seedValidVegaLiteSpec();
    const stored = JSON.parse(localStorage.getItem('state'));
    localStorage.setItem('state', JSON.stringify({...stored, manualParse: true}));
    const vegaLite = stubRelease('5.8.0');
    renderApp();
    fireEvent.click(screen.getByText('Settings'));
    await selectVersion('5.8.0');
    await waitFor(() => expect(vegaLite.compile).toHaveBeenCalled());
  });

  it('keeps the starter spec free of errors with another major version', async () => {
    const vegaLite = stubRelease('5.8.0');
    const {container} = renderApp();
    fireEvent.click(screen.getByText('Settings'));
    await selectVersion('5.8.0');
    await waitFor(() => expect((window as any).VEGA_DEBUG.vegaLite).toBe(vegaLite));
    expect(vegaLite.compile).not.toHaveBeenCalled();
    expect(container.querySelector('#error-indicator')).not.toBeInTheDocument();
  });
});
