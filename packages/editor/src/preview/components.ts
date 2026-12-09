// Finds the React components a file declares, for the preview buttons and the code
// lenses. It reads top-level declarations line by line instead of parsing, so it's
// instant and works on unsaved text: a component is a function, class or const whose
// name is PascalCase (as React requires for components used in JSX), declared at the
// start of a line.
import { componentNameFor } from './codegen';

export interface FoundComponent {
  /** Its name in the file, or 'default' for a default export without a usable name. */
  name: string;
  /** How other files import it: 'default', the name it's exported as, or undefined if it isn't exported. */
  exportName?: string;
  /** The 1-based line it's declared on. */
  line: number;
}

/** A component's name for people: an unnamed default export is named after its file. */
export const componentLabel = (path: string, name: string) => (name === 'default' ? componentNameFor(path) : name);

/** Whether a file can hold components: JSX needs a .jsx or .tsx file. */
export const canHoldComponents = (path: string) => /\.[jt]sx$/.test(path);

/** Whether a preview target's path is a package, such as `@mui/material/Box`, instead of a project file. */
export const isPackagePath = (path: string) => !path.startsWith('/');

const ID = '[A-Za-z_$][\\w$]*';
// PascalCase with a lowercase letter, so constants such as COLORS aren't taken for components.
const COMPONENT_NAME = /^[A-Z][\w$]*[a-z][\w$]*$/;
export const isComponentName = (name: string) => COMPONENT_NAME.test(name);
const FUNCTION = new RegExp(`^(export\\s+(default\\s+)?)?(async\\s+)?function\\s*(${ID})?\\s*[<(]`);
const CLASS = new RegExp(`^(export\\s+(default\\s+)?)?(abstract\\s+)?class\\s*(${ID})?[^{]*\\bextends\\s+(React\\.)?(Pure)?Component\\b`);
const CONST = new RegExp(`^(export\\s+)?(const|let|var)\\s+(${ID})\\s*(:[^=]+)?=\\s*(.*)$`);
// What a component's value starts with: an arrow function, a function, or a wrapper.
const COMPONENT_VALUE = new RegExp(`^(async\\s*)?(\\(|<|function\\b|${ID}\\s*=>|(React\\.)?(memo|forwardRef|lazy)\\s*[(<]|styled\\b)`);
const DEFAULT_EXPR = /^export\s+default\s+(?!function\b|class\b|abstract\b|async\s+function\b)(.+?);?\s*$/;
const EXPORT_LIST = /^export\s*(type\s*)?\{([^}]*)\}\s*(from\b)?/;

/** Block comments blanked out, keeping line breaks so line numbers stay right. */
const withoutBlockComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));

export function findComponents(source: string): FoundComponent[] {
  const found: FoundComponent[] = [];
  const byName = new Map<string, FoundComponent>();
  const add = (c: FoundComponent) => {
    if (byName.has(c.name)) return;
    byName.set(c.name, c);
    found.push(c);
  };
  // Exports declared apart from the component: `export { A, B as C }` and `export default A`.
  const laterExports: [local: string, exported: string, line: number][] = [];

  withoutBlockComments(source)
    .split('\n')
    .forEach((text, i) => {
      const line = i + 1;
      let m: RegExpExecArray | null;
      if ((m = FUNCTION.exec(text)) || (m = CLASS.exec(text))) {
        const [, exported, isDefault, , name] = m;
        if (name && COMPONENT_NAME.test(name)) add({ name, exportName: isDefault ? 'default' : exported ? name : undefined, line });
        else if (isDefault) add({ name: 'default', exportName: 'default', line });
      } else if ((m = CONST.exec(text))) {
        const [, exported, , name, , value] = m;
        if (COMPONENT_NAME.test(name) && COMPONENT_VALUE.test(value)) add({ name, exportName: exported ? name : undefined, line });
      } else if ((m = DEFAULT_EXPR.exec(text))) {
        const value = m[1].trim();
        if (new RegExp(`^${ID}$`).test(value)) laterExports.push([value, 'default', line]);
        // Anything else but plain data, such as memo(Card) or an arrow function.
        else if (!/^[{['"`\d]/.test(value)) add({ name: 'default', exportName: 'default', line });
      } else if ((m = EXPORT_LIST.exec(text)) && !m[1] && !m[3]) {
        for (const part of m[2].split(',')) {
          const [local, exported = local] = part.trim().split(/\s+as\s+/);
          if (local) laterExports.push([local, exported, line]);
        }
      }
    });

  for (const [local, exported] of laterExports) {
    const c = byName.get(local);
    // A component exported twice, such as `export { Card }` and `export default Card`, is imported by name.
    if (c && (!c.exportName || c.exportName === 'default')) c.exportName = exported === 'default' && c.exportName ? c.exportName : exported;
  }
  return found;
}

export interface FoundImport {
  /** The name in the importing file. */
  local: string;
  /** The name it's exported as: 'default' or a name. */
  imported: string;
  /** The module specifier, such as './Card' or '@mui/material'. */
  from: string;
}

// `import X, { A, B as C } from 'x'`, over several lines too. Not `import type`, or `* as ns`.
const IMPORT = /^[ \t]*import\s+(?!type\s)([\w$\s{},*]+?)\s*from\s*['"]([^'"]+)['"]/gm;

/** The values a file imports by name. */
export function findImports(source: string): FoundImport[] {
  const found: FoundImport[] = [];
  for (const m of withoutBlockComments(source).matchAll(IMPORT)) {
    const [, clause, from] = m;
    const named = /\{([^}]*)\}/.exec(clause);
    const first = clause.replace(/\{[^}]*\}/, '').split(',')[0].trim();
    if (new RegExp(`^${ID}$`).test(first)) found.push({ local: first, imported: 'default', from });
    for (const part of named?.[1].split(',') ?? []) {
      const p = part.trim();
      if (!p || p.startsWith('type ')) continue;
      const [imported, local = imported] = p.split(/\s+as\s+/);
      found.push({ local, imported, from });
    }
  }
  return found;
}
