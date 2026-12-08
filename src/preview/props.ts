// Reads the props of a component in a file through Monaco's TypeScript worker, so the
// props panel sees the same types as IntelliSense, including unsaved edits.
//
// The worker only answers editor-style questions (completions, quick info), so this
// writes a hidden probe file next to the component and asks for completions inside
// object literals typed with the component's props:
//
//   const props: ComponentProps<typeof Component> = { | }   names, and which are optional
//   const kinds: Kinds = { | }                               each prop's kind, as a string literal
//
// An exported component, or one from a package, is imported into the probe. One that
// isn't exported can't be, so the probe starts with a copy of its file instead.
//
// `Kinds` sorts each prop's type into a kind in the type system itself, so type aliases
// (`type Color = 'red' | 'blue'`) don't have to be parsed from text.
import { getModel, monaco } from '../editor/monaco';
import { basename, dirname } from '../lib/path';
import { isComponentName, isPackagePath } from './components';

/** What the props panel can set a prop to. 'other' props (callbacks, children, objects) are set in code. */
export type PropKind = 'string' | 'number' | 'boolean' | 'enum' | 'string[]' | 'number[]' | 'boolean[]' | 'other';

export interface PropInfo {
  name: string;
  kind: PropKind;
  /** The string literals an 'enum' prop accepts. */
  options?: string[];
  optional: boolean;
  /** The prop's JSDoc comment. */
  doc?: string;
}

export interface ComponentPropsInfo {
  /** Props the panel can set: required ones first, then by name (TypeScript's completion order). */
  props: PropInfo[];
  /** Names of the other props, which can only be set in code. */
  other: string[];
}

const KIND_TYPE = `type __Kind<T> =
  [T] extends [never] ? 'other' :
  [T] extends [boolean] ? 'boolean' :
  [T] extends [number] ? 'number' :
  [T] extends [string] ? (string extends T ? 'string' : 'enum') :
  [T] extends [readonly string[]] ? 'string[]' :
  [T] extends [readonly number[]] ? 'number[]' :
  [T] extends [readonly boolean[]] ? 'boolean[]' :
  'other';`;

// React's own props, and lit's ReactiveElement members, which @lit/react wrappers expose as props.
const IGNORED = new Set(['key', 'ref', 'renderRoot', 'renderOptions', 'isUpdatePending', 'hasUpdated', 'updateComplete']);

let probeCount = 0;
let htmlAttributes: Set<string> | undefined;

type Worker = Awaited<ReturnType<Awaited<ReturnType<typeof monaco.typescript.getTypeScriptWorker>>>>;
interface CompletionEntry {
  name: string;
  kind: string;
  kindModifiers?: string;
}
interface SymbolPart {
  text: string;
}

/** A source file with `{ }` holes after `prefix`; `at[i]` is the offset inside the i-th hole. */
function withHoles(prefix: string, lines: string[]): { text: string; at: number[] } {
  let text = prefix;
  const at: number[] = [];
  for (const line of lines) {
    const hole = line.indexOf('{ }');
    if (hole >= 0 && line.startsWith('const ')) at.push(text.length + hole + 1);
    text += line + '\n';
  }
  return { text, at };
}

/** The members TypeScript suggests at `offset`. Where the type has none, it suggests globals instead, which don't count. */
async function completions(worker: Worker, file: string, offset: number): Promise<CompletionEntry[]> {
  const info = (await worker.getCompletionsAtPosition(file, offset)) as { isMemberCompletion?: boolean; entries?: CompletionEntry[] } | undefined;
  if (!info?.isMemberCompletion) return [];
  return (info.entries ?? []).filter((e) => e.kind === 'property' || e.kind === 'method');
}

export interface ComponentRef {
  /** Its file, or a package such as '@mui/material'. */
  path: string;
  /** Its name in the file, or 'default' for an unnamed default export. */
  name: string;
  /** How it's exported: 'default', a name, or undefined if it isn't. */
  exportName?: string;
}

/** The props of a component. Throws if TypeScript can't be asked. */
export async function readComponentProps(c: ComponentRef): Promise<ComponentPropsInfo> {
  const pkg = isPackagePath(c.path);
  const dir = pkg ? '/' : dirname(c.path);
  const spec = JSON.stringify(pkg ? c.path : './' + basename(c.path).replace(/\.[cm]?[jt]sx?$/, ''));
  const probeUri = monaco.Uri.file(`${dir === '/' ? '' : dir}/__fwc_props_${++probeCount}__.tsx`);
  const file = probeUri.toString();

  let prefix = '';
  let component = '__Component';
  if (c.exportName === 'default') prefix = `import __Component from ${spec};\n`;
  else if (c.exportName) prefix = `import { ${c.exportName} as __Component } from ${spec};\n`;
  else {
    const source = getModel(c.path)?.getValue();
    if (source === undefined) throw new Error(`${c.path} is not open`);
    prefix = source + '\n;\n';
    component = c.name;
  }
  const head = [
    `import type { ComponentProps as __ComponentProps, HTMLAttributes as __HTMLAttributes } from 'react';`,
    `type __Props = __ComponentProps<typeof ${component}>;`,
    KIND_TYPE,
    // Children that can be text, such as ReactNode, are set as text.
    `type __Kinds = { [K in keyof __Props]-?: K extends 'children' ? ([string] extends [Exclude<__Props[K], undefined | null>] ? 'string' : __Kind<Exclude<__Props[K], undefined | null>>) : __Kind<Exclude<__Props[K], undefined | null>> };`,
  ];
  const first = withHoles(prefix, [
    ...head,
    `const __props: __Props = { };`,
    `const __kinds: __Kinds = { };`,
    `const __html: __HTMLAttributes<HTMLElement> = { };`,
  ]);
  const model = monaco.editor.createModel(first.text, 'typescript', probeUri);
  try {
    const worker = await (await monaco.typescript.getTypeScriptWorker())(probeUri);
    const [propsAt, kindsAt, htmlAt] = first.at;

    if (!htmlAttributes?.size) htmlAttributes = new Set((await completions(worker, file, htmlAt)).map((e) => e.name));
    // Methods are left out too: they come from a web component's class (render, connectedCallback), not
    // its props. Callback props are properties: `onChange?: () => void`.
    let entries = (await completions(worker, file, propsAt)).filter((e) => e.kind !== 'method' && !IGNORED.has(e.name) && !e.name.startsWith('_'));
    // Components that pass HTML attributes through (`...props: HTMLAttributes`) would list
    // hundreds of them. Keep only their own props.
    const html = htmlAttributes;
    if (html.size && entries.filter((e) => html.has(e.name)).length >= html.size * 0.8) entries = entries.filter((e) => !html.has(e.name));

    type Details = { displayParts?: SymbolPart[]; documentation?: SymbolPart[] } | undefined;
    const details = await Promise.all(
      entries.map(async (e) => {
        const [k, d] = (await Promise.all([
          worker.getCompletionEntryDetails(file, kindsAt, e.name),
          worker.getCompletionEntryDetails(file, propsAt, e.name),
        ])) as Details[];
        const display = k?.displayParts?.map((p) => p.text).join('') ?? '';
        const kind = (/:\s*"([^"]+)"\s*$/.exec(display)?.[1] ?? 'other') as PropKind;
        const doc = d?.documentation?.map((p) => p.text).join('').trim();
        return { name: e.name, kind, optional: /\boptional\b/.test(e.kindModifiers ?? ''), doc: doc || undefined } as PropInfo;
      }),
    );

    // A second pass lists each string union's members, as the keys of `{ [V in Union]: 0 }`.
    const enums = details.filter((p) => p.kind === 'enum');
    if (enums.length) {
      const second = withHoles(prefix, [
        ...head,
        ...enums.map((p, i) => `const __enum${i}: { [V in Extract<__Props[${JSON.stringify(p.name)}], string>]: 0 } = { };`),
      ]);
      model.setValue(second.text);
      const lists = await Promise.all(second.at.map((at) => completions(worker, file, at)));
      enums.forEach((p, i) => (p.options = lists[i].map((e) => e.name)));
    }

    const settable = (p: PropInfo) => p.kind !== 'other' && (p.kind !== 'enum' || !!p.options?.length);
    return { props: details.filter(settable), other: details.filter((p) => !settable(p)).map((p) => p.name) };
  } finally {
    // Opening another project disposes every model, this one included.
    if (!model.isDisposed()) model.dispose();
  }
}

/**
 * The components a package module exports, such as '@mui/material': exports React can
 * render, with PascalCase names, and 'default' if it's one. Read from the package's types,
 * so a package without types has none.
 */
export async function findComponentExports(specifier: string): Promise<string[]> {
  const probeUri = monaco.Uri.file(`/__fwc_exports_${++probeCount}__.tsx`);
  const { text, at } = withHoles(`import * as __m from ${JSON.stringify(specifier)};\n`, [
    `import type { JSXElementConstructor as __C } from 'react';`,
    `type __M = typeof __m;`,
    // Only the keys whose values are components.
    `const __c: { [K in keyof __M as __M[K] extends __C<any> ? K : never]: 0 } = { };`,
  ]);
  const model = monaco.editor.createModel(text, 'typescript', probeUri);
  try {
    const worker = await (await monaco.typescript.getTypeScriptWorker())(probeUri);
    const names = (await completions(worker, probeUri.toString(), at[0])).map((e) => e.name);
    return names.filter((n) => n === 'default' || isComponentName(n)).sort((a, b) => a.localeCompare(b));
  } finally {
    if (!model.isDisposed()) model.dispose();
  }
}
