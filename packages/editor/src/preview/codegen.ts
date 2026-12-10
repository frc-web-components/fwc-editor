// Bindings from a previewed component's props to fixed values, NetworkTables topics or
// fields of simulated devices, and the React code they turn into. The generated component takes no props, so it
// can itself be previewed and used in other components.
import { basename, dirname } from '../lib/path';
import type { PropInfo, PropKind } from './props';
import { emptyOf, shapeFits, shapeType, type Shape } from './shape';
import type { DataRef } from '../workspace';
import { simHookArgs } from '../lib/drag';

export type Binding =
  | { mode: 'value'; value: unknown }
  | { mode: 'topic'; topic: string }
  /** A field of a device the robot simulator reports over its WebSocket. */
  | { mode: 'sim'; type: string; device: string; field: string };
export type Bindings = Record<string, Binding>;

/** What the preview harness receives for one prop. */
export type HarnessBinding =
  | { value: unknown }
  | { topic: string; fallback: unknown }
  | { sim: [type: string, device: string, field: string]; fallback: unknown };

/** The binding to a topic or a device field. */
export const bindingTo = (ref: DataRef): Binding =>
  ref.source === 'nt' ? { mode: 'topic', topic: ref.topic } : { mode: 'sim', type: ref.type, device: ref.device, field: ref.field };

// NetworkTables (NT4) topic types, and the prop kinds that can show them.
const NT_KINDS: Record<string, PropKind[]> = {
  boolean: ['boolean'],
  double: ['number'],
  float: ['number'],
  int: ['number'],
  string: ['string', 'enum'],
  'boolean[]': ['boolean[]'],
  'double[]': ['number[]'],
  'float[]': ['number[]'],
  'int[]': ['number[]'],
  'string[]': ['string[]'],
};

/**
 * Whether a topic or device field can be bound to a prop: a value of a basic NT4 type to a
 * prop of a kind that shows it, and a struct to an object prop it has the fields of.
 */
export function topicFits(prop: PropInfo, data: { type: string; shape?: Shape }): boolean {
  if (prop.kind === 'object' || prop.kind === 'object[]') return !!prop.shape && !!data.shape && shapeFits(prop.shape, data.shape);
  return NT_KINDS[data.type]?.includes(prop.kind) ?? false;
}

/** The value shown until a topic has one, also the default in generated code. */
export function emptyValue(p: PropInfo): unknown {
  switch (p.kind) {
    case 'number':
      return 0;
    case 'boolean':
      return false;
    case 'string':
      return '';
    case 'enum':
      return p.options?.[0] ?? '';
    case 'object':
      return p.shape ? emptyOf(p.shape) : {};
    default:
      return [];
  }
}

const isComplete = (b: Binding | undefined): b is Binding =>
  !!b && (b.mode === 'value' ? b.value !== undefined : b.mode === 'topic' ? b.topic.trim() !== '' : b.type !== '' && b.field !== '');

/**
 * The bindings to send to the preview harness. Until the props have been read, every
 * binding is sent, without fallbacks; after that, only bindings of props the component has.
 */
export function harnessBindings(bindings: Bindings, props?: PropInfo[]): Record<string, HarnessBinding> {
  const out: Record<string, HarnessBinding> = {};
  for (const [name, b] of Object.entries(bindings)) {
    if (!isComplete(b)) continue;
    const prop = props?.find((p) => p.name === name);
    if (props && !prop) continue;
    const fallback = prop ? emptyValue(prop) : undefined;
    out[name] = b.mode === 'value' ? { value: b.value } : b.mode === 'topic' ? { topic: b.topic.trim(), fallback } : { sim: [b.type, b.device, b.field], fallback };
  }
  return out;
}

// ---- names and paths --------------------------------------------------------

const RESERVED = new Set(
  'break case catch class const continue debugger default delete do else enum export extends false finally for function if import in instanceof let new null return super switch this throw true try typeof var void while with yield await implements interface package private protected public static'.split(
    ' ',
  ),
);

const words = (s: string) => s.split(/[^A-Za-z0-9]+/).filter(Boolean);
const upperFirst = (w: string) => w[0].toUpperCase() + w.slice(1);

function pascalCase(s: string): string {
  const name = words(s).map(upperFirst).join('');
  return /^[A-Za-z]/.test(name) ? name : 'Component' + name;
}

/** The component name for a file: its name, or its folder's for index files. */
export function componentNameFor(path: string): string {
  const base = basename(path).replace(/\.[^.]+$/, '');
  return pascalCase(base === 'index' ? basename(dirname(path)) : base);
}

/** An import specifier for `to`, from a file at `from`, without the extension. */
export function relativeImport(from: string, to: string): string {
  const fromDir = dirname(from).split('/').filter(Boolean);
  const target = to.replace(/\.[cm]?[jt]sx?$/, '').split('/').filter(Boolean);
  let i = 0;
  while (i < fromDir.length && i < target.length - 1 && fromDir[i] === target[i]) i++;
  const up = fromDir.length - i;
  return (up ? '../'.repeat(up) : './') + target.slice(i).join('/');
}

/** Where "Save as file" suggests putting the generated component. */
export function defaultTargetPath(componentPath: string, componentName: string, exists: (path: string) => boolean): string {
  const dir = dirname(componentPath);
  const base = `${dir === '/' ? '' : dir}/${componentName}Live`;
  let path = `${base}.tsx`;
  for (let n = 2; exists(path); n++) path = `${base}${n}.tsx`;
  return path;
}

// ---- code -------------------------------------------------------------------

const quote = (s: string) =>
  "'" + s.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/\n/g, '\\n').replace(/\r/g, '\\r') + "'";

function literal(v: unknown): string {
  if (typeof v === 'string') return quote(v);
  if (Array.isArray(v)) return `[${v.map(literal).join(', ')}]`;
  if (typeof v === 'object' && v !== null) {
    const fields = Object.entries(v).map(([k, f]) => `${/^[A-Za-z_$][\w$]*$/.test(k) ? k : quote(k)}: ${literal(f)}`);
    return fields.length ? `{ ${fields.join(', ')} }` : '{}';
  }
  return String(v);
}

/** The prop's value type, written for `useNTValue<...>`. */
function typeOf(p: PropInfo): string {
  if (p.kind === 'enum') return (p.options ?? []).map(quote).join(' | ');
  if (p.shape) return shapeType(p.shape);
  return p.kind;
}

/** A variable name for a value, from `base`, such as a topic's last path segment. */
function variableFor(base: string, prop: string, used: Set<string>): string {
  // The first word starts in lower case, acronyms too: "PWM 0 speed" is pwm0Speed, "PWMMotorController" pwmMotorController.
  const lower = (w: string) => {
    const caps = /^[A-Z]*/.exec(w)![0].length;
    const n = caps === w.length || /\d/.test(w[caps]) ? caps : Math.max(1, caps - 1);
    return w.slice(0, n).toLowerCase() + w.slice(n);
  };
  let name = words(base).map((w, i) => (i ? upperFirst(w) : lower(w))).join('');
  if (!/^[A-Za-z]/.test(name)) name = words(prop).map((w, i) => (i ? upperFirst(w) : w)).join('') || 'value';
  if (RESERVED.has(name)) name += 'Value';
  let unique = name;
  for (let n = 2; used.has(unique); n++) unique = name + n;
  used.add(unique);
  return unique;
}

function attribute(p: PropInfo, b: Binding, variable?: string): string {
  if (b.mode !== 'value') return p.kind.endsWith('[]') ? `${p.name}={[...${variable}]}` : `${p.name}={${variable}}`;
  const v = b.value;
  if (typeof v === 'string') return /["&\\\n\r{}<>]/.test(v) ? `${p.name}={${quote(v)}}` : `${p.name}="${v}"`;
  if (v === true) return p.name;
  return `${p.name}={${literal(v)}}`;
}

export interface CodeOptions {
  /** The previewed component's file, or its package, such as '@mui/material'. */
  componentPath: string;
  /** The previewed component's name. */
  componentName: string;
  /** How its file exports it: 'default' or a name. A component that isn't exported is imported by its name. */
  exportName?: string;
  /** Where the generated file will be; imports are relative to it. */
  targetPath: string;
  props: PropInfo[];
  bindings: Bindings;
  /** The module that exports `useNTValue`: a project file, or a package such as '@frc-web-components/react'. */
  hooksModule: string;
  /** The package that exports `useWpilibWsValue`. */
  simModule: string;
}

/** A component that renders the previewed one with its bindings, as TSX source. */
export function generateComponent(o: CodeOptions): string {
  const name = componentNameFor(o.targetPath);
  const exported = o.exportName ?? o.componentName;
  let imported = exported === 'default' ? o.componentName : exported;
  if (imported === name) imported += 'Base';
  const importClause = exported === 'default' ? imported : imported === exported ? `{ ${imported} }` : `{ ${exported} as ${imported} }`;

  const bound = o.props.flatMap((p) => (isComplete(o.bindings[p.name]) ? [{ p, b: o.bindings[p.name] }] : []));
  const used = new Set([name, imported, 'useNTValue', 'useWpilibWsValue']);
  const variables = new Map<string, string>(); // `${topic} ${type}` -> variable
  const hooks: string[] = [];
  const imports = new Map<string, Set<string>>(); // module -> names
  const use = (module: string, hook: string) => {
    if (!imports.has(module)) imports.set(module, new Set());
    imports.get(module)!.add(hook);
  };
  // Children go between the tags, as text or the topic's value.
  let children: string | undefined;
  const attrs = bound.flatMap(({ p, b }) => {
    if (p.name === 'children' && b.mode === 'value') {
      const text = String(b.value);
      children = /^[^{}<>&\n\r]+$/.test(text) && text.trim() === text ? text : `{${literal(text)}}`;
      return [];
    }
    if (b.mode === 'value') return [attribute(p, b)];
    const key = b.mode === 'topic' ? `${b.topic.trim()} ${typeOf(p)}` : `${JSON.stringify([b.type, b.device, b.field])} ${typeOf(p)}`;
    let variable = variables.get(key);
    if (!variable && b.mode === 'topic') {
      const topic = b.topic.trim();
      variable = variableFor(topic.split('/').filter(Boolean).pop() ?? '', p.name, used);
      hooks.push(`  const [${variable} = ${literal(emptyValue(p))}] = useNTValue<${typeOf(p)}>(${quote(topic)});`);
      use(o.hooksModule, 'useNTValue');
    } else if (!variable && b.mode === 'sim') {
      // A SimDevice's name says what it is better than its type does.
      variable = variableFor(`${b.type === 'SimDevice' ? '' : b.type} ${b.device} ${b.field}`, p.name, used);
      // The cast: the hook's type for a field may be unknown (a SimDevice's are), or wider than the prop's.
      hooks.push(`  const [${variable} = ${literal(emptyValue(p))}] = useWpilibWsValue(${simHookArgs(b.type, b.device, b.field)}) as [${typeOf(p)} | undefined, unknown];`);
      use(o.simModule, 'useWpilibWsValue');
    }
    variables.set(key, variable!);
    if (p.name === 'children') {
      children = `{${variable}}`;
      return [];
    }
    return [attribute(p, b, variable)];
  });

  const open = `<${imported}${attrs.map((a) => ' ' + a).join('')}`;
  const oneLine = children === undefined ? `${open} />` : `${open}>${children}</${imported}>`;
  const jsx =
    oneLine.length <= 80
      ? [`  return ${oneLine};`]
      : children === undefined
        ? ['  return (', `    <${imported}`, ...attrs.map((a) => `      ${a}`), '    />', '  );']
        : ['  return (', `    <${imported}`, ...attrs.map((a) => `      ${a}`), '    >', `      ${children}`, `    </${imported}>`, '  );'];

  const lines: string[] = [];
  // Project files are imported by a relative path, packages by their name.
  const specifier = (module: string) => (module.startsWith('/') ? relativeImport(o.targetPath, module) : module);
  for (const [module, names] of imports) lines.push(`import { ${[...names].join(', ')} } from ${quote(specifier(module))};`);
  const from = specifier(o.componentPath);
  lines.push(`import ${importClause} from ${quote(from)};`, '');
  const sources = [
    ...(bound.some(({ b }) => b.mode === 'topic') ? ['NetworkTables'] : []),
    ...(bound.some(({ b }) => b.mode === 'sim') ? ['the robot simulator'] : []),
  ];
  lines.push(`/** ${imported}${sources.length ? ' showing values from ' + sources.join(' and ') : ' with its props set'}. */`);
  lines.push(`export default function ${name}() {`);
  if (hooks.length) lines.push(...hooks, '');
  lines.push(...jsx, '}', '');
  return lines.join('\n');
}
