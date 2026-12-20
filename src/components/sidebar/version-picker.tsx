import React, {useEffect, useState} from 'react';
import Select from 'react-select';
import type {useLibrary} from '../../context/use-library.js';

type Props<Runtime extends {schema: object}> = ReturnType<typeof useLibrary<Runtime>>;

export default function VersionPicker<Runtime extends {schema: object}>(props: Props<Runtime>) {
  const {library, active, base, loading, error, selectVersion} = props;
  const {label, packageName, linked, fallbackVersions, isSupportedVersion, getVersion} = library;
  const [opened, setOpened] = useState(false);
  const [versions, setVersions] = useState<string[]>([]);
  const [listFailed, setListFailed] = useState(false);

  useEffect(() => {
    if (!opened) return;
    const controller = new AbortController();
    async function getVersions() {
      try {
        const response = await fetch(`https://data.jsdelivr.com/v1/package/npm/${packageName}`, {
          signal: controller.signal,
        });
        if (!response.ok) throw new Error(response.statusText);
        const releases = (await response.json()).versions.filter(isSupportedVersion);
        if (!releases.length) throw new Error(`No ${label} versions available.`);
        setVersions(releases);
      } catch {
        if (controller.signal.aborted) return;
        setListFailed(true);
        setVersions(fallbackVersions);
      }
    }
    getVersions();
    return () => controller.abort();
  }, [opened, label, packageName, fallbackVersions, isSupportedVersion]);

  const inputId = `${packageName}-version`;
  const baseVersion = getVersion(base);
  const defaultOption = {value: '', label: `${baseVersion} (${linked ? 'local' : 'default'})`};
  const releaseOption = (version: string) => ({value: version, label: version});
  const options = versions.filter((v) => linked || v !== baseVersion).map(releaseOption);
  const current = active === base ? defaultOption : releaseOption(getVersion(active));

  return (
    <div className="version-picker">
      <label htmlFor={inputId}>{label} version</label>
      <Select
        inputId={inputId}
        classNamePrefix="version-picker"
        value={current}
        options={[defaultOption, ...options]}
        onMenuOpen={() => setOpened(true)}
        isLoading={!!loading || (opened && !versions.length)}
        onChange={(option) => selectVersion(option.value || null)}
        maxMenuHeight={240}
      />
      {loading && (
        <p role="status">
          Loading {label} {loading}…
        </p>
      )}
      {error && <p role="alert">{error}</p>}
      {listFailed && <p role="status">Could only load a partial list of releases.</p>}
    </div>
  );
}
