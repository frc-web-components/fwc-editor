import { useEffect, useRef } from 'react';
import { useStore } from '../lib/store';
import { workspace, type ConsoleLevel } from '../workspace';
import type { BuildMessage } from '../bundler/protocol';

// No allow-same-origin: user code runs in an opaque origin and cannot reach the
// editor's IndexedDB/localStorage. fetch and WebSocket still work, using CORS.
const SANDBOX = 'allow-scripts allow-forms allow-modals allow-popups allow-downloads allow-pointer-lock';

export function Preview() {
  const frame = useRef<HTMLIFrameElement>(null);
  const doc = useStore(workspace.store, (s) => s.previewDoc);
  const key = useStore(workspace.store, (s) => s.previewKey);
  const errors = useStore(workspace.store, (s) => s.buildErrors);
  const building = useStore(workspace.store, (s) => s.building);
  const installError = useStore(workspace.store, (s) => (s.installing ? undefined : s.installError));

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !e.data?.__fwc) return;
      if (e.data.type === 'console') workspace.log(e.data.level as ConsoleLevel, String(e.data.text));
      else if (e.data.type === 'clear') workspace.clearConsole();
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const popOut = () => {
    const url = URL.createObjectURL(new Blob([doc], { type: 'text/html' }));
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  return (
    <div className="preview">
      <div className="panel-toolbar">
        <span className="panel-title">Preview</span>
        {building && <span className="muted small">building…</span>}
        <span className="spacer" />
        <button onClick={() => void workspace.rebuild()} title="Rebuild and reload">⟳ Reload</button>
        <button onClick={popOut} disabled={!doc} title="Open in a new tab">↗</button>
      </div>
      <div className="preview-body">
        {doc && <iframe key={key} ref={frame} title="Preview" sandbox={SANDBOX} srcDoc={doc} />}
        {(errors.length > 0 || installError) && <BuildErrors errors={errors} installError={installError} />}
      </div>
    </div>
  );
}

function BuildErrors({ errors, installError }: { errors: BuildMessage[]; installError?: string }) {
  return (
    <div className="build-errors" role="alert">
      {installError && (
        <>
          <h3>Package install failed</h3>
          <div className="build-error">
            <pre>{installError}</pre>
            <button onClick={() => void workspace.install()}>Retry install</button>
          </div>
        </>
      )}
      {errors.length > 0 && <h3>Build failed</h3>}
      {errors.map((e, i) => (
        <div key={i} className="build-error">
          {e.file ? (
            <button className="link" onClick={() => workspace.openFile(e.file!, e.line, e.column)}>
              {e.file}:{e.line}:{e.column}
            </button>
          ) : null}
          <pre>{e.text}</pre>
          {e.lineText && <pre className="line-text">{e.lineText}</pre>}
        </div>
      ))}
    </div>
  );
}

export function ConsolePanel() {
  const entries = useStore(workspace.store, (s) => s.console);
  const warnings = useStore(workspace.store, (s) => s.buildWarnings);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // Not an expression body: newer browsers return a Promise from scrollIntoView.
    end.current?.scrollIntoView({ block: 'end' });
  }, [entries]);

  return (
    <div className="console">
      <div className="panel-toolbar">
        <span className="panel-title">Console</span>
        <span className="spacer" />
        <button onClick={() => workspace.clearConsole()}>Clear</button>
      </div>
      <div className="console-scroll">
        {warnings.map((w, i) => (
          <div key={'w' + i} className="console-line warn">
            ⚠ {w.file ? (
              <button className="link" onClick={() => workspace.openFile(w.file!, w.line, w.column)}>
                {w.file}:{w.line}
              </button>
            ) : null}{' '}
            {w.text}
          </div>
        ))}
        {entries.map((e) => (
          <div key={e.id} className={'console-line ' + e.level}>
            {e.count > 1 && <span className="count">{e.count}</span>}
            <pre>{e.text}</pre>
          </div>
        ))}
        <div ref={end} />
      </div>
    </div>
  );
}
