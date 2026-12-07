import { useMemo, useState, type DragEvent } from 'react';
import { useStore } from '../lib/store';
import { prefs } from '../lib/storage';
import { TOPIC_MIME } from '../lib/drag';
import { workspace, type NtTopic, type WorkspaceState } from '../workspace';
import { componentNameFor } from '../preview/codegen';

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

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
/** Folders first, then topics, each by name. */
const sorted = (n: TopicNode) =>
  [...n.children.values()].sort((a, b) => Number(b.children.size > 0) - Number(a.children.size > 0) || collator.compare(a.name, b.name));

const EXPANDED_KEY = 'topicsExpanded';

/** NetworkTables topics as a tree. Topics can be dragged onto the previewed component's props, or into code. */
export function TopicsPanel() {
  const nt = useStore(workspace.store, (s) => s.nt);
  const ntAvailable = useStore(workspace.store, (s) => s.ntAvailable);
  const component = useStore(workspace.store, (s) => s.componentPreview);
  const [filter, setFilter] = useState('');
  const [expanded, setExpanded] = useState(() => new Set(prefs.get<string[]>(EXPANDED_KEY, [])));

  const query = filter.trim().toLowerCase();
  const topics = useMemo(() => {
    const all = nt?.topics ?? [];
    return query ? all.filter(([key]) => key.toLowerCase().includes(query)) : all;
  }, [nt, query]);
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

  const render = (node: TopicNode, depth: number): React.ReactNode =>
    sorted(node).map((n) => {
      const isDir = n.children.size > 0;
      // While filtering, every folder with a match is open.
      const open = isDir && (!!query || expanded.has(n.path));
      const t = n.topic;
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
      <div className="topics-filter">
        <input type="search" value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filter topics" aria-label="Filter topics" />
      </div>
      <div className="tree-scroll">
        <TopicsMessage ntAvailable={ntAvailable} nt={nt} shown={topics.length} filtered={!!query} />
        {render(tree, 0)}
      </div>
      {ntAvailable && !!nt?.topics.length && (
        <p className="topics-hint muted small">
          {component
            ? `Drag a topic onto a prop of ${componentNameFor(component)}, or into code.`
            : 'Drag a topic into code. To drag topics onto props, open a component and press "▶ Preview" above the preview.'}
        </p>
      )}
    </div>
  );
}

function TopicsMessage({ ntAvailable, nt, shown, filtered }: { ntAvailable: boolean; nt: WorkspaceState['nt']; shown: number; filtered: boolean }) {
  let text: string | undefined;
  if (!ntAvailable) text = 'This project has no NetworkTables store. Topics are read with src/store/useNt4Store.ts, as in the FRC dashboard template.';
  else if (!nt) text = 'Waiting for the preview…';
  else if (!nt.connected && !nt.topics.length) text = 'Start the robot simulator, or pick a robot in the title bar of the app.';
  else if (!nt.topics.length) text = 'Nothing is published yet.';
  else if (!shown && filtered) text = 'No topic matches the filter.';
  return text ? <p className="props-message muted">{text}</p> : null;
}

export function NtStatus({ available, nt }: { available: boolean; nt: WorkspaceState['nt'] }) {
  if (!available) {
    return (
      <span className="nt-status" title="Topics are read with src/store/useNt4Store.ts and src/store/useNetworktables.tsx, as in the FRC dashboard template.">
        No NetworkTables store
      </span>
    );
  }
  if (!nt) return <span className="nt-status">Connecting…</span>;
  return nt.connected ? (
    <span className="nt-status ok" title={`Connected to ${nt.address}, ${nt.topics.length} topics`}>
      ● {nt.address} · {nt.topics.length} topics
    </span>
  ) : (
    <span className="nt-status warn" title="Start the robot simulator, or run the app and pick a robot in its title bar">
      ○ Not connected to {nt.address || 'a robot'}
    </span>
  );
}
