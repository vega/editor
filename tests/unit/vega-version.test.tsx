import {act, fireEvent, renderHook, screen, waitFor} from '@testing-library/react';
import {loader} from '@monaco-editor/react';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {renderApp, seedValidVegaLiteSpec} from '../setup';
import {useVegaRuntime} from '../../src/context/use-vega-runtime';
import * as releases from '../../src/utils/vega-runtime';
import {runtimeToGraph} from '../../src/features/dataflow/utils/runtimeToGraph';

const {defaultRuntime} = releases;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Vega runtime selection', () => {
  it('accepts exact supported builds and rejects paths, ranges and unpublished builds', () => {
    const versions = [
      '5.33.1',
      '6.4.0',
      '5.7.0',
      '6.1.1',
      '6.3.0',
      '6.4.1',
      'latest',
      '^6.0.0',
      '6.2.0/+esm',
      '6.3.0?x',
    ];
    expect(versions.filter(releases.isSupportedVersion)).toEqual(['5.33.1', '6.4.0']);
  });

  it('reads the string encoders used in early Vega 5 dataflows', () => {
    const body = 'var o=item; o.x=1; return 1;';
    const params = {encoders: {$encode: {enter: {$expr: body}}}};
    const runtime = defaultRuntime.vega.parse({});
    // @ts-expect-error Vega 6's types only accept structured encoders.
    runtime.operators = [{id: 1, type: 'encode', params}];
    const graph = runtimeToGraph(runtime);
    expect(graph.nodes['1'].params['encode.enter']).toBe(body);
  });

  it('retries a failed bundle with a fresh module ID and uses the matching schema', async () => {
    vi.spyOn(loader, 'init').mockResolvedValue(undefined);
    const vega = {...defaultRuntime.vega, version: '5.33.1'};
    const amd = vi
      .fn()
      .mockImplementationOnce((_modules, _resolve, reject) => reject(new Error('offline')))
      .mockImplementationOnce((_modules, resolve) => resolve(vega));
    vi.stubGlobal('require', amd);
    const schema = {type: 'object'};
    const fetchSchema = vi.fn().mockResolvedValue({ok: true, json: async () => schema});
    vi.stubGlobal('fetch', fetchSchema);

    await expect(releases.loadVegaRelease('5.33.1')).rejects.toThrow('offline');
    const loaded = await releases.loadVegaRelease('5.33.1');
    const base = 'https://cdn.jsdelivr.net/npm/vega@5.33.1/build';
    expect(amd.mock.calls[0][0]).toEqual([`${base}/vega.min.js`]);
    expect(amd.mock.calls[1][0]).toEqual([`${base}/vega.min.js?retry=1`]);
    expect(fetchSchema.mock.calls[1][0]).toBe(`${base}/vega-schema.json`);
    expect(loaded.vega).toBe(vega);
    expect(loaded.schema).toBe(schema);
    expect(loaded.schemaUrl).toBe('https://vega.github.io/schema/vega/v5.json');
  });

  it('uses the latest published release as the default without overriding a manual selection', async () => {
    const latestVersion = `${Number(defaultRuntime.vega.version.split('.')[0]) + 1}.0.0`;
    const latest = {...defaultRuntime.vega, version: latestVersion};
    const older = {...defaultRuntime, vega: {...defaultRuntime.vega, version: '5.33.1'}};
    const metadata = Promise.withResolvers<{ok: boolean; json: () => Promise<object>}>();
    const schema = {type: 'object'};
    const fetchRelease = vi
      .fn()
      .mockReturnValueOnce(metadata.promise)
      .mockResolvedValue({ok: true, json: async () => schema});
    vi.stubGlobal('fetch', fetchRelease);
    vi.spyOn(loader, 'init').mockResolvedValue(undefined);
    const amd = vi.fn((_modules, resolve) => resolve(latest));
    vi.stubGlobal('require', amd);
    vi.spyOn(releases, 'loadVegaRelease').mockResolvedValue(older);

    const {result} = renderHook(useVegaRuntime);
    expect(result.current.active).toBe(defaultRuntime);
    await act(() => result.current.selectVersion('5.33.1'));
    await act(async () => {
      metadata.resolve({ok: true, json: async () => ({tags: {latest: latestVersion}})});
    });
    expect(result.current.active).toBe(older);

    await act(() => result.current.selectVersion(null));
    const base = `https://cdn.jsdelivr.net/npm/vega@${latestVersion}/build`;
    expect(amd.mock.calls[0][0]).toEqual([`${base}/vega.min.js`]);
    expect(fetchRelease.mock.calls[1][0]).toBe(`${base}/vega-schema.json`);
    expect(result.current.active.vega).toBe(latest);
    expect(result.current.active.schema).toBe(schema);
  });

  it('keeps the startup runtime if the latest release cannot be downloaded', async () => {
    const latestVersion = `${Number(defaultRuntime.vega.version.split('.')[0]) + 1}.0.0`;
    const fetchRelease = vi
      .fn()
      .mockResolvedValueOnce({ok: true, json: async () => ({tags: {latest: latestVersion}})})
      .mockResolvedValue({ok: false});
    vi.stubGlobal('fetch', fetchRelease);
    vi.spyOn(loader, 'init').mockResolvedValue(undefined);
    vi.stubGlobal('require', vi.fn((_modules, resolve) => resolve({...defaultRuntime.vega, version: latestVersion})));

    const {result} = renderHook(useVegaRuntime);
    await act(async () => {});
    expect(fetchRelease).toHaveBeenCalledTimes(2);
    expect(result.current.active).toBe(defaultRuntime);
    expect(result.current.error).toBeNull();
  });

  it('re-renders the current spec with the chosen Vega and can restore the default', {timeout: 15000}, async () => {
    seedValidVegaLiteSpec();
    const parse = vi.fn(defaultRuntime.vega.parse);
    const vega = {...defaultRuntime.vega, version: '5.33.1', parse};
    vi.spyOn(releases, 'loadVegaRelease').mockResolvedValue({...defaultRuntime, vega});
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ok: true, json: async () => ({versions: ['5.33.1']})}));
    renderApp();
    const debug = (window as any).VEGA_DEBUG;
    await waitFor(() => expect(debug.view).toBeInstanceOf(defaultRuntime.vega.View));
    const oldView = debug.view;
    const spec = JSON.stringify(debug.vegaSpec);
    fireEvent.click(screen.getByText('Settings'));
    const picker = screen.getByRole('combobox', {name: 'Vega version'});
    fireEvent.mouseDown(picker);
    fireEvent.click(await screen.findByRole('option', {name: '5.33.1'}));
    await waitFor(() => expect(debug.vega).toBe(vega));
    expect(debug.view).not.toBe(oldView);
    expect(JSON.stringify(debug.vegaSpec)).toBe(spec);
    expect(parse).toHaveBeenCalled();
    expect(document.querySelector('.versions')).toHaveTextContent('Vega 5.33.1');
    fireEvent.mouseDown(picker);
    fireEvent.click(screen.getByRole('option', {name: /\(default\)/}));
    await waitFor(() => expect(debug.vega).toBe(defaultRuntime.vega));
  });

  it('keeps the active view on failure and ignores a late response after switching back', async () => {
    const pending = Promise.withResolvers<releases.VegaRuntime>();
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(releases, 'loadVegaRelease')
      .mockRejectedValueOnce(new Error('offline'))
      .mockReturnValueOnce(pending.promise);
    const {result} = renderHook(useVegaRuntime);
    await act(() => result.current.selectVersion('5.33.1'));
    expect(result.current.error).toContain('Could not load Vega 5.33.1');
    expect(result.current.active).toBe(defaultRuntime);
    act(() => {
      void result.current.selectVersion('6.0.0');
    });
    await act(() => result.current.selectVersion(null));
    await act(async () => {
      pending.resolve({...defaultRuntime});
      await pending.promise;
    });
    expect(result.current.active).toBe(defaultRuntime);
    expect(result.current.error).toBeNull();
    expect(result.current.loading).toBeNull();
  });
});
