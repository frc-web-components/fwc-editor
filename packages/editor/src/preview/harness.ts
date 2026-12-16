// The entry point built instead of the app when one component is previewed. It
// renders the component, inside the project's src/preview.tsx wrapper
// if there is one, with props from the editor's props panel:
//
//   editor ──{ type: 'bindings' }──▶ harness: props are fixed values or topic names
//   editor ──{ type: 'connect' }───▶ harness: the robot address, from the Sources tab
//   editor ◀──{ type: 'ready' }───── harness: asks for the current bindings and robot
//   editor ◀──{ type: 'topics' }──── harness: the NetworkTables topics the project's store sees,
//                                    and the simulated devices its WPILib WebSocket store sees
//
// When the whole app is previewed, APP_PATH is built instead of the app's entry: it
// runs the app and sends 'ready' and 'topics'. On 'connect' it connects the app's
// NetworkTables store, and sets the app's connection settings (useConnectionSettings),
// which the templates' title bars pick the robot with. When the app's title bar changes
// them, it tells the editor:
//
//   editor ◀──{ type: 'robot' }───── app: the robot the app picked
//
// The app connects to the simulator's WebSocket itself.
//
// Bindings change without a rebuild. Topic values come from the project's own
// NetworkTables store (useNt4Store from @frc-web-components/react, as in the
// template), the same one `useNTValue` reads in the generated code. Device fields come
// from its WPILib WebSocket store (useWpilibWsStore), which `useWpilibWsValue` reads.
import type { HarnessBinding } from './codegen';

export const HARNESS_PATH = '/__fwc__/preview-entry.ts';

/**
 * Where the project's NetworkTables store comes from: a project file or a package,
 * and the name it's exported as there ('default' for a default export).
 */
export interface StoreImport {
  from: string;
  name: string;
}

/** Imports a store as `as`, or declares `as` undefined without one. */
function importStore(s: StoreImport | undefined, as: string): string {
  if (!s) return `const ${as} = undefined;`;
  const from = JSON.stringify(s.from);
  return s.name === 'default' ? `import ${as} from ${from};` : `import { ${s.name} as ${as} } from ${from};`;
}

interface TopicState {
  value: unknown;
  type: string;
}
interface NtState {
  topics: Record<string, TopicState>;
  isConnected?: boolean;
  address?: string;
  /** Whether the project filled it with mock data (useNt4Store.mock). */
  isMock?: boolean;
  connect?: (address: string) => void;
}
/** The parts of a zustand store hook the harness uses. */
interface ZustandStore<S> {
  <U>(select: (s: S) => U): U;
  getState(): S;
  subscribe(listener: () => void): () => void;
}
type NtStore = ZustandStore<NtState>;

type Devices = Record<string, Record<string, Record<string, unknown>>>;
interface SimState {
  devices: Devices;
  isConnected?: boolean;
  isStarted?: boolean;
  hostname?: string;
  port?: number;
  connect?: (options?: { hostname?: string }) => void;
  disconnect?: () => void;
}
type SimStore = ZustandStore<SimState>;

/** The app's connection settings, as useConnectionSettings keeps them. */
interface RobotSettings {
  mode: 'simulation' | 'robot';
  teamNumber: number | null;
}
type SettingsStore = ZustandStore<RobotSettings> & { setState(patch: Partial<RobotSettings>): void };

interface HarnessDeps {
  React: typeof import('react');
  createRoot: typeof import('react-dom/client').createRoot;
  target: Record<string, unknown>;
  /** The export of `target` to show. */
  exportName: string;
  Wrapper?: unknown;
  store?: unknown;
  /** The project's WPILib WebSocket store. */
  sim?: unknown;
  /** Null until the editor has read the component's props, so required ones have values. */
  bindings: Record<string, HarnessBinding> | null;
  /** The robot to connect to, chosen in the editor. */
  address: string;
  /** The component, as people know it, for messages: "Card in /src/Card.tsx". */
  label: string;
  reportData: typeof reportData;
}

// Tells the editor which topics the NetworkTables store has, and which device fields
// the WPILib WebSocket store has, with their types and a short text of their values, at
// most a few times a second. Struct and array values also get their fields, for the
// topics tree, and structs their shape (see shape.ts), from the struct's schema, to match
// them to props. Runs in the preview iframe, from its source text, so it may only use its
// arguments and browser globals.
function reportData(rawNt: unknown, rawSim: unknown) {
  const isStore = (s: unknown) => typeof s === 'function' && typeof (s as { getState?: unknown }).getState === 'function';
  const store = isStore(rawNt) ? (rawNt as NtStore) : undefined;
  const sim = isStore(rawSim) ? (rawSim as SimStore) : undefined;
  if (!store && !sim) return;
  const show = (v: unknown): string => {
    if (Array.isArray(v)) return `[${v.length}]`;
    if (typeof v === 'number') return String(Math.round(v * 1000) / 1000);
    if (typeof v === 'string') return v.length > 40 ? JSON.stringify(v.slice(0, 40) + '…') : JSON.stringify(v);
    if (typeof v === 'boolean') return String(v);
    if (v instanceof Uint8Array) return `${v.length} bytes`;
    // A struct's fields are shown below it, and its type beside it.
    return '';
  };

  type Shape = { t: string; of?: Shape; fields?: Record<string, Shape> };
  const isLeaf = (v: unknown) => v === null || typeof v !== 'object' || v instanceof Uint8Array;

  // The fields of a struct or array, as paths below the topic, up to a limit.
  const MAX_FIELDS = 100;
  const fieldsOf = (value: unknown): [string, string][] | undefined => {
    if (isLeaf(value)) return undefined;
    const out: [string, string][] = [];
    let more = 0;
    const walk = (v: unknown, path: string) => {
      if (out.length >= MAX_FIELDS) {
        more++;
        return;
      }
      if (isLeaf(v)) {
        out.push([path, show(v)]);
        return;
      }
      const entries = Array.isArray(v) ? v.map((item, i) => [String(i), item] as const) : Object.entries(v as object);
      if (!entries.length && path) out.push([path, Array.isArray(v) ? '[0]' : '{}']);
      for (const [key, item] of entries) walk(item, path ? `${path}/${key}` : key);
    };
    walk(value, '');
    if (more) out.push(['…', `${more} more`]);
    return out;
  };

  // A struct's shape from its schema, which the store keeps at /.schema/struct:<name>.
  const NUMBERS = ['int8', 'int16', 'int32', 'int64', 'uint8', 'uint16', 'uint32', 'uint64', 'float', 'float32', 'double', 'float64'];
  const schemaShape = (topics: Record<string, TopicState>, name: string, depth: number): Shape | undefined => {
    const schema = topics[`/.schema/struct:${name}`]?.value as { valueSchemas?: { name: string; type: string; enum: unknown; arrayLength: number | null }[] } | undefined;
    if (!schema?.valueSchemas || depth > 5) return undefined;
    const fields: Record<string, Shape> = {};
    for (const v of schema.valueSchemas) {
      let field: Shape | undefined;
      if (v.type === 'char') field = { t: 'string' };
      else if (v.enum) field = { t: 'unknown' };
      else if (v.type === 'bool') field = { t: 'boolean' };
      else if (NUMBERS.includes(v.type)) field = { t: 'number' };
      else field = schemaShape(topics, v.type, depth + 1);
      if (!field) return undefined;
      fields[v.name] = v.arrayLength !== null && v.type !== 'char' ? { t: 'array', of: field } : field;
    }
    return { t: 'object', fields };
  };
  // Without the schema, the shape of the value itself.
  const valueShape = (v: unknown): Shape => {
    if (typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean') return { t: typeof v };
    if (Array.isArray(v)) return { t: 'array', of: v.length ? valueShape(v[0]) : { t: 'unknown' } };
    if (isLeaf(v)) return { t: 'unknown' };
    const fields: Record<string, Shape> = {};
    for (const [key, field] of Object.entries(v as object)) fields[key] = valueShape(field);
    return { t: 'object', fields };
  };
  const structShape = (topics: Record<string, TopicState>, type: string, value: unknown): Shape | undefined => {
    // Protobuf topics the store decodes, such as a commands v3 scheduler, have no schema
    // here, so their shape is their value's.
    if (type.startsWith('proto:')) return isLeaf(value) ? undefined : valueShape(value);
    if (!type.startsWith('struct:')) return undefined;
    const array = type.endsWith('[]');
    const name = type.slice('struct:'.length, array ? -2 : undefined);
    const item = schemaShape(topics, name, 0) ?? (array ? (Array.isArray(value) && value.length ? valueShape(value[0]) : undefined) : valueShape(value));
    if (!item) return array ? { t: 'array', of: { t: 'unknown' } } : undefined;
    return array ? { t: 'array', of: item } : item;
  };

  // A device field's value has no NT4 type, so it gets the one its value would have.
  const BASIC: Record<string, string> = { number: 'double', boolean: 'boolean', string: 'string' };
  const simType = (v: unknown): string => {
    if (BASIC[typeof v]) return BASIC[typeof v];
    if (v instanceof Uint8Array) return 'raw';
    if (Array.isArray(v)) {
      const item = v.length ? BASIC[typeof v[0]] : undefined;
      if (item && v.every((x) => typeof x === typeof v[0])) return item + '[]';
      return v.length && v.every((x) => !isLeaf(x) && !Array.isArray(x)) ? 'object[]' : 'array';
    }
    return isLeaf(v) ? 'unknown' : 'object';
  };

  const ntReport = () => {
    if (!store) return null;
    const s = store.getState();
    const topics = Object.keys(s.topics)
      .sort()
      .map((key) => {
        const { type, value } = s.topics[key];
        const row: unknown[] = [key, type, show(value)];
        // Schemas are for decoding, not for showing.
        if (type === 'structschema') return row;
        const fields = fieldsOf(value);
        const shape = structShape(s.topics, type, value);
        if (fields || shape) row.push(fields, shape);
        return row;
      });
    return { connected: !!s.isConnected, mock: !!s.isMock, address: String(s.address ?? ''), topics };
  };

  const simReport = () => {
    if (!sim) return null;
    const s = sim.getState();
    const signals: unknown[][] = [];
    for (const [type, byDevice] of Object.entries(s.devices ?? {})) {
      for (const [device, fields] of Object.entries(byDevice)) {
        for (const [field, value] of Object.entries(fields)) {
          const valueType = simType(value);
          const row: unknown[] = [type, device, field, valueType, show(value)];
          const subfields = fieldsOf(value);
          const shape = valueType === 'object' || valueType === 'object[]' ? valueShape(value) : undefined;
          if (subfields || shape) row.push(subfields, shape);
          signals.push(row);
        }
      }
    }
    const address = s.hostname ? `${s.hostname}:${s.port ?? 3300}` : '';
    return { connected: !!s.isConnected, started: !!s.isStarted, address, signals };
  };

  let last = '';
  let timer: ReturnType<typeof setTimeout> | undefined;
  const report = () => {
    timer = undefined;
    const message = { nt: ntReport(), sim: simReport() };
    const text = JSON.stringify(message);
    if (text !== last) {
      last = text;
      parent.postMessage({ __fwc: 1, type: 'topics', ...message }, '*');
    }
  };
  const schedule = () => {
    if (timer === undefined) timer = setTimeout(report, 300);
  };
  store?.subscribe(schedule);
  sim?.subscribe(schedule);
  report();
}

// Runs in the preview iframe, from its source text, so it may only use its arguments
// and browser globals. No JSX: it isn't compiled for the project's React.
function harness(deps: HarnessDeps) {
  const React = deps.React;
  const h = React.createElement;
  const send = (type: string, data: Record<string, unknown>) => parent.postMessage({ __fwc: 1, type, ...data }, '*');

  let bindings = deps.bindings;
  const listeners = new Set<() => void>();

  const isStore = (s: unknown) => typeof s === 'function' && typeof (s as { getState?: unknown }).getState === 'function';
  const store = isStore(deps.store) ? (deps.store as NtStore) : undefined;
  const sim = isStore(deps.sim) ? (deps.sim as SimStore) : undefined;
  const noTopics: Record<string, TopicState> = {};
  const noDevices: Devices = {};
  const useTopics = store ? () => store((s) => s.topics) : () => noTopics;
  const useDevices = sim ? () => sim((s) => s.devices) : () => noDevices;
  deps.reportData(store, sim);

  // The editor picks the robot, so the project's own connection code isn't needed here.
  // Only the simulator has the WPILib WebSocket, on this computer.
  let address: string | undefined;
  const connect = (to: string) => {
    if (to === address) return;
    address = to;
    const c = store?.getState().connect;
    if (typeof c === 'function') c(to);
    const s = sim?.getState();
    if (to === 'localhost') s?.connect?.({ hostname: 'localhost' });
    else s?.disconnect?.();
  };
  connect(deps.address);

  addEventListener('message', (e: MessageEvent) => {
    if (e.source !== parent || e.data?.__fwc !== 1) return;
    if (e.data.type === 'bindings') {
      bindings = e.data.bindings;
      for (const l of listeners) l();
    } else if (e.data.type === 'connect') connect(String(e.data.address));
  });
  const subscribe = (l: () => void) => {
    listeners.add(l);
    return () => void listeners.delete(l);
  };

  const box = { padding: 16, margin: 0, font: '13px/1.45 ui-monospace, Consolas, monospace', whiteSpace: 'pre-wrap' as const };

  interface BoundaryProps {
    resetKey: string;
    children?: import('react').ReactNode;
  }
  interface BoundaryState {
    error?: unknown;
    resetKey: string;
  }
  // Shows a render error in place of the component, until the bindings change.
  class Boundary extends React.Component<BoundaryProps, BoundaryState> {
    constructor(props: BoundaryProps) {
      super(props);
      this.state = { resetKey: props.resetKey };
    }
    static getDerivedStateFromError(error: unknown) {
      return { error };
    }
    static getDerivedStateFromProps(props: BoundaryProps, state: BoundaryState) {
      return props.resetKey !== state.resetKey ? { error: undefined, resetKey: props.resetKey } : null;
    }
    render() {
      const e = this.state.error;
      if (e === undefined) return this.props.children;
      return h('pre', { style: { ...box, color: '#b00020' } }, e instanceof Error ? e.stack || e.message : String(e));
    }
  }

  const Target = deps.target[deps.exportName] as import('react').ComponentType<Record<string, unknown>> | undefined;
  const isComponent = typeof Target === 'function' || (typeof Target === 'object' && Target !== null && '$$typeof' in Target);

  function Live() {
    const current = React.useSyncExternalStore(subscribe, () => bindings);
    const topics = useTopics();
    const devices = useDevices();
    const props: Record<string, unknown> = {};
    if (current === null) return null;
    for (const [name, b] of Object.entries(current)) {
      if ('value' in b) {
        props[name] = b.value;
        continue;
      }
      const v = 'topic' in b ? topics[b.topic]?.value : devices[b.sim[0]]?.[b.sim[1]]?.[b.sim[2]];
      props[name] = v === undefined ? b.fallback : Array.isArray(v) ? v.slice() : v;
    }
    if (!isComponent) return h('pre', { style: box }, `${deps.label} is not a React component.`);
    return h(Boundary, { resetKey: JSON.stringify(current) }, h(Target!, props));
  }

  const Wrapper = deps.Wrapper as import('react').ComponentType<{ children?: import('react').ReactNode }> | undefined;
  let root = document.getElementById('root');
  if (!root) {
    root = document.createElement('div');
    document.body.append(root);
  }
  deps
    .createRoot(root)
    .render(h(React.StrictMode, null, h(Boundary, { resetKey: '' }, Wrapper ? h(Wrapper, null, h(Live)) : h(Live))));
  send('ready', {});
}

export interface HarnessOptions {
  /** The module the component is imported from. */
  componentPath: string;
  exportName: string;
  label: string;
  /** The project's src/preview.tsx, whose default export wraps the component. */
  wrapperPath?: string;
  /** The project's NetworkTables store. */
  store?: StoreImport;
  /** The project's WPILib WebSocket store. */
  simStore?: StoreImport;
  bindings: Record<string, HarnessBinding> | null;
  /** The robot to connect to: "localhost", a team number or an address. */
  address: string;
}

export function harnessEntry(o: HarnessOptions): string {
  const q = JSON.stringify;
  return [
    `import * as React from 'react';`,
    `import { createRoot } from 'react-dom/client';`,
    `import * as target from ${q(o.componentPath)};`,
    o.wrapperPath ? `import Wrapper from ${q(o.wrapperPath)};` : `const Wrapper = undefined;`,
    importStore(o.store, 'store'),
    importStore(o.simStore, 'sim'),
    '',
    `(${harness.toString()})({ React, createRoot, target, Wrapper, store, sim, bindings: ${q(o.bindings)}, address: ${q(o.address)}, exportName: ${q(o.exportName)}, label: ${q(o.label)}, reportData: ${reportData.toString()} });`,
    '',
  ].join('\n');
}

// Connects the app to the robot picked in the editor's Sources tab, and tells the editor
// when the app picks another one itself. Runs in the preview iframe, from its source
// text, so it may only use its arguments and browser globals.
function followRobot(rawNt: unknown, rawSettings: unknown) {
  const isStore = (s: unknown) => typeof s === 'function' && typeof (s as { getState?: unknown }).getState === 'function';
  const nt = isStore(rawNt) ? (rawNt as NtStore) : undefined;
  const settings = isStore(rawSettings) && typeof (rawSettings as { setState?: unknown }).setState === 'function' ? (rawSettings as SettingsStore) : undefined;
  if (!nt && !settings) return;
  // Set while applying the editor's choice, so it isn't sent back.
  let applying = false;
  addEventListener('message', (e: MessageEvent) => {
    if (e.source !== parent || e.data?.__fwc !== 1 || e.data.type !== 'connect') return;
    const mode = e.data.mode === 'robot' ? 'robot' : 'simulation';
    const teamNumber = typeof e.data.team === 'number' ? e.data.team : null;
    const s = settings?.getState();
    if (settings && s && (s.mode !== mode || s.teamNumber !== teamNumber)) {
      applying = true;
      try {
        settings.setState({ mode, teamNumber });
      } finally {
        applying = false;
      }
    }
    // For apps that don't use the settings. In apps that do, they connect to the same address, which changes nothing.
    const connect = nt?.getState().connect;
    if (typeof connect === 'function') connect(String(e.data.address));
  });
  // The app's own title bar picks a robot too: the Sources tab follows it.
  settings?.subscribe(() => {
    if (applying) return;
    const { mode, teamNumber } = settings.getState();
    parent.postMessage({ __fwc: 1, type: 'robot', mode, team: teamNumber }, '*');
  });
  parent.postMessage({ __fwc: 1, type: 'ready' }, '*');
}

/** Built instead of the app's entry, so the editor sees the app's topics and simulated devices too, and picks its robot. */
export const APP_PATH = '/__fwc__/app-entry.ts';

export interface AppStores {
  /** The NetworkTables store. */
  store?: StoreImport;
  /** The WPILib WebSocket store. */
  sim?: StoreImport;
  /** The connection settings the templates' title bars use. */
  settings?: StoreImport;
}

export function appEntry(entryPath: string, stores: AppStores): string {
  return [
    `import ${JSON.stringify(entryPath)};`,
    importStore(stores.store, 'store'),
    importStore(stores.sim, 'sim'),
    importStore(stores.settings, 'settings'),
    '',
    `(${reportData.toString()})(store, sim);`,
    `(${followRobot.toString()})(store, settings);`,
    '',
  ].join('\n');
}
