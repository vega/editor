import * as React from 'react';
import {Maximize} from 'react-feather';
import type {Vega} from '../../utils/vega-runtime.js';
import vegaTooltip from 'vega-tooltip';
import {deepEqual} from 'vega-lite';
import {Mode, type View} from '../../constants/index.js';
import {installWebGPU} from '../../utils/webgpu.js';
import {dispatchingLogger} from '../../utils/logger';
import {Popup} from '../popup/index.js';
import './index.css';
import {expressionInterpreter as vegaInterpreter} from 'vega-interpreter';
import {useCallback, useEffect, useLayoutEffect, useRef, useState} from 'react';
import {useNavigate, useLocation} from 'react-router-dom';

export interface RendererProps {
  vega: Vega;
  baseURL: string;
  config: any;
  editorString: string;
  hoverEnable: boolean | 'auto';
  logLevel: number;
  mode: Mode;
  renderer: string;
  tooltipEnable: boolean;
  vegaLiteSpec: any;
  normalizedVegaLiteSpec: any;
  vegaSpec: any;
  view: any;
  backgroundColor: string;
  expressionInterpreter: boolean;
  setView: (view: any) => void;
  setRuntime: (runtime: any) => void;
  recordPulse: (clock: number, values: any) => void;
  setError: (error: {message: string} | null) => void;
}

export default function Renderer(props: RendererProps) {
  const {
    vega,
    vegaSpec,
    config,
    baseURL,
    mode,
    setView,
    setRuntime,
    hoverEnable,
    expressionInterpreter,
    view,
    renderer,
    tooltipEnable,
    backgroundColor,
    recordPulse,
    vegaLiteSpec,
    normalizedVegaLiteSpec,
    setError,
  } = props;

  const defaultSize = {width: 500, height: 300, fullscreen: false};
  const [size, setSize] = useState(defaultSize);

  const chartRef = useRef<HTMLDivElement>(null);
  const portalChartRef = useRef<HTMLDivElement>(null);
  const fullscreenDialogRef = useRef<HTMLDialogElement>(null);
  const fullscreenButtonRef = useRef<HTMLButtonElement>(null);
  const activeView = useRef<View | null>(null);

  const prevPropsRef = useRef({
    vega: null,
    vegaSpec: null,
    vegaLiteSpec: null,
    baseURL: null,
    config: null,
    logLevel: null,
    mode: null,
    hoverEnable: null,
    tooltipEnable: null,
    expressionInterpreter: null,
  });

  const isResponsive = useCallback(() => {
    if (!vegaSpec.signals) {
      return {responsiveWidth: false, responsiveHeight: false};
    }
    const widthSignal = vegaSpec.signals.find((s: any) => s.name === 'width');
    const heightSignal = vegaSpec.signals.find((s: any) => s.name === 'height');
    return {
      responsiveWidth:
        widthSignal && typeof widthSignal.init === 'string' && widthSignal.init.includes('containerSize'),
      responsiveHeight:
        heightSignal && typeof heightSignal.init === 'string' && heightSignal.init.includes('containerSize'),
    };
  }, [vegaSpec]);

  const {responsiveWidth, responsiveHeight} = isResponsive();
  const chartStyle =
    responsiveWidth || responsiveHeight
      ? {
          width: responsiveWidth ? size.width + 'px' : undefined,
          height: responsiveHeight ? size.height + 'px' : undefined,
        }
      : {};

  const handleResizeMouseDown = (eDown: React.MouseEvent) => {
    const x0 = eDown.pageX;
    const y0 = eDown.pageY;
    const {width: w0, height: h0} = size;
    const onMove = (e: MouseEvent) => {
      const factor = size.fullscreen ? 2 : 1;
      const dx = e.pageX - x0;
      const dy = e.pageY - y0;
      setSize((s) => ({
        ...s,
        width: responsiveWidth ? Math.max(10, w0 + dx * factor) : s.width,
        height: responsiveHeight ? Math.max(10, h0 + dy * factor) : s.height,
      }));
      window.dispatchEvent(new Event('resize'));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const navigate = useNavigate();
  const location = useLocation();

  const openPortal = useCallback(() => {
    const pathname = location.pathname;
    if (!pathname.endsWith('/view')) {
      navigate(pathname === '/' ? '/view' : pathname + '/view', {replace: false});
    }
  }, [location.pathname, navigate]);

  const closePortal = useCallback(() => {
    const pathname = location.pathname.replace(/\/view$/, '') || '/';
    if (pathname !== location.pathname) {
      navigate(pathname, {replace: false});
    }
  }, [location.pathname, navigate]);

  // fullscreen keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.keyCode === 122 && (e.ctrlKey || e.metaKey)) {
        if (size.fullscreen) {
          setSize((s) => ({...s, fullscreen: false}));
          closePortal();
        } else {
          setSize((s) => ({...s, fullscreen: true}));
          openPortal();
        }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [size.fullscreen, openPortal, closePortal]);

  useEffect(() => {
    const params = location.pathname.split('/');
    if (params[params.length - 1] === 'view') {
      setSize((s) => ({...s, fullscreen: true}));
    } else {
      setSize((s) => ({...s, fullscreen: false}));
    }
  }, [location.pathname]);

  // A native modal dialog enters the top layer without a separate portal.
  // It makes the rest of the document inert, including for
  // assistive technologies. Restore focus even if it was not inside the
  // dialog when navigating out of fullscreen.
  useLayoutEffect(() => {
    const dialog = fullscreenDialogRef.current;
    if (size.fullscreen && dialog) {
      const previous = document.activeElement;
      const restoreFocus =
        previous instanceof HTMLElement && previous !== document.body ? previous : fullscreenButtonRef.current;
      dialog.showModal();
      return () => {
        dialog.close();
        if (restoreFocus?.isConnected) restoreFocus.focus();
      };
    }
  }, [size.fullscreen]);

  const runAfter = useCallback(
    (df: any) => {
      if (df !== activeView.current) return;
      const clock = df._clock;
      const values: Record<string, unknown> = {};
      const toProcess = new Set([df._runtime]);
      const processed = new Set();
      while (toProcess.size) {
        const ctx = toProcess.values().next().value;
        toProcess.delete(ctx);
        if (!ctx || !ctx.nodes) continue;
        processed.add(ctx);
        Object.entries(ctx.nodes).forEach(([id, op]) => {
          if ((op as any).stamp === clock) values[id] = (op as any).value;
        });
        ctx.subcontext?.forEach((sub: any) => {
          if (!processed.has(sub)) toProcess.add(sub);
        });
      }
      recordPulse(clock, values);
      df.runAfter(runAfter, true, 10);
    },
    [recordPulse],
  );

  const finalizeView = useCallback(() => {
    const current = activeView.current;
    activeView.current = null;
    if (!current) return;
    (window as any).VEGA_DEBUG.view = null;
    try {
      current.finalize();
    } catch (error) {
      console.warn('Could not finalize the previous Vega view.', error);
    }
  }, []);

  useEffect(() => finalizeView, [finalizeView]);

  const initView = useCallback(async () => {
    const chart = chartRef.current;
    const clearChartContainers = () => {
      const portalChart = portalChartRef.current;
      if (chart) chart.innerHTML = '';
      if (portalChart) portalChart.innerHTML = '';
    };

    let newView: View | null = null;
    finalizeView();
    try {
      const parseOptions = expressionInterpreter ? {ast: true} : {};
      const runtime = vega.parse(vegaSpec, mode === Mode.VegaLite ? {} : config, parseOptions);
      const loader = vega.loader();
      const origLoad = loader.load.bind(loader);
      loader.load = async (url, options) => {
        try {
          return options ? await origLoad(url, {...options, baseURL}) : await origLoad(url, {baseURL});
        } catch {
          return origLoad(url, options);
        }
      };
      clearChartContainers();
      const hover = typeof hoverEnable === 'boolean' ? hoverEnable : mode === Mode.Vega;
      newView = new vega.View(runtime, {
        hover,
        loader,
        expr: expressionInterpreter ? vegaInterpreter : undefined,
        container: chart,
      });
      activeView.current = newView;
      newView.runAfter(runAfter, true);
      newView.logger(dispatchingLogger);
      const debug = (window as any).VEGA_DEBUG;
      debug.view = newView;
      debug.vegaSpec = vegaSpec;
      debug.config = config;
      if (mode === Mode.VegaLite) {
        debug.vegaLiteSpec = vegaLiteSpec;
        debug.normalizedVegaLiteSpec = normalizedVegaLiteSpec;
      } else {
        debug.vegaLiteSpec = debug.normalizedVegaLiteSpec = undefined;
      }

      // A different spec or runtime may have replaced this view while its data loaded.
      await newView.runAsync();
      if (activeView.current !== newView) return;
      setRuntime(runtime);
      setView(newView);
      setError?.(null);
    } catch (err: any) {
      if (activeView.current !== newView) return;
      finalizeView();
      clearChartContainers();
      setView(null);
      setRuntime(null as any);
      setError?.({message: err?.message ?? String(err)});
    }
  }, [
    vega,
    finalizeView,
    vegaSpec,
    config,
    mode,
    expressionInterpreter,
    hoverEnable,
    baseURL,
    runAfter,
    setRuntime,
    setView,
    vegaLiteSpec,
    normalizedVegaLiteSpec,
    setError,
  ]);

  const renderVega = useCallback(async () => {
    const chart = size.fullscreen ? portalChartRef.current : chartRef.current;
    if (!responsiveWidth && !responsiveHeight) {
      chart.style.width = chart.getBoundingClientRect().width + 'px';
      chart.style.width = 'auto';
    }
    if (!view || view !== activeView.current) return;
    try {
      if (renderer === 'webgpu') installWebGPU(vega);
      view.renderer(renderer).initialize(chart);
      await view.runAsync();
    } catch (err: any) {
      if (view !== activeView.current) return;
      finalizeView();
      setView(null);
      setRuntime(null as any);
      setError?.({message: err?.message ?? String(err)});
      return;
    }
    if (tooltipEnable && view === activeView.current) {
      // A tooltip appended to the body would be behind the modal's top layer.
      vegaTooltip(
        view,
        size.fullscreen ? {id: 'vg-tooltip-fullscreen-element', styleId: 'vg-tooltip-fullscreen-style'} : undefined,
      );
    }
  }, [
    vega,
    finalizeView,
    size.fullscreen,
    responsiveWidth,
    responsiveHeight,
    portalChartRef,
    chartRef,
    view,
    renderer,
    tooltipEnable,
    setError,
    setRuntime,
    setView,
  ]);

  useEffect(() => {
    const prevProps = prevPropsRef.current;
    const currentProps = {
      vega,
      vegaSpec,
      vegaLiteSpec,
      baseURL,
      config,
      logLevel: props.logLevel,
      mode,
      hoverEnable,
      tooltipEnable,
      expressionInterpreter,
    };
    const hasChanged =
      prevProps.vega !== vega ||
      !deepEqual(prevProps.vegaSpec, currentProps.vegaSpec) ||
      !deepEqual(prevProps.vegaLiteSpec, currentProps.vegaLiteSpec) ||
      prevProps.baseURL !== currentProps.baseURL ||
      !deepEqual(prevProps.config, currentProps.config) ||
      !deepEqual(prevProps.logLevel, currentProps.logLevel) ||
      !deepEqual(prevProps.mode, currentProps.mode) ||
      !deepEqual(prevProps.hoverEnable, currentProps.hoverEnable) ||
      !deepEqual(prevProps.tooltipEnable, currentProps.tooltipEnable) ||
      prevProps.expressionInterpreter !== currentProps.expressionInterpreter;
    if (hasChanged) {
      initView();
    }
    prevPropsRef.current = currentProps;
  }, [
    vega,
    vegaSpec,
    vegaLiteSpec,
    baseURL,
    config,
    props.logLevel,
    mode,
    hoverEnable,
    tooltipEnable,
    expressionInterpreter,
    initView,
  ]);

  useEffect(() => {
    if (view) {
      renderVega();
    }
  }, [view, renderer, tooltipEnable, size.fullscreen, renderVega]);

  return (
    <>
      <div className="chart" style={{backgroundColor}}>
        <Popup content={`Click on "Continue Recording" to make the chart interactive`} placement="right" maxWidth={200}>
          <div className="chart-overlay" />
        </Popup>
        <div aria-label="visualization" ref={chartRef} style={chartStyle} />
        {(responsiveWidth || responsiveHeight) && (
          <div className="chart-resize-handle" onMouseDown={handleResizeMouseDown}>
            <svg width="10" height="10">
              <path d="M-2,13L13,-2 M-2,16L16,-2 M-2,19L19,-2" />
            </svg>
          </div>
        )}
      </div>
      <Popup content="Fullscreen" placement="left">
        <button
          type="button"
          className="fullscreen-open"
          ref={fullscreenButtonRef}
          aria-label="Fullscreen"
          onClick={() => {
            setSize((s) => ({...s, fullscreen: true}));
            openPortal();
          }}
        >
          <Maximize />
        </button>
      </Popup>
      {size.fullscreen && (
        <dialog
          className="fullscreen-chart"
          ref={fullscreenDialogRef}
          aria-label="Fullscreen visualization"
          onCancel={(event) => {
            event.preventDefault();
            setSize((s) => ({...s, fullscreen: false}));
            closePortal();
          }}
        >
          <div className="chart" style={{backgroundColor}}>
            <div ref={portalChartRef} style={chartStyle} />
            {(responsiveWidth || responsiveHeight) && (
              <div className="chart-resize-handle" onMouseDown={handleResizeMouseDown}>
                <svg width="10" height="10">
                  <path d="M-2,13L13,-2 M-2,16L16,-2 M-2,19L19,-2" />
                </svg>
              </div>
            )}
          </div>
          <button
            className="fullscreen-close"
            onClick={() => {
              setSize((s) => ({...s, fullscreen: false}));
              closePortal();
            }}
          >
            <span>Edit Visualization</span>
          </button>
          <div id="vg-tooltip-fullscreen-element" className="vg-tooltip" />
        </dialog>
      )}
    </>
  );
}
