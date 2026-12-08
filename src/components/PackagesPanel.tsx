import { useMemo, useRef, useState } from 'react';
import semver from 'semver';
import { errorMessage, useStore } from '../lib/store';
import { workspace } from '../workspace';
import type { AvailablePackage } from '../npm/registry';
import { PreviewButton } from './PreviewButton';
import { PlayIcon } from './icons';

export function PackagesPanel() {
  const s = useStore(workspace.store, (st) => st);
  const [query, setQuery] = useState('');
  const [online, setOnline] = useState<{ name: string; version: string; description?: string }[] | null>(null);
  const [onlineError, setOnlineError] = useState<string>();
  const importer = useRef<HTMLInputElement>(null);

  const deps = useMemo(() => {
    const rows: { name: string; range: string; dev: boolean }[] = [];
    for (const [name, range] of Object.entries(s.packageJson.dependencies ?? {})) rows.push({ name, range, dev: false });
    for (const [name, range] of Object.entries(s.packageJson.devDependencies ?? {})) rows.push({ name, range, dev: true });
    return rows.sort((a, b) => a.name.localeCompare(b.name));
  }, [s.packageJson]);

  const availableByName = useMemo(() => new Map(s.available.map((p) => [p.name, p])), [s.available]);
  const q = query.trim().toLowerCase();
  const matches = s.available.filter((p) => !q || p.name.includes(q) || p.description?.toLowerCase().includes(q));
  const busy = s.installing;

  const searchOnline = async () => {
    setOnlineError(undefined);
    setOnline(null);
    try {
      setOnline(await workspace.searchOnline(query.trim()));
    } catch (e) {
      setOnlineError(errorMessage(e));
    }
  };

  return (
    <div className="packages">
      <div className="panel-toolbar">
        <span className="panel-title">Packages</span>
        <button disabled={busy} onClick={() => void workspace.install(true)} title="Re-resolve all dependencies">Reinstall</button>
      </div>
      <div className="packages-scroll">
        {s.installing && <div className="pkg-status busy">⏳ {s.installMessage || 'Installing…'}</div>}
        {s.installError && <pre className="pkg-status error">{s.installError}</pre>}
        {s.installWarnings.map((w) => (
          <div key={w} className="pkg-status warn">{w}</div>
        ))}

        <h3>Installed</h3>
        {deps.length === 0 && <div className="muted">No dependencies</div>}
        {deps.map((d) => {
          const installed = s.installed[d.name];
          const latest = availableByName.get(d.name)?.latest;
          const canUpdate = installed && latest && semver.valid(installed) && semver.gt(latest, installed);
          return (
            <div key={d.name} className="pkg-row">
              <div className="pkg-main">
                <span className="pkg-name">{d.name}</span>
                {d.dev && <span className="tag">dev</span>}
                <div className="pkg-meta">
                  {d.range} {installed ? `→ ${installed}` : <span className="error-text">not installed</span>}
                </div>
              </div>
              {installed && workspace.mayHaveComponents(d.name) && (
                <PreviewButton path={d.name} className="pkg-preview" disabled={busy} title={`Preview a component from ${d.name}`}>
                  <PlayIcon />
                </PreviewButton>
              )}
              {canUpdate && (
                <button disabled={busy} title={`Update to ${latest}`} onClick={() => void workspace.addPackage(d.name, `^${latest}`, d.dev)}>
                  ↑ {latest}
                </button>
              )}
              <button disabled={busy} title="Remove" onClick={() => void workspace.removePackage(d.name)}>✕</button>
            </div>
          );
        })}

        <h3>Add package</h3>
        <input
          className="search"
          placeholder={s.allowOnline ? 'Filter offline packages, Enter to search npm' : 'Filter available packages'}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && s.allowOnline && query.trim() && void searchOnline()}
        />
        <div className="muted small">
          {s.available.length} package(s) available offline.{' '}
          <button className="link" onClick={() => importer.current?.click()}>Import .tgz files…</button>
        </div>
        <input
          ref={importer}
          type="file"
          accept=".tgz,.tar.gz,application/gzip"
          multiple
          hidden
          onChange={(e) => {
            if (e.target.files?.length) void workspace.importTarballs(e.target.files);
            e.target.value = '';
          }}
        />
        {matches.map((p) => (
          <AvailableRow key={p.name} pkg={p} installedRange={deps.find((d) => d.name === p.name)?.range} busy={busy} />
        ))}

        <label className="online-toggle">
          <input type="checkbox" checked={s.allowOnline} onChange={(e) => workspace.setAllowOnline(e.target.checked)} />
          Use the online npm registry (needs internet)
        </label>
        {s.allowOnline && (
          <>
            <button disabled={!query.trim()} onClick={() => void searchOnline()}>Search npm for “{query.trim()}”</button>
            {onlineError && <div className="pkg-status error">{onlineError}</div>}
            {online?.map((p) => (
              <div key={p.name} className="pkg-row">
                <div className="pkg-main">
                  <span className="pkg-name">{p.name}</span> <span className="pkg-meta">{p.version}</span>
                  {p.description && <div className="pkg-desc">{p.description}</div>}
                </div>
                <button disabled={busy} onClick={() => void workspace.addPackage(p.name, `^${p.version}`, p.name.startsWith('@types/'))}>
                  Add
                </button>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}

function AvailableRow({ pkg, installedRange, busy }: { pkg: AvailablePackage; installedRange?: string; busy: boolean }) {
  const [version, setVersion] = useState(pkg.latest);
  const [dev, setDev] = useState(pkg.name.startsWith('@types/'));
  const range = version === pkg.latest ? `^${version}` : version;
  return (
    <div className="pkg-row">
      <div className="pkg-main">
        <span className="pkg-name">{pkg.name}</span>
        {pkg.sources.includes('imported') && <span className="tag">imported</span>}
        {pkg.description && <div className="pkg-desc">{pkg.description}</div>}
        <div className="pkg-controls">
          <select value={version} onChange={(e) => setVersion(e.target.value)} aria-label={`${pkg.name} version`}>
            {pkg.versions.map((v) => (
              <option key={v} value={v}>{v}</option>
            ))}
          </select>
          <label title="Add to devDependencies">
            <input type="checkbox" checked={dev} onChange={(e) => setDev(e.target.checked)} /> dev
          </label>
        </div>
      </div>
      <button disabled={busy || installedRange === range} onClick={() => void workspace.addPackage(pkg.name, range, dev)}>
        {installedRange ? (installedRange === range ? 'Added' : 'Change') : 'Add'}
      </button>
    </div>
  );
}
