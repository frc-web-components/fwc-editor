// The page a live example runs in. It compiles the example's code in the browser and shows
// the component it exports, with mock NetworkTables data that the docs page shows and
// changes. plugin.ts bundles it with React and @frc-web-components/react.

import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { transform } from 'sucrase';
import * as fwc from '@frc-web-components/react';
import type { FromSandbox, ToSandbox, Topic } from '../protocol';

const { useNt4Store } = fwc;

/** What an example can import. */
const MODULES: Record<string, unknown> = {
  react: React,
  'react/jsx-runtime': jsxRuntime,
  '@frc-web-components/react': fwc,
  '@frc-web-components/react/hooks': fwc,
};

const send = (message: FromSandbox) => parent.postMessage(message, '*');

// ---- the mock data ----------------------------------------------------------

let startTopics: Record<string, unknown> = {};
// Right away, so it never looks for a robot on the reader's computer.
useNt4Store.mock();

let reported: unknown;
let reporting = false;
function reportTopics() {
  reporting = false;
  const { topics } = useNt4Store.getState();
  if (topics === reported) return;
  reported = topics;
  send({ type: 'topics', topics: Object.entries(topics).map(([key, { type, value }]): Topic => [key, type, value]) });
}
useNt4Store.subscribe(({ isMock }) => {
  // An example that makes its own mock data has stopped it.
  if (!isMock) useNt4Store.mock(startTopics);
  if (reporting) return;
  reporting = true;
  requestAnimationFrame(reportTopics);
});

// ---- the example ------------------------------------------------------------

const errorBox = document.getElementById('error')!;
function showError(error: unknown) {
  errorBox.hidden = error === undefined;
  errorBox.textContent = error instanceof Error ? `${error.name}: ${error.message}` : String(error);
}
// Errors in event handlers and timers.
addEventListener('error', (e) => showError(e.error ?? e.message));
addEventListener('unhandledrejection', (e) => showError(e.reason));

class Boundary extends React.Component<{ children?: React.ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    showError(error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** Runs an example's code, and returns the component to show: its default export, or the last one it exports. */
function compile(source: string): React.ComponentType {
  const { code } = transform(source, {
    transforms: ['typescript', 'jsx', 'imports'],
    jsxRuntime: 'automatic',
    production: true,
  });
  const exports: Record<string, unknown> = {};
  const require = (name: string) => {
    if (name in MODULES) return MODULES[name];
    throw new Error(`Examples on this page can import react and @frc-web-components/react, but not "${name}".`);
  };
  new Function('require', 'exports', code)(require, exports);
  const components = Object.keys(exports).filter((name) => /^[A-Z]/.test(name) && typeof exports[name] === 'function');
  const component = exports.default ?? exports[components.at(-1) ?? ''];
  if (typeof component !== 'function') throw new Error('Export a component to show it.');
  return component as React.ComponentType;
}

const root = createRoot(document.getElementById('root')!);
let runs = 0;

function run(code: string, topics?: Record<string, unknown>) {
  if (topics) {
    startTopics = topics;
    flushSync(() => root.render(null));
    useNt4Store.mock(topics);
  }
  let Example: React.ComponentType;
  try {
    Example = compile(code);
  } catch (error) {
    // Half-typed code. What it showed before stays.
    showError(error);
    return;
  }
  showError(undefined);
  root.render(
    <Boundary key={++runs}>
      <Example />
    </Boundary>,
  );
}

// ---- the docs page ----------------------------------------------------------

addEventListener('message', (e: MessageEvent<ToSandbox>) => {
  if (e.source !== parent) return;
  const message = e.data;
  if (message.type === 'run') run(message.code, message.topics);
  else if (message.type === 'set') {
    const [key, type, value] = message.topic;
    useNt4Store.getState().updateTopic(key, value, type);
  } else if (message.type === 'remove') {
    const { [message.key]: _, ...topics } = useNt4Store.getState().topics;
    useNt4Store.setState({ topics });
  }
});

const main = document.querySelector('main')!;
new ResizeObserver(() => send({ type: 'height', height: main.offsetHeight })).observe(main);

send({ type: 'ready' });
