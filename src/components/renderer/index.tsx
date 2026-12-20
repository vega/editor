import * as React from 'react';
import {useAppContext} from '../../context/app-context';
import {useDataflowActions} from '../../features/dataflow/DataflowContext';
import {effectiveRenderer, useWebGPU} from '../../utils/webgpu.js';
import Renderer from './renderer';

const RendererContainer: React.FC = () => {
  const {state, setState, vegaRuntime} = useAppContext();
  const {setRuntime, recordPulse} = useDataflowActions();
  const webgpu = useWebGPU();

  const props = {
    vega: vegaRuntime.active.vega,
    baseURL: state.baseURL,
    config: state.config,
    editorString: state.editorString,
    hoverEnable: state.hoverEnable,
    logLevel: state.logLevel,
    mode: state.mode,
    renderer: effectiveRenderer(state.renderer, webgpu),
    tooltipEnable: state.tooltipEnable,
    vegaLiteSpec: state.vegaLiteSpec,
    normalizedVegaLiteSpec: state.normalizedVegaLiteSpec,
    vegaSpec: state.vegaSpec,
    view: state.view,
    backgroundColor: state.backgroundColor,
    expressionInterpreter: state.expressionInterpreter,
    setError: (error: {message: string} | null) => setState((s) => ({...s, error})),
  };

  return (
    <Renderer
      {...props}
      setView={(newView) => setState((s) => ({...s, view: newView}))}
      setRuntime={(runtime) => {
        setState((s) => ({...s, runtime}));
        setRuntime(runtime);
      }}
      recordPulse={recordPulse}
    />
  );
};

export default RendererContainer;
