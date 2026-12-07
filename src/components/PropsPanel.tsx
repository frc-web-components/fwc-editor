import { useEffect, useId, useState, type InputHTMLAttributes } from 'react';
import { useStore } from '../lib/store';
import { dirname } from '../lib/path';
import { workspace, type WorkspaceState } from '../workspace';
import { componentNameFor, emptyValue, topicFits, type Binding } from '../preview/codegen';
import type { PropInfo, PropKind } from '../preview/props';

const KIND_LABEL: Record<PropKind, string> = {
  string: 'text',
  number: 'number',
  boolean: 'true / false',
  enum: 'choice',
  'string[]': 'list of text',
  'number[]': 'list of numbers',
  'boolean[]': 'list of true / false',
  other: '',
};

type Topics = [string, string][];
const NO_TOPICS: Topics = [];

/** Copies text. navigator.clipboard needs a secure context, which plain HTTP is not. */
async function copyText(text: string): Promise<boolean> {
  if (window.isSecureContext && navigator.clipboard) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
  }
  const area = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
  area.style.cssText = 'position:fixed;opacity:0';
  document.body.append(area);
  area.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {}
  area.remove();
  return ok;
}

/** Sets the props of the previewed component and turns them into code. */
export function PropsPanel() {
  const path = useStore(workspace.store, (s) => s.componentPreview);
  const info = useStore(workspace.store, (s) => s.componentProps);
  const error = useStore(workspace.store, (s) => s.componentPropsError);
  const bindings = useStore(workspace.store, (s) => s.bindings);
  const ntAvailable = useStore(workspace.store, (s) => s.ntAvailable);
  const nt = useStore(workspace.store, (s) => s.nt);
  const [showCode, setShowCode] = useState(false);
  if (!path) return null;
  const name = componentNameFor(path);
  const topics = nt?.topics ?? NO_TOPICS;

  const copy = async () => {
    if (await copyText(workspace.componentCode())) workspace.notify('info', `Copied. The imports are written for a file in ${dirname(path)}/`);
    else workspace.notify('error', 'Could not copy. Open "Generated code" and copy it from there.');
  };
  const save = () => {
    const target = prompt('Save the generated component as:', workspace.suggestedComponentPath());
    if (target) void workspace.saveComponentCode(target);
  };

  return (
    <div className="props-panel">
      <div className="panel-toolbar">
        <span className="panel-title">Props</span>
        <NtStatus available={ntAvailable} nt={nt} />
        <span className="spacer" />
        <button onClick={() => void copy()} disabled={!info} title="Copy a component that renders this one with these props">
          Copy code
        </button>
        <button className="primary" onClick={save} disabled={!info} title="Save a component that renders this one with these props">
          Save as file…
        </button>
      </div>
      <div className="props-scroll">
        {error && <p className="props-message error-text">{error}</p>}
        {!info && !error && <p className="props-message muted">Reading the props of {name}…</p>}
        {info && info.props.length === 0 && (
          <p className="props-message muted">
            {info.other.length ? `${name}'s props can only be set in code.` : `${name} has no props.`} Give it props to set them here, for
            example <code>{`function ${name}({ value }: { value: number })`}</code>.
          </p>
        )}
        {info && info.props.length > 0 && (
          <table className="props-table">
            <tbody>
              {info.props.map((p) => (
                <PropRow key={p.name} prop={p} binding={bindings[p.name]} topics={topics} nt={nt} ntAvailable={ntAvailable} />
              ))}
            </tbody>
          </table>
        )}
        {info && info.other.length > 0 && <p className="props-message muted small">Only in code: {info.other.join(', ')}</p>}
        {info && (
          <details className="props-code" open={showCode} onToggle={(e) => setShowCode(e.currentTarget.open)}>
            <summary>Generated code</summary>
            {showCode && <pre>{workspace.componentCode()}</pre>}
          </details>
        )}
      </div>
    </div>
  );
}

function NtStatus({ available, nt }: { available: boolean; nt: WorkspaceState['nt'] }) {
  if (!available) {
    return (
      <span className="nt-status" title="Topics are read with src/store/useNt4Store.ts and src/store/useNetworktables.tsx, as in the FRC dashboard template.">
        No NetworkTables store
      </span>
    );
  }
  if (!nt) return <span className="nt-status">Connecting…</span>;
  return nt.connected ? (
    <span className="nt-status ok" title={`${nt.topics.length} topics`}>
      ● {nt.address} · {nt.topics.length} topics
    </span>
  ) : (
    <span className="nt-status warn" title="Start the robot simulator, or run the app and pick a robot in its title bar">
      ○ Not connected to {nt.address || 'a robot'}
    </span>
  );
}

interface RowProps {
  prop: PropInfo;
  binding?: Binding;
  topics: Topics;
  nt: WorkspaceState['nt'];
  ntAvailable: boolean;
}

function PropRow({ prop, binding, topics, nt, ntAvailable }: RowProps) {
  const mode = binding?.mode ?? 'none';
  const setMode = (m: string) => {
    if (m === 'value') workspace.setBinding(prop.name, { mode: 'value', value: emptyValue(prop) });
    else if (m === 'topic') workspace.setBinding(prop.name, { mode: 'topic', topic: '' });
    else workspace.setBinding(prop.name, undefined);
  };
  const type = prop.kind === 'enum' ? prop.options!.map((o) => JSON.stringify(o)).join(' | ') : KIND_LABEL[prop.kind];

  return (
    <tr>
      <th title={prop.doc}>
        <span className="prop-name">{prop.name}</span>
        {!prop.optional && (
          <span className="prop-required" title="Required">
            *
          </span>
        )}
        <div className="prop-type">{type}</div>
      </th>
      <td>
        <select value={mode} onChange={(e) => setMode(e.target.value)} aria-label={`How ${prop.name} is set`}>
          <option value="none">Not set</option>
          <option value="value">Value</option>
          <option value="topic" disabled={!ntAvailable}>
            Topic
          </option>
        </select>
      </td>
      <td className="prop-input">
        {binding?.mode === 'value' && (
          <ValueInput prop={prop} value={binding.value} onChange={(value) => workspace.setBinding(prop.name, { mode: 'value', value })} />
        )}
        {binding?.mode === 'topic' && <TopicInput prop={prop} topic={binding.topic} topics={topics} connected={!!nt?.connected} />}
      </td>
    </tr>
  );
}

function ValueInput({ prop, value, onChange }: { prop: PropInfo; value: unknown; onChange: (v: unknown) => void }) {
  const label = `Value of ${prop.name}`;
  switch (prop.kind) {
    case 'boolean':
      return <input type="checkbox" checked={value === true} onChange={(e) => onChange(e.target.checked)} aria-label={label} />;
    case 'enum':
      return (
        <select value={String(value)} onChange={(e) => onChange(e.target.value)} aria-label={label}>
          {prop.options!.map((o) => (
            <option key={o} value={o}>
              {o}
            </option>
          ))}
        </select>
      );
    case 'string':
      return <input value={String(value ?? '')} onChange={(e) => onChange(e.target.value)} aria-label={label} />;
    case 'number':
      return <DraftInput type="number" value={value} format={(v) => String(v ?? '')} parse={parseNumber} onChange={onChange} aria-label={label} />;
    default:
      return (
        <DraftInput
          value={value}
          format={(v) => (Array.isArray(v) ? v.join(', ') : '')}
          parse={(text) => parseList(prop.kind, text)}
          onChange={onChange}
          placeholder="a, b, c"
          aria-label={label}
        />
      );
  }
}

const parseNumber = (text: string) => (text.trim() !== '' && Number.isFinite(Number(text)) ? Number(text) : undefined);

function parseList(kind: PropKind, text: string): unknown[] | undefined {
  const items = text.split(',').map((s) => s.trim()).filter(Boolean);
  if (kind === 'string[]') return items;
  if (kind === 'number[]') {
    const numbers = items.map(parseNumber);
    return numbers.every((n) => n !== undefined) ? numbers : undefined;
  }
  return items.every((s) => s === 'true' || s === 'false') ? items.map((s) => s === 'true') : undefined;
}

type DraftInputProps<T> = Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange'> & {
  value: unknown;
  format: (v: unknown) => string;
  parse: (text: string) => T | undefined;
  onChange: (v: T) => void;
};

/** A text input whose value only changes when what's typed parses, so "1." or "a," can be typed. */
function DraftInput<T>({ value, format, parse, onChange, ...rest }: DraftInputProps<T>) {
  const [draft, setDraft] = useState(() => format(value));
  useEffect(() => {
    if (JSON.stringify(parse(draft)) !== JSON.stringify(value)) setDraft(format(value));
    // Only when the value changes from outside, so not on `draft`.
  }, [value]);
  return (
    <input
      {...rest}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        const v = parse(e.target.value);
        if (v !== undefined) onChange(v);
      }}
    />
  );
}

function TopicInput({ prop, topic, topics, connected }: { prop: PropInfo; topic: string; topics: Topics; connected: boolean }) {
  const listId = useId();
  const fitting = topics.filter(([, type]) => topicFits(prop.kind, type));
  const key = topic.trim();
  const known = key ? topics.find(([k]) => k === key) : undefined;
  let hint: string | undefined;
  if (known && !topicFits(prop.kind, known[1])) hint = `That topic is a ${known[1]}, not ${KIND_LABEL[prop.kind]}`;
  else if (key && !known && connected) hint = 'Nothing is published there yet';
  else if (!key && connected && !fitting.length) hint = `No ${KIND_LABEL[prop.kind]} topics yet. Type the topic's name.`;

  return (
    <>
      <input
        list={listId}
        value={topic}
        placeholder="/SmartDashboard/…"
        onChange={(e) => workspace.setBinding(prop.name, { mode: 'topic', topic: e.target.value })}
        aria-label={`Topic for ${prop.name}`}
      />
      <datalist id={listId}>
        {fitting.map(([k, type]) => (
          <option key={k} value={k}>
            {type}
          </option>
        ))}
      </datalist>
      {hint && <div className="prop-hint">{hint}</div>}
    </>
  );
}
