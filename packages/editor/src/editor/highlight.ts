// The colors of TypeScript and JavaScript code: those of the code blocks in the docs, whose
// highlighter (Prism) and theme this uses in place of Monaco's. The docs' live examples do
// the same (docs/src/components/live/highlight.ts and docs/live/editor), so keep them alike.
import { Prism, normalizeTokens, themes } from 'prism-react-renderer';
import { extname } from '../lib/path';
import { monaco } from './monaco';

const theme = themes.vsDark;

/** Prism's name for the language of a file. Other files keep Monaco's colors. */
const LANGUAGES: Record<string, string> = {
  '.tsx': 'tsx',
  '.ts': 'typescript', '.mts': 'typescript', '.cts': 'typescript',
  '.jsx': 'jsx', '.js': 'jsx',
  '.mjs': 'javascript', '.cjs': 'javascript',
};

/** Prism reads the whole file, and some bundles in node_modules would take it seconds. */
const MAX_LENGTH = 250_000;
/** A file that takes longer than this, in ms, gets its colors when the typing pauses. */
const SLOW = 12;
const PAUSE = 150;

// Monaco colors text by class, so each color of the theme gets one.
const classes = new Map<string, string>();
const classSheet = document.head.appendChild(document.createElement('style'));
function classFor(style: object): string {
  const element = document.createElement('span');
  Object.assign(element.style, style);
  const css = element.style.cssText;
  let name = classes.get(css);
  if (!name) {
    name = `fwc-code-${classes.size}`;
    classes.set(css, name);
    // The class twice, to come before Monaco's own colors for the text and its brackets.
    classSheet.sheet!.insertRule(`.monaco-editor .${name}.${name} { ${css} }`);
  }
  return name;
}

/** Finds the class of a piece of code from Prism's types for it, outermost first. */
function classFinder(language: string): (types: string[]) => string {
  const styles = theme.styles.filter(({ languages }) => !languages || languages.includes(language));
  const found = new Map<string, string>();
  return (types) => {
    const key = types.join(' ');
    let name = found.get(key);
    if (!name) {
      const own = types.flatMap((type) => styles.filter((entry) => entry.types.includes(type)).map(({ style }) => style));
      name = classFor(Object.assign({ color: theme.plain.color }, ...own));
      found.set(key, name);
    }
    return name;
  };
}

const finders = new Map<string, ReturnType<typeof classFinder>>();

function highlight(code: string, language: string): monaco.editor.IModelDeltaDecoration[] {
  let find = finders.get(language);
  if (!find) finders.set(language, (find = classFinder(language)));

  // Prism's support for JSX is partly in these hooks.
  const env = { code, language, grammar: Prism.languages[language], tokens: [] as ReturnType<typeof Prism.tokenize> };
  Prism.hooks.run('before-tokenize', env);
  env.tokens = Prism.tokenize(env.code, env.grammar);
  Prism.hooks.run('after-tokenize', env);

  return normalizeTokens(env.tokens).flatMap((line, i) => {
    let column = 1;
    return line
      .filter(({ empty }) => !empty)
      .map(({ types, content }) => ({
        range: new monaco.Range(i + 1, column, i + 1, (column += content.length)),
        options: { description: 'fwc-code', inlineClassName: find(types) },
      }));
  });
}

/** Colors the code `editor` shows, until either is disposed. */
function highlightEditor(editor: monaco.editor.ICodeEditor) {
  const colored = editor.createDecorationsCollection();
  let took = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;

  const color = () => {
    clearTimeout(timer);
    const model = editor.getModel();
    const language = model && LANGUAGES[extname(model.uri.path).toLowerCase()];
    if (!language || model.getValueLength() > MAX_LENGTH) return colored.clear();
    const start = performance.now();
    // With LF, as Prism's lines are counted.
    colored.set(highlight(model.getValue(monaco.editor.EndOfLinePreference.LF), language));
    took = performance.now() - start;
  };

  editor.onDidChangeModel(color);
  editor.onDidChangeModelContent(() => {
    clearTimeout(timer);
    if (took > SLOW) timer = setTimeout(color, PAUSE);
    else color();
  });
  editor.onDidDispose(() => clearTimeout(timer));
  color();
}

/** Colors the code in every editor, including the ones Monaco opens to peek at a definition. */
export function registerHighlighting(): monaco.IDisposable {
  return monaco.editor.onDidCreateEditor(highlightEditor);
}
