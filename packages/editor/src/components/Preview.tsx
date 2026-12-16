import { useEffect, useRef, type ReactNode } from 'react';
import { useStore } from '../lib/store';
import { robotAddress, workspace, type ConsoleLevel } from '../workspace';
import type { BuildMessage } from '../bundler/protocol';
import { componentLabel, type FoundComponent } from '../preview/components';
import { PreviewButton } from './PreviewButton';

// No allow-same-origin: user code runs in an opaque origin and cannot reach the
// editor's IndexedDB/localStorage. fetch and WebSocket still work, using CORS.
const SANDBOX = 'allow-scripts allow-forms allow-modals allow-popups allow-downloads allow-pointer-lock';

// Chrome's Local Network Access: when the editor is served from a public origin (such as
// GitHub Pages), requests from the preview to the robot (local network) or to a simulator
// (localhost) need the permission, and an iframe only gets it if its parent delegates it.
// The preview's origin is opaque, so the allowlist must be "*": the default ('src') would
// not match it. local-network-access is the older name of the two tokens together.
const ALLOW = 'local-network *; loopback-network *; local-network-access *';

/** The active file and the components in it. */
function useActiveComponents(): [string | undefined, FoundComponent[]] {
  const active = useStore(workspace.store, (s) => s.activePath);
  useStore(workspace.store, (s) => s.previewKey); // re-check after each build
  useStore(workspace.store, (s) => s.dirty); // and when the file is first edited
  return [active, active ? workspace.componentsIn(active) : []];
}

export function Preview() {
  const frame = useRef<HTMLIFrameElement>(null);
  const doc = useStore(workspace.store, (s) => s.previewDoc);
  const key = useStore(workspace.store, (s) => s.previewKey);
  const errors = useStore(workspace.store, (s) => s.buildErrors);
  const building = useStore(workspace.store, (s) => s.building);
  const installError = useStore(workspace.store, (s) => (s.installing ? undefined : s.installError));
  const component = useStore(workspace.store, (s) => s.componentPreview);
  const bindings = useStore(workspace.store, (s) => s.bindings);
  const props = useStore(workspace.store, (s) => s.componentProps);
  const propsError = useStore(workspace.store, (s) => s.componentPropsError);
  const [active, components] = useActiveComponents();
  // One button for the active file's component, or a list to pick one from.
  const only = components.length === 1 ? components[0] : undefined;
  const onlyShown = !!only && !!component && component.path === active && component.name === only.name;

  useEffect(() => {
    const onMessage = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow || !e.data?.__fwc) return;
      if (e.data.type === 'console') workspace.log(e.data.level as ConsoleLevel, String(e.data.text));
      else if (e.data.type === 'clear') workspace.clearConsole();
      else if (e.data.type === 'ready') {
        sendBindings();
        sendAddress();
      }
      else if (e.data.type === 'robot') {
        const team = typeof e.data.team === 'number' ? e.data.team : null;
        workspace.setRobot({ mode: e.data.mode === 'robot' ? 'robot' : 'simulation', team });
      } else if (e.data.type === 'topics') {
        const { nt, sim } = e.data;
        workspace.setData(
          nt ? { connected: !!nt.connected, mock: !!nt.mock, address: String(nt.address), topics: Array.isArray(nt.topics) ? nt.topics : [] } : undefined,
          sim
            ? { connected: !!sim.connected, started: !!sim.started, address: String(sim.address), signals: Array.isArray(sim.signals) ? sim.signals : [] }
            : undefined,
        );
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  // The previewed component gets new props without a rebuild.
  const sendBindings = () => {
    if (workspace.state.componentPreview) frame.current?.contentWindow?.postMessage({ __fwc: 1, type: 'bindings', bindings: workspace.previewBindings() }, '*');
  };
  useEffect(sendBindings, [bindings, props, propsError]);

  // The robot picked in the Sources tab, for a previewed component or the app.
  const robot = useStore(workspace.store, (s) => s.robot);
  const sendAddress = () => {
    const r = workspace.state.robot;
    frame.current?.contentWindow?.postMessage({ __fwc: 1, type: 'connect', address: robotAddress(r), mode: r.mode, team: r.team }, '*');
  };
  useEffect(sendAddress, [robot]);

  const popOut = () => {
    const url = URL.createObjectURL(new Blob([doc], { type: 'text/html' }));
    window.open(url, '_blank');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  return (
    <div className="preview">
      <div className="panel-toolbar">
        <span className="panel-title">Preview</span>
        {component && (
          <span className="preview-target" title={component.path}>
            {componentLabel(component.path, component.name)}
          </span>
        )}
        {building && <span className="muted small">building…</span>}
        <span className="spacer" />
        {active && components.length > 0 && !onlyShown && (
          <PreviewButton path={active} title={`Show only ${only ? componentLabel(active, only.name) : 'a component in ' + active}, and set its props`}>
            ▶ Preview {only ? componentLabel(active, only.name) : '▾'}
          </PreviewButton>
        )}
        {component && (
          <button onClick={() => void workspace.previewComponent(undefined)} title="Show the whole app">
            Show app
          </button>
        )}
        <button onClick={() => void workspace.rebuild()} title="Rebuild and reload">⟳ Reload</button>
        <button onClick={popOut} disabled={!doc} title="Open in a new tab">↗</button>
      </div>
      <div className="preview-body">
        {doc && <iframe key={key} ref={frame} title="Preview" sandbox={SANDBOX} allow={ALLOW} srcDoc={doc} />}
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

/** The console. `tabs` switch the panel it shares with the props. */
export function ConsolePanel({ tabs }: { tabs: ReactNode }) {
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
        {tabs}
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
