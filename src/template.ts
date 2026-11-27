// Starter project for new workspaces, taken from the standalone project in /template.
// That folder is a normal Vite React-TS app (`cd template && npm install && npm run
// dev`). Its files are built into the editor.
//
// The in-browser copy leaves out what only the standalone toolchain uses: tests,
// vite.config.*, dotfiles, the lockfile, and dependencies the editor's registry
// can't install (vite, ...).
//
// Text files are embedded in the editor's JS. Binary files (images, fonts, ...) are
// emitted as separate assets and fetched from the editor's own server when a project
// is created, so they don't weigh down the editor's bundle.
// Vite needs the glob patterns written out literally, so the lists are repeated.
import semver from 'semver';

const text = import.meta.glob<string>(
  [
    '/template/**/*',
    '!/template/**/*.{png,jpg,jpeg,gif,webp,avif,ico,bmp,woff,woff2,ttf,otf,eot,mp3,wav,ogg,mp4,webm,wasm,glb,pdf}',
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

const binary = import.meta.glob<string>(
  [
    '/template/**/*.{png,jpg,jpeg,gif,webp,avif,ico,bmp,woff,woff2,ttf,otf,eot,mp3,wav,ogg,mp4,webm,wasm,glb,pdf}',
    '!/template/node_modules/**',
    '!/template/dist/**',
  ],
  { query: '?url', import: 'default', eager: true },
);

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
