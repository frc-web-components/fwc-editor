// The editor a live example's code gets once a reader clicks into it: Monaco, the one in VS
// Code and the FWC editor, with TypeScript's completions, hints and errors. It's large, so
// the docs load it only then (see CodeEditor in src/components/live). plugin.ts bundles it,
// its workers and types.json, the definitions of what examples can import.

import * as monaco from 'monaco-editor/editor/editor.api';
import 'monaco-editor/features/register.all';
import 'monaco-editor/languages/definitions/typescript/register';
import { JsxEmit, ModuleKind, type ModuleResolutionKind, ScriptTarget, typescriptDefaults } from 'monaco-editor/languages/features/typescript/register';
import type { ExampleTypes } from '../types';

const fileUrl = (name: string) => new URL(name, import.meta.url).href;

self.MonacoEnvironment = {
  getWorker: (_id, label) => new Worker(fileUrl(label === 'typescript' ? 'ts.worker.js' : 'editor.worker.js')),
};

/** Resolves once the editor's styles are on the page, since it measures itself with them. */
const styles = new Promise<void>((resolve, reject) => {
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = fileUrl('index.css');
  link.onload = () => resolve();
  link.onerror = () => reject(new Error("Couldn't load the editor's styles"));
  document.head.append(link);
});

const [types] = await Promise.all([fetch(fileUrl('types.json')).then((r) => r.json() as Promise<ExampleTypes>), styles]);

// ---- TypeScript -------------------------------------------------------------

typescriptDefaults.setCompilerOptions({
  target: ScriptTarget.ESNext,
  module: ModuleKind.ESNext,
  // 100 is Bundler and 3 is Force. Monaco's types don't list them, but its TypeScript has them.
  moduleResolution: 100 as ModuleResolutionKind,
  // Every example is a module of its own, even while it has no import or export.
  moduleDetection: 3,
  jsx: JsxEmit.ReactJSX,
  jsxImportSource: 'react',
  // In full: Monaco also finds "dom", but Force makes a module of a file without .d.ts, which hides its globals.
  lib: ['lib.esnext.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
  strict: true,
  noEmit: true,
  skipLibCheck: true,
  allowNonTsExtensions: true,
});
typescriptDefaults.setExtraLibs(
  Object.entries(types.files).map(([file, content]) => ({
    content,
    // Not Uri.toString(), which turns "@types" into "%40types". The worker looks for this text.
    filePath: `file://${file}`,
  })),
);

// ---- Completions that add their import --------------------------------------

/** React's types are mostly for libraries. These are the ones a component uses. */
const REACT_TYPES = new Set(['ComponentProps', 'CSSProperties', 'FormEvent', 'KeyboardEvent', 'MouseEvent', 'PointerEvent', 'ReactNode', 'RefObject']);

const { CompletionItemKind } = monaco.languages;
const KINDS = {
  component: CompletionItemKind.Class,
  function: CompletionItemKind.Function,
  type: CompletionItemKind.Interface,
  value: CompletionItemKind.Variable,
};

const importable = Object.entries(types.exports).flatMap(([module, names]) =>
  names.filter(({ name, kind }) => module !== 'react' || kind !== 'type' || REACT_TYPES.has(name)).map((item) => ({ ...item, module })),
);

/** `import { a, b } from 'module'`, with or without a default import. */
const NAMED_IMPORT = /\bimport\s+(type\s+)?(?:[\w$]+\s*,\s*)?\{([^}]*)\}\s*from\s*['"]([^'"]+)['"]/g;

/** The edit that imports `name`: into the module's import if there is one, or on a line of its own. */
function importEdit(model: monaco.editor.ITextModel, name: string, module: string): monaco.languages.TextEdit {
  const text = model.getValue();
  for (const match of text.matchAll(NAMED_IMPORT)) {
    const [statement, typeOnly, names, from] = match;
    if (from !== module || typeOnly) continue;
    const kept = names.trimEnd();
    const at = model.getPositionAt(match.index + statement.indexOf('{') + 1 + kept.length);
    const separator = kept === '' || kept.endsWith(',') ? ' ' : ', ';
    return { range: monaco.Range.fromPositions(at), text: `${separator}${name}${names === kept ? ' ' : ''}` };
  }
  return { range: new monaco.Range(1, 1, 1, 1), text: `import { ${name} } from '${module}';\n` };
}

// TypeScript completes what the code has imported. This adds the rest of what it could import.
monaco.languages.registerCompletionItemProvider('typescript', {
  provideCompletionItems(model, position) {
    const word = model.getWordUntilPosition(position);
    const text = model.getValue();
    const offset = model.getOffsetAt(position) - word.word.length;
    const line = model.getLineContent(position.lineNumber).slice(0, word.startColumn - 1);
    const inImport = [...text.matchAll(NAMED_IMPORT)].some((match) => offset >= match.index && offset <= match.index + match[0].length);
    const inString = line.split(/['"`]/).length % 2 === 0;
    if (!word.word || inImport || inString || /\.\s*$|\/\//.test(line)) return { suggestions: [] };

    const imported = new Set([...text.matchAll(NAMED_IMPORT)].flatMap((match) => match[2].split(',').map((name) => name.replace(/^\s*type\s+/, '').trim())));
    const declared = new Set([...text.matchAll(/\b(?:function|const|let|var|class|type|interface)\s+([\w$]+)/g)].map((match) => match[1]));
    const range = new monaco.Range(position.lineNumber, word.startColumn, position.lineNumber, word.endColumn);
    return {
      suggestions: importable
        .filter(({ name }) => !imported.has(name) && !declared.has(name))
        .map(({ name, kind, module }) => ({
          label: { label: name, description: module },
          kind: KINDS[kind],
          detail: `Adds its import from '${module}'`,
          insertText: name,
          // After what's already in the code.
          sortText: `~${name}`,
          range,
          additionalTextEdits: [importEdit(model, kind === 'type' ? `type ${name}` : name, module)],
        })),
    };
  },
});

// ---- The editor -------------------------------------------------------------

/** The colors of the site's code blocks, which the page gives, so its code looks the same before and after this takes over. */
export interface EditorColors {
  dark: boolean;
  /** The code's background, and the color of what has no other. */
  plain: { color?: string; backgroundColor?: string };
  /** The lines of the code, in pieces, with the style of each. */
  highlight: (code: string) => { text: string; style: object }[][];
}

// The classes for those styles, by their CSS. Monaco colors text by class.
const classes = new Map<string, string>();
const classSheet = document.head.appendChild(document.createElement('style'));
function classFor(style: object): string {
  const element = document.createElement('span');
  Object.assign(element.style, style);
  const css = element.style.cssText;
  let name = classes.get(css);
  if (!name) {
    name = `docs-code-${classes.size}`;
    classes.set(css, name);
    // Two classes, to come before Monaco's own color for the text.
    classSheet.sheet!.insertRule(`.monaco-editor .${name} { ${css} }`);
  }
  return name;
}

/** The editor itself, and its popups, which keep Monaco's colors for code. */
function setTheme({ dark, plain }: EditorColors) {
  monaco.editor.defineTheme('docs', {
    base: dark ? 'vs-dark' : 'vs',
    inherit: true,
    rules: [],
    colors: { 'editor.foreground': plain.color!, 'editor.background': plain.backgroundColor! },
  });
  monaco.editor.setTheme('docs');
}

export interface LiveEditorOptions {
  code: string;
  /** What's selected, as offsets in the code. Set when the editor takes over from a text box that had the focus. */
  selection?: readonly [start: number, end: number];
  colors: EditorColors;
  label: string;
  fontFamily: string;
  fontSize: number;
  lineHeight: number;
  padding: number;
  /** How tall it can get before it scrolls. */
  maxHeight: number;
  /** Called with what the reader types, and not for setCode. */
  onChange: (code: string) => void;
}

export interface LiveEditor {
  setCode: (code: string) => void;
  setColors: (colors: EditorColors) => void;
  dispose: () => void;
}

let examples = 0;

/** Puts an editor in `host`, and makes `host` as tall as the code. */
export function createEditor(host: HTMLElement, options: LiveEditorOptions): LiveEditor {
  const model = monaco.editor.createModel(options.code, 'typescript', monaco.Uri.file(`/example-${++examples}.tsx`));
  model.setEOL(monaco.editor.EndOfLineSequence.LF);
  model.updateOptions({
    tabSize: 2,
    insertSpaces: true,
    bracketColorizationOptions: { enabled: false, independentColorPoolPerBracketType: false },
  });
  setTheme(options.colors);

  const editor = monaco.editor.create(host, {
    model,
    ariaLabel: options.label,
    automaticLayout: true,
    fontFamily: options.fontFamily,
    fontSize: options.fontSize,
    lineHeight: options.lineHeight,
    padding: { top: options.padding, bottom: options.padding },
    // Only the code, like the site's other code blocks.
    lineNumbers: 'off',
    glyphMargin: false,
    folding: false,
    lineDecorationsWidth: options.padding,
    minimap: { enabled: false },
    overviewRulerLanes: 0,
    renderLineHighlight: 'none',
    guides: { indentation: false },
    stickyScroll: { enabled: false },
    contextmenu: false,
    wordWrap: 'on',
    scrollBeyondLastLine: false,
    // The page scrolls once the code can't.
    scrollbar: { alwaysConsumeMouseWheel: false },
    wordBasedSuggestions: 'off',
    // Lets completions and hints reach past the example's edge.
    fixedOverflowWidgets: true,
  });

  const fit = () => {
    host.style.height = `${Math.min(editor.getContentHeight(), options.maxHeight)}px`;
    editor.layout();
  };
  editor.onDidContentSizeChange(fit);
  fit();

  // Tab indents. After Escape it moves to the next control, for people who use the keyboard
  // to get around the page.
  editor.onKeyDown((e) => {
    if (e.keyCode === monaco.KeyCode.Tab || e.keyCode === monaco.KeyCode.Shift) return;
    editor.updateOptions({ tabFocusMode: e.keyCode === monaco.KeyCode.Escape });
  });

  let { colors } = options;
  const colored = editor.createDecorationsCollection();
  const color = () =>
    colored.set(
      colors.highlight(model.getValue()).flatMap((line, i) => {
        let column = 1;
        return line.map(({ text, style }) => ({
          range: new monaco.Range(i + 1, column, i + 1, (column += text.length)),
          options: { inlineClassName: classFor(style) },
        }));
      }),
    );
  color();

  let setting = false;
  model.onDidChangeContent(() => {
    color();
    if (!setting) options.onChange(model.getValue());
  });

  if (options.selection) {
    const [start, end] = options.selection.map((offset) => model.getPositionAt(offset));
    editor.setSelection(monaco.Range.fromPositions(start, end));
    editor.focus();
  }

  return {
    setCode(code) {
      if (model.getValue() === code) return;
      setting = true;
      model.setValue(code);
      setting = false;
    },
    setColors(newColors) {
      colors = newColors;
      setTheme(colors);
      color();
    },
    dispose() {
      editor.dispose();
      model.dispose();
    },
  };
}
