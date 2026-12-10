import { useEffect, useId, useState, type DragEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { useStore } from '../lib/store';
import { dirname } from '../lib/path';
import { workspace, type NtTopic, type WorkspaceState } from '../workspace';
import { emptyValue, topicFits, type Binding } from '../preview/codegen';
import { componentLabel } from '../preview/components';
import type { PropInfo, PropKind } from '../preview/props';
import { emptyOf, valueFits } from '../preview/shape';
import { TOPIC_MIME } from '../lib/drag';
import { NtStatus } from './TopicsPanel';

const KIND_LABEL: Record<PropKind, string> = {
  string: 'text',
  number: 'number',
  boolean: 'true / false',
  enum: 'choice',
  'string[]': 'list of text',
  'number[]': 'list of numbers',
  'boolean[]': 'list of true / false',
  object: 'struct',
  'object[]': 'list of structs',
  other: '',
};

/** What a prop takes, in words, or as its TypeScript type for structs, such as `Rotation2d`. */
const kindLabel = (p: PropInfo) => ((p.kind === 'object' || p.kind === 'object[]') && p.typeText) || KIND_LABEL[p.kind];

type Topics = NtTopic[];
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

/** Sets the props of the previewed component and turns them into code. `tabs` switch the panel it shares with the console. */
export function PropsPanel({ tabs }: { tabs: ReactNode }) {
  const target = useStore(workspace.store, (s) => s.componentPreview);
  const info = useStore(workspace.store, (s) => s.componentProps);
  const error = useStore(workspace.store, (s) => s.componentPropsError);
  const bindings = useStore(workspace.store, (s) => s.bindings);
  const ntAvailable = useStore(workspace.store, (s) => s.ntAvailable);
  const nt = useStore(workspace.store, (s) => s.nt);
  const [showCode, setShowCode] = useState(false);
  if (!target) return null;
  const { path } = target;
  const name = componentLabel(path, target.name);
  // Generated code imports the component, so it has to be exported.
  const notExported = !!info && !workspace.found(target)?.exportName;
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
        {tabs}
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
        {notExported && (
          <p className="props-message warn-text">
            {name} isn't exported, so the generated code can't import it. Write <code>export</code> before <code>{name}</code> in {path}.
          </p>
        )}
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
  const type = prop.kind === 'enum' ? prop.options!.map((o) => JSON.stringify(o)).join(' | ') : kindLabel(prop);

  // A topic dragged from the topics tree can be dropped on the props it fits.
  const drag = useStore(workspace.store, (s) => s.dragTopic);
  const [over, setOver] = useState(false);
  useEffect(() => {
    if (!drag) setOver(false);
  }, [drag]);
  const fits = !!drag && ntAvailable && topicFits(prop, drag);
  const onDragOver = (e: DragEvent) => {
    if (!drag) return;
    // Also for props it doesn't fit, so their text inputs don't take the topic's name.
    e.preventDefault();
    e.dataTransfer.dropEffect = fits ? 'copy' : 'none';
    if (fits) setOver(true);
  };
  const onDragLeave = (e: DragEvent) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
  };
  const onDrop = (e: DragEvent) => {
    const topic = e.dataTransfer.getData(TOPIC_MIME) || drag?.[0];
    e.preventDefault();
    setOver(false);
    workspace.setDragTopic(undefined);
    if (fits && topic) workspace.setBinding(prop.name, { mode: 'topic', topic });
  };
  const dropClass = !drag ? '' : !fits ? 'drop-no' : over ? 'drop-ok drop-over' : 'drop-ok';
  const dropTitle = drag && !fits ? `${drag[0]} is a ${drag[1]}, which ${prop.name} can't show` : undefined;

  return (
    <tr className={dropClass} title={dropTitle} onDragOver={onDragOver} onDragEnter={onDragOver} onDragLeave={onDragLeave} onDrop={onDrop}>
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
    case 'object':
    case 'object[]': {
      // Structs are typed as JSON, such as {"value": 1.57} for a Rotation2d.
      const shape = prop.shape!;
      return (
        <DraftInput
          value={value}
          format={(v) => JSON.stringify(v)}
          parse={(text) => parseJson(text, (v) => valueFits(shape, v))}
          onChange={onChange}
          placeholder={JSON.stringify(shape.t === 'array' ? [emptyOf(shape.of)] : emptyOf(shape))}
          title={`JSON with the fields of ${kindLabel(prop)}`}
          aria-label={label}
        />
      );
    }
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

/** The JSON in `text`, if it parses and passes `check`. */
function parseJson(text: string, check: (v: unknown) => boolean): unknown {
  try {
    const v: unknown = JSON.parse(text);
    return check(v) ? v : undefined;
  } catch {
    return undefined;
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
  const fitting = topics.filter((t) => topicFits(prop, t));
  const key = topic.trim();
  const known = key ? topics.find(([k]) => k === key) : undefined;
  let hint: string | undefined;
  if (known && !topicFits(prop, known)) hint = `That topic is a ${known[1]}, which doesn't fit ${kindLabel(prop)}`;
  else if (key && !known && connected) hint = 'Nothing is published there yet';
  else if (!key && connected && !fitting.length) hint = `No ${kindLabel(prop)} topics yet. Type the topic's name.`;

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
