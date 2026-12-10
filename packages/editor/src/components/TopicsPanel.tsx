import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { useStore } from '../lib/store';
import { prefs } from '../lib/storage';
import { TOPIC_MIME } from '../lib/drag';
import { NT_PACKAGE, workspace, type NtTopic, type RobotTarget, type WorkspaceState } from '../workspace';
import { componentLabel } from '../preview/components';

interface TopicNode {
  name: string;
  /** The topic name up to and including this node, which is also the topic's name when it is one. */
  path: string;
  topic?: NtTopic;
  children: Map<string, TopicNode>;
  /** How many topics are at or below this node. */
  count: number;
}

/** Groups topics by the parts of their names between slashes, like folders. */
function buildTree(topics: NtTopic[]): TopicNode {
  const root: TopicNode = { name: '', path: '', children: new Map(), count: 0 };
  for (const t of topics) {
    const lead = t[0].startsWith('/') ? '/' : '';
    const parts = t[0].split('/').filter(Boolean);
    let node = root;
    node.count++;
    parts.forEach((part, i) => {
      let child = node.children.get(part);
      if (!child) {
        child = { name: part, path: lead + parts.slice(0, i + 1).join('/'), children: new Map(), count: 0 };
        node.children.set(part, child);
      }
      child.count++;
      node = child;
    });
    if (node !== root) node.topic = t;
  }
  return root;
}

/** A field of a struct or array topic's value, with the fields below it. */
interface FieldNode {
  name: string;
  /** The path below the topic, such as "0/angle". */
  path: string;
  /** A short text of its value, for a field that isn't a struct or array. */
  value?: string;
  children: Map<string, FieldNode>;
}

/** The fields of a topic's value as a tree, in the order of the struct's fields. */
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

/** Whether a topic's value, or the value of one of its fields, contains `query`. */
const valueMatches = (t: NtTopic, query: string) =>
  t[2].toLowerCase().includes(query) || !!t[3]?.some(([, v]) => v.toLowerCase().includes(query));

const EXPANDED_KEY = 'topicsExpanded';

/** NetworkTables topics as a tree. Topics can be dragged onto the previewed component's props, or into code. */
export function TopicsPanel() {
  const nt = useStore(workspace.store, (s) => s.nt);
  const ntAvailable = useStore(workspace.store, (s) => s.ntAvailable);
  const component = useStore(workspace.store, (s) => s.componentPreview);
  const [nameFilter, setNameFilter] = useState('');
  const [valueFilter, setValueFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [expanded, setExpanded] = useState(() => new Set(prefs.get<string[]>(EXPANDED_KEY, [])));

  const nameQuery = nameFilter.trim().toLowerCase();
  const valueQuery = valueFilter.trim().toLowerCase();
  const filtering = !!(nameQuery || valueQuery || typeFilter);
  // The types published now, for the type filter. A chosen type stays listed after its topics are gone.
  const types = useMemo(() => {
    const set = new Set((nt?.topics ?? []).map((t) => t[1]));
    if (typeFilter) set.add(typeFilter);
    return [...set].sort(collator.compare);
  }, [nt, typeFilter]);
  const topics = useMemo(() => {
    const all = nt?.topics ?? [];
    if (!filtering) return all;
    return all.filter(
      (t) =>
        (!nameQuery || t[0].toLowerCase().includes(nameQuery)) &&
        (!typeFilter || t[1] === typeFilter) &&
        (!valueQuery || valueMatches(t, valueQuery)),
    );
  }, [nt, filtering, nameQuery, valueQuery, typeFilter]);
  const tree = useMemo(() => buildTree(topics), [topics]);

  const toggle = (path: string) => {
    const next = new Set(expanded);
    if (!next.delete(path)) next.add(path);
    setExpanded(next);
    prefs.set(EXPANDED_KEY, [...next]);
  };

  const onDragStart = (e: DragEvent, topic: NtTopic) => {
    e.dataTransfer.setData(TOPIC_MIME, topic[0]);
    e.dataTransfer.setData('text/plain', topic[0]);
    e.dataTransfer.effectAllowed = 'copy';
    workspace.setDragTopic(topic);
  };

  // The fields of a struct or array topic, below it. While filtering by value, only the
  // fields with a matching value show, with the fields that hold them open.
  const renderFields = (topic: NtTopic, node: FieldNode, depth: number): React.ReactNode =>
    [...node.children.values()].map((f) => {
      const key = `${topic[0]}#${f.path}`;
      const isDir = f.children.size > 0;
      const matched = !!valueQuery && fieldMatches(f, valueQuery);
      if (valueQuery && !matched && !topic[2].toLowerCase().includes(valueQuery)) return null;
      const open = isDir && (matched || expanded.has(key));
      const isArray = isDir && [...f.children.keys()].every((k) => /^\d+$/.test(k));
      return (
        <div key={key}>
          <div
            className="tree-row topic-row topic-field"
            style={{ paddingLeft: 8 + depth * 12 }}
            title={`${topic[0]} › ${f.path.split('/').join(' › ')}${f.value ? ' = ' + f.value : ''}`}
            onClick={() => isDir && toggle(key)}
          >
            <span className="tree-icon">{isDir ? (open ? '▾' : '▸') : ''}</span>
            <span className="tree-name">{f.name}</span>
            {isDir ? <span className="topic-count">{isArray ? `[${f.children.size}]` : ''}</span> : <span className="topic-value">{f.value}</span>}
          </div>
          {open && renderFields(topic, f, depth + 1)}
        </div>
      );
    });

  const render = (node: TopicNode, depth: number): React.ReactNode =>
    sorted(node).map((n) => {
      const t = n.topic;
      // A struct or array topic opens to show its fields.
      const fields = t?.[3]?.length ? t[3] : undefined;
      const isDir = n.children.size > 0 || !!fields;
      // While filtering, every folder with a match is open, and so is a topic whose fields matched the value filter.
      const fieldMatched = !!valueQuery && !!fields && !t![2].toLowerCase().includes(valueQuery);
      const open = isDir && ((filtering && n.children.size > 0) || fieldMatched || expanded.has(n.path));
      return (
        <div key={n.path}>
          <div
            className={'tree-row topic-row' + (t ? ' is-topic' : '')}
            style={{ paddingLeft: 8 + depth * 12 }}
            title={t ? `${t[0]}\n${t[1]}${t[2] ? ' = ' + t[2] : ''}${component ? '\nDrag onto a prop, or into code' : '\nDrag into code'}` : n.path}
            draggable={!!t}
            onDragStart={t && ((e) => onDragStart(e, t))}
            onDragEnd={() => workspace.setDragTopic(undefined)}
            onClick={() => isDir && toggle(n.path)}
          >
            <span className="tree-icon">{isDir ? (open ? '▾' : '▸') : ''}</span>
            <span className="tree-name">{n.name}</span>
            {t ? (
              <span className={'topic-value' + (t[2] ? '' : ' type')}>{t[2] || t[1]}</span>
            ) : (
              <span className="topic-count">{n.count}</span>
            )}
          </div>
          {open && fields && renderFields(t!, buildFieldTree(fields), depth + 1)}
          {open && render(n, depth + 1)}
        </div>
      );
    });

  return (
    <div className="topics-panel">
      <div className="panel-toolbar">
        <span className="panel-title">Topics</span>
        <NtStatus available={ntAvailable} nt={nt} />
      </div>
      {ntAvailable &&
        (component ? <RobotPicker /> : <p className="muted small robot-note">The app picks its robot in its own title bar.</p>)}
      <div className="topics-filter">
        <input
          type="search"
          value={nameFilter}
          onChange={(e) => setNameFilter(e.target.value)}
          placeholder="Filter by name"
          aria-label="Filter topics by name"
        />
        <div className="topics-filter-row">
          <input
            type="search"
            value={valueFilter}
            onChange={(e) => setValueFilter(e.target.value)}
            placeholder="Filter by value"
            aria-label="Filter topics by value"
            title="Matches a topic's value, or the value of one of its fields"
          />
          <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} aria-label="Filter topics by type">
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
        <TopicsMessage ntAvailable={ntAvailable} nt={nt} shown={topics.length} filtered={filtering} />
        {render(tree, 0)}
      </div>
      {ntAvailable && !!nt?.topics.length && (
        <p className="topics-hint muted small">
          {component
            ? `Drag a topic onto a prop of ${componentLabel(component.path, component.name)}, or into code.`
            : 'Drag a topic into code. To drag topics onto props, preview a component: press ▶ in the file tree or above a component.'}
        </p>
      )}
    </div>
  );
}

function TopicsMessage({ ntAvailable, nt, shown, filtered }: { ntAvailable: boolean; nt: WorkspaceState['nt']; shown: number; filtered: boolean }) {
  let text: string | undefined;
  if (!ntAvailable) text = `This project has no NetworkTables store. Install ${NT_PACKAGE}, as in the FRC dashboard template: topics are read with its useNt4Store.`;
  else if (!nt) text = 'Waiting for the preview…';
  else if (!nt.connected && !nt.topics.length) text = 'Start the robot simulator, or connect to a robot.';
  else if (!nt.topics.length) text = 'Nothing is published yet.';
  else if (!shown && filtered) text = 'No topic matches the filter.';
  return text ? <p className="props-message muted">{text}</p> : null;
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
  return nt.connected ? (
    <span className="nt-status ok" title={`Connected to ${showAddress(nt.address)}, ${nt.topics.length} topics`}>
      ● {showAddress(nt.address)} · {nt.topics.length} topics
    </span>
  ) : (
    <span className="nt-status warn" title="Start the robot simulator, or pick a robot in the Topics tab">
      ○ Not connected to {nt.address ? showAddress(nt.address) : 'a robot'}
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

/** Picks the robot a previewed component connects to: the simulator, or a team's robot. */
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
