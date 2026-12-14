import { useStore } from '../lib/store';
import { workspace } from '../workspace';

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
