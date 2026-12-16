import { useState } from 'react';
import type { Topic } from '../../../live/protocol';
import styles from './Live.module.css';

export type Sliders = Record<string, readonly [min: number, max: number, step?: number]>;

interface TopicsTableProps {
  topics: readonly Topic[];
  sliders?: Sliders;
  onSet: (topic: Topic) => void;
  onRemove: (key: string) => void;
}

/** The types a new topic can have, with the value each starts with. */
const NEW_TOPICS: Record<string, unknown> = {
  double: 0,
  int: 0,
  boolean: false,
  string: '',
  'double[]': [],
  'string[]': [],
};

const isStruct = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
/** Whether a value's boxes need the panel's whole width, below its name. */
const isWide = (value: unknown) => isStruct(value) || (Array.isArray(value) && value.some(isStruct));

/** The topics by the table they're in, such as "/SmartDashboard/Arm/", both in the order they were published. */
function groupByTable(topics: readonly Topic[]): [table: string, topics: Topic[]][] {
  const tables = new Map<string, Topic[]>();
  for (const topic of topics) {
    const table = topic[0].slice(0, topic[0].lastIndexOf('/') + 1);
    tables.set(table, [...(tables.get(table) ?? []), topic]);
  }
  return [...tables];
}

/** The NetworkTables data an example reads and publishes, to look at and change. */
export function TopicsTable({ topics, sliders = {}, onSet, onRemove }: TopicsTableProps) {
  const [adding, setAdding] = useState(false);
  const [newKey, setNewKey] = useState('/SmartDashboard/');
  const [newType, setNewType] = useState('double');
  const exists = topics.some(([key]) => key === newKey);
  const tables = groupByTable(topics);

  const add = () => {
    if (!/[^/]$/.test(newKey) || exists) return;
    onSet([newKey.startsWith('/') ? newKey : `/${newKey}`, newType, NEW_TOPICS[newType]]);
    setAdding(false);
    setNewKey('/SmartDashboard/');
  };

  return (
    <div className={styles.topics}>
      <div className={styles.topicsTitle}>
        NetworkTables <span>mock data</span>
      </div>
      {tables.map(([table, rows]) => (
        <div key={table} className={styles.table}>
          <div className={styles.tableName}>{table}</div>
          {rows.map(([key, type, value]) => (
            <div key={key} className={isWide(value) ? styles.wideRow : styles.row}>
              <span className={styles.name} title={`${key}\n${type}`}>
                {key.slice(table.length)}
              </span>
              <ValueEditor name={key} type={type} value={value} sliders={sliders} onChange={(newValue) => onSet([key, type, newValue])} />
              <button type="button" className={styles.remove} onClick={() => onRemove(key)} aria-label={`Remove ${key}`} title="Remove this topic">
                ×
              </button>
            </div>
          ))}
        </div>
      ))}
      {topics.length === 0 && <p className={styles.empty}>No topics yet.</p>}
      {adding ? (
        <form
          className={styles.add}
          onSubmit={(e) => {
            e.preventDefault();
            add();
          }}
        >
          <input value={newKey} onChange={(e) => setNewKey(e.target.value)} aria-label="The new topic's key" autoFocus spellCheck={false} />
          <select value={newType} onChange={(e) => setNewType(e.target.value)} aria-label="The new topic's type">
            {Object.keys(NEW_TOPICS).map((type) => (
              <option key={type}>{type}</option>
            ))}
          </select>
          <button type="submit" disabled={exists}>
            Add
          </button>
          <button type="button" onClick={() => setAdding(false)}>
            Cancel
          </button>
        </form>
      ) : (
        <button type="button" className={styles.addButton} onClick={() => setAdding(true)}>
          + Add a topic
        </button>
      )}
    </div>
  );
}

interface ValueEditorProps {
  /** The topic's key, with the field's path for a struct's field. */
  name: string;
  /** The topic's type. A struct's fields have none. */
  type?: string;
  value: unknown;
  sliders: Sliders;
  onChange: (value: unknown) => void;
}

function ValueEditor({ name, type, value, sliders, onChange }: ValueEditorProps) {
  if (typeof value === 'boolean') {
    return (
      <label className={styles.value}>
        <input type="checkbox" checked={value} onChange={(e) => onChange(e.target.checked)} aria-label={name} /> {String(value)}
      </label>
    );
  }

  if (typeof value === 'number') {
    const [min, max, step = (max - min) / 100] = sliders[name] ?? [0, 0];
    return (
      <div className={styles.value}>
        {name in sliders && (
          <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(e.target.valueAsNumber)} aria-label={name} />
        )}
        <DraftInput
          label={name}
          numeric
          // Short enough to read. Typing in the box still sets the exact number.
          text={String(Math.round(value * 1000) / 1000)}
          parse={(text) => {
            const number = Number(text);
            if (text.trim() === '' || !Number.isFinite(number) || (type === 'int' && !Number.isInteger(number))) throw new Error();
            return number;
          }}
          onChange={onChange}
        />
      </div>
    );
  }

  if (typeof value === 'string') {
    return (
      <div className={styles.value}>
        <DraftInput label={name} text={value} parse={(text) => text} onChange={onChange} />
      </div>
    );
  }

  // A struct's fields, each with a box of its own.
  if (isStruct(value)) {
    return (
      <div className={styles.fields}>
        {Object.entries(value).map(([field, fieldValue]) => (
          <div key={field} className={isWide(fieldValue) ? undefined : styles.field}>
            <span className={styles.name}>{field}</span>
            <ValueEditor
              name={`${name}/${field}`}
              value={fieldValue}
              sliders={sliders}
              onChange={(newValue) => onChange({ ...value, [field]: newValue })}
            />
          </div>
        ))}
      </div>
    );
  }

  // Arrays as JSON: on one line or, with structs in them, one line for each.
  if (Array.isArray(value)) {
    const text = value.some(isStruct) ? `[\n${value.map((item) => `  ${JSON.stringify(item)}`).join(',\n')}\n]` : JSON.stringify(value);
    return (
      <div className={styles.value}>
        <DraftInput
          label={name}
          text={text}
          parse={(draft) => {
            const array: unknown = JSON.parse(draft);
            const item = type?.startsWith('string') ? 'string' : type?.startsWith('boolean') ? 'boolean' : /^(int|float|double)/.test(type ?? '') ? 'number' : undefined;
            if (!Array.isArray(array) || (item && array.some((x) => typeof x !== item))) throw new Error();
            return array;
          }}
          onChange={onChange}
        />
      </div>
    );
  }

  return <div className={styles.value}>no value</div>;
}

interface DraftInputProps {
  label: string;
  text: string;
  /** Turns the text into a value, or throws while it isn't one. */
  parse: (text: string) => unknown;
  onChange: (value: unknown) => void;
  numeric?: boolean;
}

/** A box that applies what's typed as soon as it makes sense, and keeps what's typed until then. */
function DraftInput({ label, text, parse, onChange, numeric }: DraftInputProps) {
  const [draft, setDraft] = useState<string>();
  const shown = draft ?? text;
  let valid = true;
  if (draft !== undefined) {
    try {
      parse(draft);
    } catch {
      valid = false;
    }
  }

  const props = {
    value: shown,
    'aria-label': label,
    'aria-invalid': !valid,
    spellCheck: false,
    onChange: (e: { target: { value: string } }) => {
      setDraft(e.target.value);
      try {
        onChange(parse(e.target.value));
      } catch {
        // Still typing.
      }
    },
    onBlur: () => setDraft(undefined),
  };
  const lines = shown.split('\n').length;
  return lines > 1 ? (
    <textarea {...props} rows={Math.min(lines, 8)} wrap="off" />
  ) : (
    <input {...props} type="text" inputMode={numeric ? 'decimal' : undefined} className={numeric ? styles.number : undefined} />
  );
}
