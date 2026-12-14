// Starter projects for new workspaces, taken from the standalone projects in the
// repository's templates/ folder: templates/<id>/ is the template with that id. Each
// is a normal Vite React-TS app (`npm run dev:template` from the repository root runs
// the dashboard). Their files are built into the editor. A template's title is its
// index.html <title> and its description is its package.json "description".
//
// The in-browser copy leaves out what only the standalone toolchain uses: tests,
// vite.config.*, dotfiles, the lockfile, and dependencies the editor's registry
// can't install (vite, ...).
//
// Text files are embedded in the editor's JS. Binary files (images, fonts, ...) are
// emitted as separate assets and fetched from the editor's own server when a project
// is created, so they don't weigh down the editor's bundle. Templates that share an
// image share one asset, since assets are named by their contents.
// Vite needs the glob patterns written out literally, so the lists are repeated. They
// are relative to this file: the templates are three folders up, outside the editor.
import semver from 'semver';
import gitignore from '../../../templates/dashboard/.gitignore?raw';

const rawText = import.meta.glob<string>(
  [
    '../../../templates/*/**/*',
    '!../../../templates/*/**/*.{png,jpg,jpeg,gif,webp,avif,ico,bmp,woff,woff2,ttf,otf,eot,mp3,wav,ogg,mp4,webm,wasm,glb,pdf}',
    '!../../../templates/*/node_modules/**',
    '!../../../templates/*/dist/**',
    '!../../../templates/*/package-lock.json',
    '!../../../templates/*/vite.config.*',
    '!../../../templates/*/vitest.config.*',
    '!../../../templates/*/**/*.{test,spec}.*',
    '!../../../templates/*/**/.*',
  ],
  { query: '?raw', import: 'default', eager: true },
);

const rawBinary = import.meta.glob<string>(
  [
    '../../../templates/*/**/*.{png,jpg,jpeg,gif,webp,avif,ico,bmp,woff,woff2,ttf,otf,eot,mp3,wav,ogg,mp4,webm,wasm,glb,pdf}',
    '!../../../templates/*/node_modules/**',
    '!../../../templates/*/dist/**',
  ],
  { query: '?url', import: 'default', eager: true },
);

// Files only the standalone toolchain uses. They're left out of new projects and
// added back when a project is exported. Every template uses the same tooling, so
// exports take it from the default template.
const rawToolingFiles: Record<string, string> = {
  ...import.meta.glob<string>('../../../templates/dashboard/vite.config.*', { query: '?raw', import: 'default', eager: true }),
  // Globs leave out dotfiles, even named ones.
  '../../../templates/dashboard/.gitignore': gitignore,
};

/** The template new projects start from unless another is picked. */
export const DEFAULT_TEMPLATE = 'dashboard';

/** Glob keys come back relative to this file, as ../../../templates/<id>/<path>. */
const TEMPLATES_GLOB_DIR = '../../../templates/';

/** Files by template id, then by their path in a project ("/src/App.tsx"). */
function byTemplate<T>(files: Record<string, T>): Map<string, Record<string, T>> {
  const out = new Map<string, Record<string, T>>();
  for (const [key, value] of Object.entries(files)) {
    const rest = key.slice(TEMPLATES_GLOB_DIR.length);
    const slash = rest.indexOf('/');
    const id = rest.slice(0, slash);
    if (!out.has(id)) out.set(id, {});
    out.get(id)![rest.slice(slash)] = value;
  }
  return out;
}
const textByTemplate = byTemplate(rawText);
const binaryByTemplate = byTemplate(rawBinary);
const toolingFiles = byTemplate(rawToolingFiles).get(DEFAULT_TEMPLATE) ?? {};
const text = textByTemplate.get(DEFAULT_TEMPLATE) ?? {};

export interface TemplateInfo {
  id: string;
  title: string;
  description: string;
}

/** The templates to start a project from, the default first. */
export const templates: TemplateInfo[] = [...textByTemplate.entries()]
  .filter(([, files]) => files['/package.json'] && files['/index.html'])
  .map(([id, files]) => ({
    id,
    title: /<title>([^<]*)<\/title>/i.exec(files['/index.html'])?.[1].trim() || id,
    description: (parseObject(files['/package.json'])?.description as string | undefined) ?? '',
  }))
  .sort((a, b) => Number(b.id === DEFAULT_TEMPLATE) - Number(a.id === DEFAULT_TEMPLATE) || a.title.localeCompare(b.title));

type DepMap = Record<string, string>;

/**
 * Keeps the dependencies the editor can install, pinned to `^` the newest available
 * version within the template's range. Without a registry listing, keeps runtime
 * deps and @types/* only.
 */
function editorDeps(deps: DepMap | undefined, versions: Record<string, string[]>, runtime: boolean): DepMap | undefined {
  if (!deps) return undefined;
  const haveRegistry = Object.keys(versions).length > 0;
  const out: DepMap = {};
  for (const [name, range] of Object.entries(deps)) {
    const best = versions[name] && semver.maxSatisfying(versions[name], range);
    if (best) out[name] = `^${best}`;
    else if (!haveRegistry && (runtime || name.startsWith('@types/'))) out[name] = range;
  }
  return out;
}

const templatePkg = () => JSON.parse(text['/package.json']) as { scripts?: DepMap; devDependencies?: DepMap };

/**
 * The template's build tooling (vite, its React plugin, typescript, ...): the
 * devDependencies new projects leave out because the editor can't install them.
 */
function toolingDeps(versions: Record<string, string[]>): DepMap {
  const all = templatePkg().devDependencies ?? {};
  const kept = editorDeps(all, versions, false) ?? {};
  return Object.fromEntries(Object.entries(all).filter(([name]) => !(name in kept)));
}

/**
 * The names of the template's build tools that the editor can't install. A project
 * on disk keeps them in its package.json, for `npm run dev`; the editor skips them.
 */
export const toolingNames = (versions: Record<string, string[]>): string[] => Object.keys(toolingDeps(versions));

/** A JSON object, or undefined when `text` isn't one (left for npm to report). */
function parseObject(text: string | Uint8Array | undefined): Record<string, any> | undefined {
  if (typeof text !== 'string') return undefined;
  try {
    const v = JSON.parse(text);
    return v && typeof v === 'object' && !Array.isArray(v) ? v : undefined;
  } catch {
    return undefined;
  }
}

const sortKeys = (deps: DepMap) => Object.fromEntries(Object.entries(deps).sort(([a], [b]) => a.localeCompare(b)));

/**
 * Adds back what new projects leave out so an exported project runs with
 * `npm install && npm run dev`: the template's scripts, build tooling and config
 * files. Anything the project already has is kept as it is.
 */
export function withStandaloneTooling(
  files: Record<string, string | Uint8Array>,
  versions: Record<string, string[]>,
): Record<string, string | Uint8Array> {
  const out = { ...files };
  const pkg = parseObject(out['/package.json']);
  if (pkg) {
    const scripts = { ...templatePkg().scripts, ...pkg.scripts };
    pkg.devDependencies = sortKeys({ ...toolingDeps(versions), ...pkg.devDependencies });
    // Put "scripts" before the dependencies, where npm projects usually have it.
    const ordered: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(pkg)) {
      if (key === 'scripts') continue;
      if (/^(dependencies|devDependencies)$/.test(key) && !('scripts' in ordered)) ordered.scripts = scripts;
      ordered[key] = value;
    }
    ordered.scripts ??= scripts;
    out['/package.json'] = JSON.stringify(ordered, null, 2) + '\n';
  }
  const hasViteConfig = Object.keys(out).some((p) => /^\/vite\.config\.[cm]?[jt]s$/.test(p));
  for (const [p, content] of Object.entries(toolingFiles)) {
    if (p.startsWith('/vite.config.') ? !hasViteConfig : !(p in out)) out[p] = content;
  }
  return out;
}

/**
 * Removes the template's build tooling from an imported package.json (as exported
 * by withStandaloneTooling), since the editor can't install it.
 */
export function withoutStandaloneTooling(packageJson: string, versions: Record<string, string[]>): string {
  const pkg = parseObject(packageJson);
  if (!pkg?.devDependencies) return packageJson;
  for (const name of Object.keys(toolingDeps(versions))) delete pkg.devDependencies[name];
  return JSON.stringify(pkg, null, 2) + '\n';
}

async function fetchBinary(path: string, url: string): Promise<Uint8Array> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Could not load template file ${path} (${res.status})`);
  return new Uint8Array(await res.arrayBuffer());
}

/**
 * The files of a new project made from the template `templateId`. `versions` lists the
 * versions the editor can install, by package name.
 */
export async function starterFiles(
  name: string,
  versions: Record<string, string[]>,
  templateId: string = DEFAULT_TEMPLATE,
): Promise<Record<string, string | Uint8Array>> {
  const text = textByTemplate.get(templateId);
  if (!text?.['/package.json'] || !text['/index.html']) throw new Error(`There is no template "${templateId}"`);
  const files: Record<string, string | Uint8Array> = { ...text };
  await Promise.all(
    Object.entries(binaryByTemplate.get(templateId) ?? {}).map(async ([path, url]) => {
      files[path] = await fetchBinary(path, url);
    }),
  );

  const pkg = JSON.parse(text['/package.json']);
  pkg.name = name.toLowerCase().replace(/[^a-z0-9-_.]+/g, '-').replace(/^[-.]+|-+$/g, '') || 'app';
  // The standalone scripts call tools that aren't installed in the editor.
  delete pkg.scripts;
  pkg.dependencies = editorDeps(pkg.dependencies, versions, true);
  pkg.devDependencies = editorDeps(pkg.devDependencies, versions, false);
  files['/package.json'] = JSON.stringify(pkg, null, 2) + '\n';

  const title = name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  files['/index.html'] = text['/index.html'].replace(/<title>[^<]*<\/title>/i, () => `<title>${title}</title>`);

  return files;
}
