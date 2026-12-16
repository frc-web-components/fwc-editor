import { useEffect, useMemo, useState, type DragEvent, type ReactNode } from 'react';
import { useStore } from '../lib/store';
import { prefs } from '../lib/storage';
import { SIM_MIME, TOPIC_MIME, simHookCall } from '../lib/drag';
import {
  NT_PACKAGE,
  ntItem,
  simItem,
  workspace,
  type DragItem,
  type RobotTarget,
  type SimState,
  type WorkspaceState,
} from '../workspace';
import { componentLabel } from '../preview/components';

/** A topic, or a field of a simulated device: what the tree shows of it, and what dragging it carries. */
interface Leaf {
  item: DragItem;
  /** Its value's type, for the type filter. */
  type: string;
  /** A short text of its value; empty for a struct, whose fields show below it. */
  value: string;
  /** A struct or array value's fields, as paths below it with short texts of their values. */
  fields?: [path: string, value: string][];
  /** What the name filter matches. */
  name: string;
  /** Its tooltip. */
  title: string;
  /** The drag data: its own type, and text for anywhere else. */
  drag: [mime: string, data: string, text: string];
}

interface Entry {
  /** Where it is in the tree, like folders. */
  parts: string[];
  leaf: Leaf;
}

interface TopicNode {
  name: string;
  /** Names it in the set of open folders. */
  key: string;
  leaf?: Leaf;
  children: Map<string, TopicNode>;
  /** How many topics or fields are at or below this node. */
  count: number;
}

/** Groups entries by their parts, like folders. `keyOf` names a folder from the parts down to it. */
function buildTree(entries: Entry[], keyOf: (parts: string[]) => string): TopicNode {
  const root: TopicNode = { name: '', key: '', children: new Map(), count: 0 };
  for (const { parts, leaf } of entries) {
    let node = root;
    node.count++;
    parts.forEach((part, i) => {
      let child = node.children.get(part);
      if (!child) {
        child = { name: part, key: keyOf(parts.slice(0, i + 1)), children: new Map(), count: 0 };
        node.children.set(part, child);
      }
      child.count++;
      node = child;
    });
    if (node !== root) node.leaf = leaf;
  }
  return root;
}

/** A field of a struct or array value, with the fields below it. */
interface FieldNode {
  name: string;
  /** The path below the topic, such as "0/angle". */
  path: string;
  /** A short text of its value, for a field that isn't a struct or array. */
  value?: string;
  children: Map<string, FieldNode>;
}

/** The fields of a value as a tree, in the order of the struct's fields. */
function buildFieldTree(fields: [string, string][]): FieldNode {
  const root: FieldNode = { name: '', path: '', children: new Map() };
  for (const [path, value] of fields) {
    let node = root;
    for (const part of path.split('/')) {
      let child = node.children.get(part);
      if (!child) {
        child = { name: part, path: node.path ? `${node.path}/${part}` : part, children: new Map() };
        node.children.set(part, child);
      }
      node = child;
    }
    node.value = value;
  }
  return root;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
/** Folders first, then topics, each by name. */
const sorted = (n: TopicNode) =>
  [...n.children.values()].sort((a, b) => Number(b.children.size > 0) - Number(a.children.size > 0) || collator.compare(a.name, b.name));

/** Whether a field, or a field below it, has a value containing `query`. */
const fieldMatches = (node: FieldNode, query: string): boolean =>
  node.value !== undefined ? node.value.toLowerCase().includes(query) : [...node.children.values()].some((c) => fieldMatches(c, query));

/** Whether a value, or the value of one of its fields, contains `query`. */
const valueMatches = (leaf: Leaf, query: string) =>
  leaf.value.toLowerCase().includes(query) || !!leaf.fields?.some(([, v]) => v.toLowerCase().includes(query));

const EXPANDED_KEY = 'topicsExpanded';
const COLLAPSED_SOURCES_KEY = 'topicsCollapsedSources';

/** What the directions in a device field's name mean, as WPILib's WebSocket protocol uses them. */
const DIRECTIONS = '< the robot program sets it · > the page sets it · <> both';

function ntEntries(nt: WorkspaceState['nt'], component: boolean): Entry[] {
  return (nt?.topics ?? []).map((t) => ({
    parts: t[0].split('/').filter(Boolean),
    leaf: {
      item: ntItem(t),
      type: t[1],
      value: t[2],
      fields: t[3]?.length ? t[3] : undefined,
      name: t[0],
      title: `${t[0]}\n${t[1]}${t[2] ? ' = ' + t[2] : ''}${component ? '\nDrag onto a prop, or into code' : '\nDrag into code'}`,
      drag: [TOPIC_MIME, t[0], t[0]],
    },
  }));
}

function simEntries(sim: SimState | undefined, component: boolean): Entry[] {
  return (sim?.signals ?? []).map((s) => {
    const [type, device, field, valueType, value, fields] = s;
    // DriverStation and RoboRIO have no device, so their fields are right below their type.
    const parts = device ? [type, device, field] : [type, field];
    return {
      parts,
      leaf: {
        item: simItem(s),
        type: valueType,
        value,
        fields: fields?.length ? fields : undefined,
        name: parts.join('/'),
        title:
          `${simHookCall(type, device, field)}\n${valueType}${value ? ' = ' + value : ''}\n${DIRECTIONS}` +
          (component ? '\nDrag onto a prop, or into code' : '\nDrag into code'),
        drag: [SIM_MIME, JSON.stringify([type, device, field]), simHookCall(type, device, field)],
      },
    };
  });
}

/** NetworkTables topics and the simulator's devices as trees. Either can be dragged onto the previewed component's props, or into code. */
export function TopicsPanel() {
  const nt = useStore(workspace.store, (s) => s.nt);
  const ntAvailable = useStore(workspace.store, (s) => s.ntAvailable);
  const sim = useStore(workspace.store, (s) => s.sim);
  const simAvailable = useStore(workspace.store, (s) => s.simAvailable);
  const robot = useStore(workspace.store, (s) => s.robot);
  const component = useStore(workspace.store, (s) => s.componentPreview);
  const [nameFilter, setNameFilter] = useState('');
  const [valueFilter, setValueFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [expanded, setExpanded] = useState(() => new Set(prefs.get<string[]>(EXPANDED_KEY, [])));
  const [collapsed, setCollapsed] = useState(() => new Set(prefs.get<string[]>(COLLAPSED_SOURCES_KEY, [])));

  const nameQuery = nameFilter.trim().toLowerCase();
  const valueQuery = valueFilter.trim().toLowerCase();
  const filtering = !!(nameQuery || valueQuery || typeFilter);

  const allNt = useMemo(() => (ntAvailable ? ntEntries(nt, !!component) : []), [nt, ntAvailable, component]);
  const allSim = useMemo(() => (simAvailable ? simEntries(sim, !!component) : []), [sim, simAvailable, component]);
  // The types there are now, for the type filter. A chosen type stays listed after its topics are gone.
  const types = useMemo(() => {
    const set = new Set([...allNt, ...allSim].map((e) => e.leaf.type));
    if (typeFilter) set.add(typeFilter);
    return [...set].sort(collator.compare);
  }, [allNt, allSim, typeFilter]);
  const filter = (entries: Entry[]) =>
    filtering
      ? entries.filter(
          ({ leaf }) =>
            (!nameQuery || leaf.name.toLowerCase().includes(nameQuery)) &&
            (!typeFilter || leaf.type === typeFilter) &&
            (!valueQuery || valueMatches(leaf, valueQuery)),
        )
      : entries;
  const shownNt = useMemo(() => filter(allNt), [allNt, filtering, nameQuery, valueQuery, typeFilter]);
  const shownSim = useMemo(() => filter(allSim), [allSim, filtering, nameQuery, valueQuery, typeFilter]);
  const ntTree = useMemo(() => buildTree(shownNt, (parts) => '/' + parts.join('/')), [shownNt]);
  const simTree = useMemo(() => buildTree(shownSim, (parts) => 'sim:' + JSON.stringify(parts)), [shownSim]);

  const toggle = (key: string) => {
    const next = new Set(expanded);
    if (!next.delete(key)) next.add(key);
    setExpanded(next);
    prefs.set(EXPANDED_KEY, [...next]);
  };
  const toggleSource = (source: string) => {
    const next = new Set(collapsed);
    if (!next.delete(source)) next.add(source);
    setCollapsed(next);
    prefs.set(COLLAPSED_SOURCES_KEY, [...next]);
  };

  const onDragStart = (e: DragEvent, leaf: Leaf) => {
    const [mime, data, text] = leaf.drag;
    e.dataTransfer.setData(mime, data);
    e.dataTransfer.setData('text/plain', text);
    e.dataTransfer.effectAllowed = 'copy';
    workspace.setDragTopic(leaf.item);
  };

  // The fields of a struct or array value, below it. While filtering by value, only the
  // fields with a matching value show, with the fields that hold them open.
  const renderFields = (owner: TopicNode, leaf: Leaf, node: FieldNode, depth: number): ReactNode =>
    [...node.children.values()].map((f) => {
      const key = `${owner.key}#${f.path}`;
      const isDir = f.children.size > 0;
      const matched = !!valueQuery && fieldMatches(f, valueQuery);
      if (valueQuery && !matched && !leaf.value.toLowerCase().includes(valueQuery)) return null;
      const open = isDir && (matched || expanded.has(key));
      const isArray = isDir && [...f.children.keys()].every((k) => /^\d+$/.test(k));
      return (
        <div key={key}>
          <div
            className="tree-row topic-row topic-field"
            style={{ paddingLeft: 8 + depth * 12 }}
            title={`${leaf.item.name} › ${f.path.split('/').join(' › ')}${f.value ? ' = ' + f.value : ''}`}
            onClick={() => isDir && toggle(key)}
          >
            <span className="tree-icon">{isDir ? (open ? '▾' : '▸') : ''}</span>
            <span className="tree-name">{f.name}</span>
            {isDir ? <span className="topic-count">{isArray ? `[${f.children.size}]` : ''}</span> : <span className="topic-value">{f.value}</span>}
          </div>
          {open && renderFields(owner, leaf, f, depth + 1)}
        </div>
      );
    });

  const render = (node: TopicNode, depth: number): ReactNode =>
    sorted(node).map((n) => {
      const leaf = n.leaf;
      // A struct or array opens to show its fields.
      const fields = leaf?.fields;
      const isDir = n.children.size > 0 || !!fields;
      // While filtering, every folder with a match is open, and so is a leaf whose fields matched the value filter.
      const fieldMatched = !!valueQuery && !!fields && !leaf!.value.toLowerCase().includes(valueQuery);
      const open = isDir && ((filtering && n.children.size > 0) || fieldMatched || expanded.has(n.key));
      return (
        <div key={n.key}>
          <div
            className={'tree-row topic-row' + (leaf ? ' is-topic' : '')}
            style={{ paddingLeft: 8 + depth * 12 }}
            title={leaf ? leaf.title : n.name}
            draggable={!!leaf}
            onDragStart={leaf && ((e) => onDragStart(e, leaf))}
            onDragEnd={() => workspace.setDragTopic(undefined)}
            onClick={() => isDir && toggle(n.key)}
          >
            <span className="tree-icon">{isDir ? (open ? '▾' : '▸') : ''}</span>
            <span className="tree-name">{n.name}</span>
            {leaf ? (
              <span className={'topic-value' + (leaf.value ? '' : ' type')}>{leaf.value || leaf.type}</span>
            ) : (
              <span className="topic-count">{n.count}</span>
            )}
          </div>
          {open && fields && renderFields(n, leaf!, buildFieldTree(fields), depth + 1)}
          {open && render(n, depth + 1)}
        </div>
      );
    });

  const section = (source: string, title: string, status: ReactNode, tree: TopicNode, message: string | undefined) => {
    const open = !collapsed.has(source);
    return (
      <div className="topics-section">
        <div className="tree-row topic-section" onClick={() => toggleSource(source)} aria-expanded={open}>
          <span className="tree-icon">{open ? '▾' : '▸'}</span>
          <span className="tree-name">{title}</span>
          {status}
        </div>
        {open && message && <p className="props-message muted topics-section-message">{message}</p>}
        {open && render(tree, 1)}
      </div>
    );
  };

  const any = allNt.length > 0 || allSim.length > 0;
  return (
    <div className="topics-panel">
      <div className="panel-toolbar">
        <span className="panel-title">Sources</span>
      </div>
      {(ntAvailable || simAvailable) && <RobotPicker />}
      <div className="topics-filter">
        <input
          type="search"
          value={nameFilter}
          onChange={(e) => setNameFilter(e.target.value)}
          placeholder="Filter by name"
          aria-label="Filter topics and devices by name"
        />
        <div className="topics-filter-row">
          <input
            type="search"
            value={valueFilter}
            onChange={(e) => setValueFilter(e.target.value)}
            placeholder="Filter by value"
            aria-label="Filter topics and devices by value"
            title="Matches a value, or the value of one of its fields"
          />
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter topics and devices by type">
            <option value="">Any type</option>
            {types.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="tree-scroll">
        {!ntAvailable && !simAvailable && (
          <p className="props-message muted">
            This project has no NetworkTables store. Install {NT_PACKAGE}, as in the FRC dashboard template: topics are read with its useNt4Store, and
            the simulator's devices with its useWpilibWsStore.
          </p>
        )}
        {ntAvailable &&
          section('nt', 'NetworkTables', <NtStatus available nt={nt} />, ntTree, ntMessage(nt, shownNt.length, filtering))}
        {simAvailable &&
          section('sim', 'Simulation', <SimStatus sim={sim} />, simTree, simMessage(sim, shownSim.length, filtering, !!component, robot))}
      </div>
      {any && (
        <p className="topics-hint muted small">
          {component
            ? `Drag a topic or device field onto a prop of ${componentLabel(component.path, component.name)}, or into code.`
            : 'Drag a topic or device field into code. To drag onto props, preview a component: press ▶ in the file tree or above a component.'}
        </p>
      )}
    </div>
  );
}

function ntMessage(nt: WorkspaceState['nt'], shown: number, filtered: boolean): string | undefined {
  if (!nt) return 'Waiting for the preview…';
  if (nt.mock && !nt.topics.length) return 'The mock data is empty.';
  if (!nt.connected && !nt.topics.length) return 'Start the robot simulator, or connect to a robot.';
  if (!nt.topics.length) return 'Nothing is published yet.';
  if (!shown && filtered) return 'No topic matches the filter.';
  return undefined;
}

function simMessage(sim: SimState | undefined, shown: number, filtered: boolean, component: boolean, robot: RobotTarget): string | undefined {
  if (!sim) return 'Waiting for the preview…';
  if (!sim.started && !sim.signals.length) {
    if (!component) {
      return "The app doesn't connect to the simulator's WebSocket. Apps connect with useWpilibWsStore's connect, as in the Simulator Dashboard template. A previewed component connects from here.";
    }
    return robot.mode === 'robot' ? "Only the simulator has these devices: pick Simulation to see them." : 'Connecting…';
  }
  if (!sim.connected && !sim.signals.length) return "Start the robot simulator with WPILib's WebSocket server (halsim_ws_server).";
  if (!sim.signals.length) return 'No devices yet.';
  if (!shown && filtered) return 'No device field matches the filter.';
  return undefined;
}

export function NtStatus({ available, nt }: { available: boolean; nt: WorkspaceState['nt'] }) {
  if (!available) {
    return (
      <span className="nt-status" title={`Topics are read with useNt4Store and useNTValue from ${NT_PACKAGE}, as in the FRC dashboard template.`}>
        No NetworkTables store
      </span>
    );
  }
  if (!nt) return <span className="nt-status">Connecting…</span>;
  if (nt.mock) {
    return (
      <span className="nt-status mock" title={`The project made this data with useNt4Store.mock(), ${nt.topics.length} topics. It isn't connected to a robot.`}>
        ◆ Mock data · {nt.topics.length} topics
      </span>
    );
  }
  return nt.connected ? (
    <span className="nt-status ok" title={`Connected to ${showAddress(nt.address)}, ${nt.topics.length} topics`}>
      ● {showAddress(nt.address)} · {nt.topics.length} topics
    </span>
  ) : (
    <span className="nt-status warn" title="Start the robot simulator, or pick a robot in the Sources tab">
      ○ Not connected to {nt.address ? showAddress(nt.address) : 'a robot'}
    </span>
  );
}

/** The simulator's WebSocket: connected, trying to, or not asked to. */
function SimStatus({ sim }: { sim: SimState | undefined }) {
  if (!sim) return <span className="nt-status">Connecting…</span>;
  if (sim.connected) {
    const devices = new Set(sim.signals.map(([type, device]) => `${type}\u0000${device}`)).size;
    return (
      <span className="nt-status ok" title={`Connected to the simulator at ${sim.address}, ${devices} devices`}>
        ● {sim.address} · {devices} devices
      </span>
    );
  }
  if (!sim.started) return <span className="nt-status">Not connected</span>;
  return (
    <span className="nt-status warn" title="Start the robot simulator with its WebSocket server">
      ○ Not connected to {sim.address || 'the simulator'}
    </span>
  );
}

/** The NT4 client takes a team number for the team's robot. */
const showAddress = (address: string) => (/^\d+$/.test(address) ? `team ${address}` : address);

/** FRC team numbers are positive and (so far) at most five digits. */
function parseTeam(text: string): number | null {
  if (!/^\d{1,5}$/.test(text.trim())) return null;
  const n = Number(text);
  return n > 0 ? n : null;
}

/** Picks the robot the preview connects to: the simulator, or a team's robot. The app's own title bar follows it. */
function RobotPicker() {
  const robot = useStore(workspace.store, (s) => s.robot);
  // The team number is applied on Enter or blur, so the client doesn't connect to each partial number.
  const [draft, setDraft] = useState(robot.team?.toString() ?? '');
  useEffect(() => setDraft(robot.team?.toString() ?? ''), [robot.team]);
  const draftTeam = parseTeam(draft);
  const invalid = draft.trim() !== '' && draftTeam === null;
  const set = (r: RobotTarget) => workspace.setRobot(r);
  // Entering a team number switches to that team's robot.
  const applyTeam = () => {
    if (draftTeam !== null && draftTeam !== robot.team) set({ mode: 'robot', team: draftTeam });
  };

  return (
    <div className="robot-picker">
      <div className="segmented" role="group" aria-label="Robot to connect to">
        <button
          className={robot.mode === 'simulation' ? 'active' : ''}
          aria-pressed={robot.mode === 'simulation'}
          onClick={() => set({ ...robot, mode: 'simulation' })}
          title="The robot simulator on this computer (localhost)"
        >
          Simulation
        </button>
        <button
          className={robot.mode === 'robot' ? 'active' : ''}
          aria-pressed={robot.mode === 'robot'}
          disabled={robot.team === null}
          onClick={() => set({ ...robot, mode: 'robot' })}
          title={robot.team === null ? 'Enter a team number first' : `Team ${robot.team}'s robot`}
        >
          Robot
        </button>
      </div>
      <input
        className={'team-input' + (invalid ? ' invalid' : '')}
        value={draft}
        placeholder="Team"
        inputMode="numeric"
        maxLength={5}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={applyTeam}
        onKeyDown={(e) => e.key === 'Enter' && applyTeam()}
        aria-label="Team number"
        title="Your team number, to connect to your robot: 10.TE.AM.2, USB or roboRIO-TEAM-FRC.local"
      />
    </div>
  );
}
