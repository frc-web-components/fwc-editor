// Starter project for new workspaces, taken from the standalone project in the
// repository's template/ folder. That folder is a normal Vite React-TS app (`npm run
// dev:template` from the repository root). Its files are built into the editor.
//
// The in-browser copy leaves out what only the standalone toolchain uses: tests,
// vite.config.*, dotfiles, the lockfile, and dependencies the editor's registry
// can't install (vite, ...).
//
// Text files are embedded in the editor's JS. Binary files (images, fonts, ...) are
// emitted as separate assets and fetched from the editor's own server when a project
// is created, so they don't weigh down the editor's bundle.
// Vite needs the glob patterns written out literally, so the lists are repeated. They
// are relative to this file: the template is three folders up, outside the editor.
import semver from 'semver';

const rawText = import.meta.glob<string>(
  [
    '../../../template/**/*',
    '!../../../template/**/*.{png,jpg,jpeg,gif,webp,avif,ico,bmp,woff,woff2,ttf,otf,eot,mp3,wav,ogg,mp4,webm,wasm,glb,pdf}',
    '!../../../template/node_modules/**',
    '!../../../template/dist/**',
    '!../../../template/package-lock.json',
    '!../../../template/vite.config.*',
    '!../../../template/vitest.config.*',
    '!../../../template/**/*.{test,spec}.*',
    '!../../../template/**/.*',
  ],
  { query: '?raw', import: 'default', eager: true },
);

const rawBinary = import.meta.glob<string>(
  [
    '../../../template/**/*.{png,jpg,jpeg,gif,webp,avif,ico,bmp,woff,woff2,ttf,otf,eot,mp3,wav,ogg,mp4,webm,wasm,glb,pdf}',
    '!../../../template/node_modules/**',
    '!../../../template/dist/**',
  ],
  { query: '?url', import: 'default', eager: true },
);

// Files only the standalone toolchain uses. They're left out of new projects and
// added back when a project is exported.
const rawToolingFiles = import.meta.glob<string>(['../../../template/vite.config.*', '../../../template/.gitignore'], {
  query: '?raw',
  import: 'default',
  eager: true,
});

/** Glob keys come back relative to this file; the rest of the module uses `/template/...`. */
const TEMPLATE_GLOB_DIR = '../../../template';
const fromTemplate = <T>(files: Record<string, T>): Record<string, T> =>
  Object.fromEntries(Object.entries(files).map(([path, value]) => ['/template' + path.slice(TEMPLATE_GLOB_DIR.length), value]));
const text = fromTemplate(rawText);
const binary = fromTemplate(rawBinary);
const toolingFiles = fromTemplate(rawToolingFiles);

const projectPath = (p: string) => p.slice('/template'.length);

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

const templatePkg = () => JSON.parse(text['/template/package.json']) as { scripts?: DepMap; devDependencies?: DepMap };

/**
 * The template's build tooling (vite, its React plugin, typescript, ...): the
 * devDependencies new projects leave out because the editor can't install them.
 */
function toolingDeps(versions: Record<string, string[]>): DepMap {
  const all = templatePkg().devDependencies ?? {};
  const kept = editorDeps(all, versions, false) ?? {};
  return Object.fromEntries(Object.entries(all).filter(([name]) => !(name in kept)));
}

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
  for (const [path, content] of Object.entries(toolingFiles)) {
    const p = projectPath(path);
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

/** `versions` lists the versions the editor can install, by package name. */
export async function starterFiles(name: string, versions: Record<string, string[]>): Promise<Record<string, string | Uint8Array>> {
  const files: Record<string, string | Uint8Array> = {};
  for (const [path, content] of Object.entries(text)) files[projectPath(path)] = content;
  await Promise.all(
    Object.entries(binary).map(async ([path, url]) => {
      files[projectPath(path)] = await fetchBinary(projectPath(path), url);
    }),
  );

  const pkg = JSON.parse(text['/template/package.json']);
  pkg.name = name.toLowerCase().replace(/[^a-z0-9-_.]+/g, '-').replace(/^[-.]+|-+$/g, '') || 'app';
  // The standalone scripts call tools that aren't installed in the editor.
  delete pkg.scripts;
  pkg.dependencies = editorDeps(pkg.dependencies, versions, true);
  pkg.devDependencies = editorDeps(pkg.devDependencies, versions, false);
  files['/package.json'] = JSON.stringify(pkg, null, 2) + '\n';

  const title = name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  files['/index.html'] = text['/template/index.html'].replace(/<title>[^<]*<\/title>/i, () => `<title>${title}</title>`);

  return files;
}
