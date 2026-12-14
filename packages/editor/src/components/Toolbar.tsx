import { useRef, useState } from 'react';
import { useStore } from '../lib/store';
import { workspace } from '../workspace';
import { NewProjectDialog } from './NewProjectDialog';
import { askText } from './TextPrompt';
import { APP_BUILD_DATE, APP_COMMIT, APP_COMMIT_URL, APP_VERSION } from '../version';

/**
 * The version, with a card of build details that opens on hover or focus. The card
 * stays open while the pointer is over it, so its commit link can be clicked.
 */
function VersionInfo() {
  return (
    <span className="app-version" tabIndex={0} aria-label={`FWC Editor version ${APP_VERSION}`}>
      <span className="app-version-label">v{APP_VERSION}</span>
      <span className="app-version-popover">
        <span className="app-version-card">
          <strong>FWC Editor {APP_VERSION}</strong>
          {APP_COMMIT && (
            <span>
              Commit{' '}
              {APP_COMMIT_URL ? (
                <a href={APP_COMMIT_URL} target="_blank" rel="noopener noreferrer">
                  {APP_COMMIT}
                </a>
              ) : (
                APP_COMMIT
              )}
            </span>
          )}
          <span>Built {new Date(APP_BUILD_DATE).toLocaleString()}</span>
        </span>
      </span>
    </span>
  );
}

export function Toolbar() {
  const projects = useStore(workspace.store, (s) => s.projects);
  const projectId = useStore(workspace.store, (s) => s.projectId);
  const projectName = useStore(workspace.store, (s) => s.projectName);
  const dirty = useStore(workspace.store, (s) => s.dirty.length);
  const busy = useStore(workspace.store, (s) => s.installing || s.building);
  const importer = useRef<HTMLInputElement>(null);
  const [creating, setCreating] = useState(false);

  return (
    <header className="toolbar">
      <span className="brand">FWC Editor</span>
      <VersionInfo />
      <select value={projectId ?? ''} onChange={(e) => void workspace.openProject(e.target.value)} aria-label="Project">
        {projects.map((p) => (
          <option key={p.id} value={p.id}>{p.id === projectId ? projectName : p.name}</option>
        ))}
      </select>
      <button onClick={() => setCreating(true)} title="Start a project from a template">New</button>
      <NewProjectDialog open={creating} onClose={() => setCreating(false)} />
      <button
        onClick={async () => {
          const name = await askText('Rename project:', projectName);
          if (name) void workspace.renameProject(name);
        }}
      >
        Rename
      </button>
      <button
        onClick={() => projectId && confirm(`Delete project “${projectName}”? This cannot be undone.`) && void workspace.deleteProject(projectId)}
      >
        Delete
      </button>
      <span className="sep" />
      <button className="primary" onClick={() => void workspace.save()} disabled={busy} title="Save all and rebuild (Ctrl+S)">
        Save{dirty ? ` (${dirty})` : ''}
      </button>
      <span className="spacer" />
      <button onClick={() => importer.current?.click()} title="Import a project .zip">Import project</button>
      <input
        ref={importer}
        type="file"
        accept=".zip,application/zip"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void workspace.importProject(f);
          e.target.value = '';
        }}
      />
      <button onClick={() => void workspace.exportProject()} title="Download the source as a .zip (npm/Vite compatible)">Export project</button>
      <button className="primary" onClick={() => void workspace.exportSite()} disabled={busy} title="Production build as a static site .zip">
        Download site
      </button>
    </header>
  );
}

export function StatusBar() {
  const s = useStore(workspace.store, (st) => st);
  return (
    <footer className={'statusbar' + (s.installError && !s.installing ? ' error' : '')}>
      {s.installError && !s.installing ? (
        <span title={s.installError}>
          ✖ Package install failed (details in Packages){' '}
          <button className="statusbar-action" onClick={() => void workspace.install()}>Retry</button>
        </span>
      ) : (
        <span>{s.installing ? `⏳ ${s.installMessage}` : s.building ? 'Building…' : s.buildErrors.length ? `✖ ${s.buildErrors.length} build error(s)` : s.buildTimeMs !== undefined ? `✔ Built in ${s.buildTimeMs.toFixed(0)} ms` : ''}</span>
      )}
      {s.buildWarnings.length > 0 && <span>⚠ {s.buildWarnings.length} warning(s)</span>}
      <span className="spacer" />
      <span>{s.allowOnline ? 'Online registry on' : 'Offline mode'}</span>
      <span>{s.available.length} packages available</span>
    </footer>
  );
}

export function Notice() {
  const notice = useStore(workspace.store, (s) => s.notice);
  if (!notice) return null;
  return (
    <div className={'notice ' + notice.kind} role="status">
      <pre>{notice.text}</pre>
      <button onClick={() => workspace.dismissNotice()} aria-label="Dismiss">×</button>
    </div>
  );
}
