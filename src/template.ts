// Starter project for new workspaces, taken from the standalone project in /template.
// That folder is a normal Vite React-TS app with its own tests: `cd template && npm
// install && npm test`. Its files are embedded into the editor at build time.
//
// The in-browser copy leaves out what only the standalone toolchain uses: tests,
// vite.config.*, dotfiles, the lockfile, and dependencies the editor's registry
// can't install (vite, vitest, ...). Text files only: binary files would be mangled.
import semver from 'semver';

const raw = import.meta.glob<string>(
  [
    '/template/**/*',
    '!/template/node_modules/**',
    '!/template/dist/**',
    '!/template/package-lock.json',
    '!/template/vite.config.*',
    '!/template/vitest.config.*',
    '!/template/**/*.{test,spec}.*',
    '!/template/**/.*',
  ],
  { query: '?raw', import: 'default', eager: true },
);

const TEMPLATE_FILES: Record<string, string> = Object.fromEntries(
  Object.entries(raw).map(([path, content]) => [path.slice('/template'.length), content]),
);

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

/** `versions` lists the versions the editor can install, by package name. */
export function starterFiles(name: string, versions: Record<string, string[]>): Record<string, string> {
  const files = { ...TEMPLATE_FILES };

  const pkg = JSON.parse(files['/package.json']);
  pkg.name = name.toLowerCase().replace(/[^a-z0-9-_.]+/g, '-').replace(/^[-.]+|-+$/g, '') || 'app';
  // The standalone scripts call tools that aren't installed in the editor.
  delete pkg.scripts;
  pkg.dependencies = editorDeps(pkg.dependencies, versions, true);
  pkg.devDependencies = editorDeps(pkg.devDependencies, versions, false);
  files['/package.json'] = JSON.stringify(pkg, null, 2) + '\n';

  const title = name.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  files['/index.html'] = files['/index.html'].replace(/<title>[^<]*<\/title>/i, () => `<title>${title}</title>`);

  return files;
}
