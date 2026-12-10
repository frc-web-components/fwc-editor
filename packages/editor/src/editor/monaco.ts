// Monaco setup: local workers (no CDN), TypeScript options, and one model per project file.
// Type definitions come from the installed node_modules, so IntelliSense always matches
// the versions actually being bundled.
import * as monaco from 'monaco-editor';
import EditorWorker from 'monaco-editor/editor/editor.worker?worker';
import TsWorker from 'monaco-editor/language/typescript/ts.worker?worker';
import CssWorker from 'monaco-editor/language/css/css.worker?worker';
import JsonWorker from 'monaco-editor/language/json/json.worker?worker';
import HtmlWorker from 'monaco-editor/language/html/html.worker?worker';
import { languageFor } from '../lib/path';
import { decoder } from '../lib/store';

self.MonacoEnvironment = {
  getWorker(_id: string, label: string) {
    switch (label) {
      case 'typescript':
      case 'javascript':
        return new TsWorker();
      case 'css':
      case 'scss':
      case 'less':
        return new CssWorker();
      case 'json':
        return new JsonWorker();
      case 'html':
      case 'handlebars':
      case 'razor':
        return new HtmlWorker();
      default:
        return new EditorWorker();
    }
  },
};

const ts = monaco.typescript;
const compilerOptions: monaco.typescript.CompilerOptions = {
  target: ts.ScriptTarget.ESNext,
  module: ts.ModuleKind.ESNext,
  // 100 = Bundler. Monaco's typings only list Classic/NodeJs, but its TS (5.9) supports it.
  moduleResolution: 100 as monaco.typescript.ModuleResolutionKind,
  jsx: ts.JsxEmit.ReactJSX,
  jsxImportSource: 'react',
  lib: ['esnext', 'dom', 'dom.iterable'],
  strict: true,
  noEmit: true,
  allowJs: true,
  isolatedModules: true,
  esModuleInterop: true,
  allowSyntheticDefaultImports: true,
  skipLibCheck: true,
  resolveJsonModule: true,
  allowImportingTsExtensions: true,
  allowNonTsExtensions: true,
  useDefineForClassFields: true,
};
for (const defaults of [ts.typescriptDefaults, ts.javascriptDefaults]) {
  defaults.setCompilerOptions(compilerOptions);
  defaults.setEagerModelSync(true);
}
ts.javascriptDefaults.setDiagnosticsOptions({ noSemanticValidation: true, noSyntaxValidation: false });

export { monaco };

export const uriFor = (path: string) => monaco.Uri.file(path);
export const getModel = (path: string) => monaco.editor.getModel(uriFor(path));

/** Creates or updates the model for a text file. */
export function upsertModel(path: string, content: string): monaco.editor.ITextModel {
  const existing = getModel(path);
  if (existing) {
    if (existing.getValue() !== content) existing.setValue(content);
    return existing;
  }
  return monaco.editor.createModel(content, languageFor(path), uriFor(path));
}

export function disposeModel(path: string) {
  getModel(path)?.dispose();
}

/**
 * Disposes every model, as when another project opens, and restarts the TypeScript
 * worker. The next project's models start again at version 1 under the same paths,
 * and the worker would take them for files it has already checked: it keeps the old
 * project's text and module resolutions, and reports "Cannot find module" errors that
 * aren't there. Setting the compiler options restarts it.
 */
export function disposeAllModels() {
  for (const m of monaco.editor.getModels()) m.dispose();
  for (const defaults of [ts.typescriptDefaults, ts.javascriptDefaults]) defaults.setCompilerOptions(compilerOptions);
}

/** Feeds TypeScript every .d.ts and package.json in node_modules. */
export function setNodeModulesTypes(files: Map<string, Uint8Array>) {
  const libs: { content: string; filePath: string }[] = [];
  for (const [path, data] of files) {
    if (/\.d\.[mc]?ts$/.test(path) || path.endsWith('/package.json')) {
      // Raw "file://" path, not Uri.toString(): the TS worker matches extra libs by exact
      // string, and Uri encoding would turn "@types" into "%40types".
      libs.push({ content: decoder.decode(data), filePath: 'file://' + path });
    }
  }
  ts.typescriptDefaults.setExtraLibs(libs);
  ts.javascriptDefaults.setExtraLibs(libs);
}

/**
 * Lets Go to Definition, Ctrl+click and the references list open other files. On its
 * own, the standalone editor only follows them within the file it shows. `open`
 * returns whether it could open the file.
 */
export function registerFileOpener(open: (path: string, line?: number, column?: number) => boolean): monaco.IDisposable {
  return monaco.editor.registerEditorOpener({
    openCodeEditor(_source, resource, at) {
      if (!at) return open(resource.path);
      return 'startLineNumber' in at ? open(resource.path, at.startLineNumber, at.startColumn) : open(resource.path, at.lineNumber, at.column);
    },
  });
}

// ---- The single editor instance, so other modules can jump to a location ----

let activeEditor: monaco.editor.IStandaloneCodeEditor | undefined;
export const setActiveEditor = (e: monaco.editor.IStandaloneCodeEditor | undefined) => (activeEditor = e);

export function revealPosition(line: number, column = 1) {
  if (!activeEditor) return;
  activeEditor.revealPositionInCenter({ lineNumber: line, column });
  activeEditor.setPosition({ lineNumber: line, column });
  activeEditor.focus();
}
