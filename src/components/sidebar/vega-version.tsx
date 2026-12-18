import React, {useEffect, useState} from 'react';
import Select from 'react-select';
import {useAppContext} from '../../context/app-context.js';
import {isSupportedVersion} from '../../utils/vega-runtime.js';

const fallbackVersions = ['6.4.3', '6.4.2', '6.4.0', '6.3.1', '6.2.0', '6.1.2', '6.0.0', '5.33.1', '5.30.0', '5.25.0'];

export default function VegaVersion() {
  const {vegaRuntime} = useAppContext();
  const {active, base, loading, error, selectVersion} = vegaRuntime;
  const [opened, setOpened] = useState(false);
  const [versions, setVersions] = useState<string[]>([]);
  const [listFailed, setListFailed] = useState(false);

  useEffect(() => {
    if (!opened) return;
    const controller = new AbortController();
    async function getVersions() {
      try {
        const response = await fetch('https://data.jsdelivr.com/v1/package/npm/vega', {signal: controller.signal});
        if (!response.ok) throw new Error(response.statusText);
        const releases = (await response.json()).versions.filter(isSupportedVersion);
        if (!releases.length) throw new Error('No Vega versions available.');
        setVersions(releases);
      } catch {
        if (controller.signal.aborted) return;
        setListFailed(true);
        setVersions(fallbackVersions);
      }
    }
    getVersions();
    return () => controller.abort();
  }, [opened]);

  const linked = import.meta.env.VEGA_LINKED === true;
  const defaultOption = {value: '', label: `${base.vega.version} (${linked ? 'local' : 'default'})`};
  const releaseOption = (version: string) => ({value: version, label: version});
  const options = versions.filter((v) => linked || v !== base.vega.version).map(releaseOption);
  const current = active === base ? defaultOption : releaseOption(active.vega.version);

  return (
    <div className="vega-version">
      <label htmlFor="vega-version">Vega version</label>
      <Select
        inputId="vega-version"
        value={current}
        options={[defaultOption, ...options]}
        onMenuOpen={() => setOpened(true)}
        isLoading={!!loading || (opened && !versions.length)}
        onChange={(option) => selectVersion(option.value || null)}
        maxMenuHeight={240}
      />
      {loading && <p role="status">Loading Vega {loading}…</p>}
      {error && <p role="alert">{error}</p>}
      {listFailed && <p role="status">Could only load a partial list of releases.</p>}
    </div>
  );
}
