// Dependency resolution and extraction: a small subset of npm that runs entirely in the browser.
//
// The layout is npm-style hoisting. Each package goes in the top-level node_modules
// unless a different version of it is already visible from the package that needs it.
// In that case it nests under that package. Required peer dependencies are installed
// like regular dependencies; optional peers are only used if something else installs
// them. Install scripts never run.
import semver from 'semver';
import { untgz } from './tar';
import type { Registry } from './registry';
import type { DepMap, LockEntry, Lockfile, PackageJson, VersionMeta } from './types';

export type Progress = (message: string) => void;

interface Node {
  name: string;
  meta: VersionMeta;
}

/** Parent install location: "node_modules/a/node_modules/b" -> "node_modules/a"; "node_modules/a" -> "". */
function parentLocation(loc: string): string {
  const i = loc.lastIndexOf('node_modules/');
  return i <= 0 ? '' : loc.slice(0, i - 1);
}

/** Finds `name` the way Node's resolver would when starting from install location `from`. */
function findVisible<T>(tree: Map<string, T>, from: string, name: string): [string, T] | undefined {
  let dir = from;
  for (;;) {
    const loc = (dir ? dir + '/' : '') + 'node_modules/' + name;
    const hit = tree.get(loc);
    if (hit) return [loc, hit];
    if (!dir) return undefined;
    dir = parentLocation(dir);
  }
}

/** "npm:pkg@range" installs pkg under another name. Returns the package and range to resolve. */
function parseAlias(name: string, range: string): { pkgName: string; range: string } {
  if (!range.startsWith('npm:')) return { pkgName: name, range };
  const spec = range.slice(4);
  const at = spec.indexOf('@', 1);
  return at === -1 ? { pkgName: spec, range: '*' } : { pkgName: spec.slice(0, at), range: spec.slice(at + 1) || '*' };
}

function assertSupportedRange(name: string, range: string) {
  if (/^(npm:|git(\+\w+)?:|github:|https?:|file:|link:|workspace:)/.test(range) || range.includes('/')) {
    throw new Error(`${name}@${range}: only registry versions and ranges are supported`);
  }
}

function pickVersion(pack: { distTags: Record<string, string>; versions: Record<string, unknown> }, range: string, preferred?: Set<string>) {
  const r = range.trim() || '*';
  if (pack.distTags[r] && pack.versions[pack.distTags[r]]) return pack.distTags[r];
  const candidates = Object.keys(pack.versions).filter((v) => semver.valid(v));
  const pref = preferred && semver.maxSatisfying([...preferred].filter((v) => candidates.includes(v)), r);
  if (pref) return pref;
  const latest = pack.distTags.latest;
  if (latest && candidates.includes(latest) && semver.satisfies(latest, r)) return latest;
  return semver.maxSatisfying(candidates, r);
}

const rootDeps = (pkg: PackageJson): DepMap => ({ ...(pkg.devDependencies ?? {}), ...(pkg.dependencies ?? {}) });

/**
 * package.json without the devDependencies named in `skip`: build tools such as vite,
 * which a project on disk lists for `npm run dev` but the editor can't install.
 */
export function withoutDevDeps(pkg: PackageJson, skip: Iterable<string>): PackageJson {
  const names = new Set(skip);
  if (!pkg.devDependencies || !Object.keys(pkg.devDependencies).some((n) => names.has(n))) return pkg;
  return { ...pkg, devDependencies: Object.fromEntries(Object.entries(pkg.devDependencies).filter(([n]) => !names.has(n))) };
}

/**
 * The lockfile with only the packages that `pkg`'s dependencies need. A lockfile npm
 * wrote also has the build tools withoutDevDeps leaves out, and everything they need.
 */
export function reachableLock(lock: Lockfile, pkg: PackageJson): Lockfile {
  const tree = new Map(Object.entries(lock.packages).filter(([loc]) => loc));
  const keep = new Set<string>(['']);
  const queue: [from: string, name: string][] = Object.keys(rootDeps(pkg)).map((name) => ['', name]);
  while (queue.length) {
    const [from, name] = queue.shift()!;
    const hit = findVisible(tree, from, name);
    if (!hit || keep.has(hit[0])) continue;
    keep.add(hit[0]);
    const e = hit[1] as LockEntry;
    for (const dep of Object.keys({ ...e.dependencies, ...e.optionalDependencies, ...e.peerDependencies })) queue.push([hit[0], dep]);
  }
  if (keep.size === Object.keys(lock.packages).length) return lock;
  return { ...lock, packages: Object.fromEntries(Object.entries(lock.packages).filter(([loc]) => keep.has(loc))) };
}

/** True when the lockfile was produced from exactly these package.json dependencies. */
export function lockMatches(pkg: PackageJson, lock: Lockfile | undefined, skip: Iterable<string> = []): boolean {
  if (!lock?.packages?.['']) return false;
  const root = withoutDevDeps(lock.packages[''] as PackageJson, skip);
  const same = (a: DepMap = {}, b: DepMap = {}) =>
    Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([k, v]) => b[k] === v);
  return same(pkg.dependencies, root.dependencies) && same(pkg.devDependencies, root.devDependencies);
}

/**
 * Whether the bundled registry has a different build of a version the lockfile names, or
 * no longer has that version. A local package such as @frc-web-components/react is
 * packed into the registry again each time the registry is rebuilt: under the same
 * version, its integrity and dependencies can change; under a new version, the old one
 * is gone, and the project would otherwise keep running the old build from the cache.
 */
export async function lockIsStale(lock: Lockfile | undefined, registry: Registry): Promise<boolean> {
  for (const [loc, entry] of Object.entries(lock?.packages ?? {})) {
    if (!loc) continue;
    const { name: entryName, version, integrity } = entry as LockEntry;
    const name = entryName ?? loc.slice(loc.lastIndexOf('node_modules/') + 13);
    const current = await registry.bundledVersion(name, version);
    if (current?.integrity && integrity && current.integrity !== integrity) return true;
    if (!current && (await registry.droppedFromBundle(name, version))) return true;
  }
  return false;
}

export async function resolveTree(
  pkg: PackageJson,
  registry: Registry,
  previous: Lockfile | undefined,
  progress: Progress,
): Promise<{ lock: Lockfile; warnings: string[] }> {
  const warnings: string[] = [];
  const preferred = new Map<string, Set<string>>();
  for (const [loc, e] of Object.entries(previous?.packages ?? {})) {
    if (!loc) continue;
    const name = loc.slice(loc.lastIndexOf('node_modules/') + 13);
    if (!preferred.has(name)) preferred.set(name, new Set());
    preferred.get(name)!.add((e as LockEntry).version);
  }

  const tree = new Map<string, Node>();
  type Job = { name: string; range: string; from: string; optional: boolean; via: string };
  const queue: Job[] = Object.entries(rootDeps(pkg)).map(([name, range]) => ({ name, range, from: '', optional: false, via: 'package.json' }));
  const missing: string[] = [];

  while (queue.length) {
    const job = queue.shift()!;
    const { pkgName, range } = parseAlias(job.name, job.range);
    assertSupportedRange(job.name, range);
    const visible = findVisible(tree, job.from, job.name);
    if (visible && visible[1].meta.name === pkgName && semver.satisfies(visible[1].meta.version, range, { includePrerelease: true })) {
      continue;
    }

    progress(`Resolving ${job.name}@${job.range}`);
    const pack = await registry.getPackument(pkgName);
    const version = pack && pickVersion(pack, range, preferred.get(job.name));
    if (!pack || !version) {
      if (job.optional) continue;
      const have = pack ? Object.keys(pack.versions).join(', ') : 'none';
      missing.push(`${job.name}@${job.range} (needed by ${job.via}; available offline: ${have})`);
      continue;
    }
    const meta = pack.versions[version];
    if (job.optional && (meta.os || meta.cpu)) continue;

    let loc: string;
    if (!visible) loc = 'node_modules/' + job.name;
    else if (job.from) loc = job.from + '/node_modules/' + job.name;
    else {
      warnings.push(`Conflicting versions of ${job.name}: kept ${visible[1].meta.version}, ${job.via} wants ${job.range}`);
      continue;
    }
    tree.set(loc, { name: job.name, meta });

    const via = `${job.name}@${version}`;
    for (const [d, r] of Object.entries(meta.dependencies ?? {})) queue.push({ name: d, range: r, from: loc, optional: false, via });
    for (const [d, r] of Object.entries(meta.optionalDependencies ?? {})) queue.push({ name: d, range: r, from: loc, optional: true, via });
    for (const [d, r] of Object.entries(meta.peerDependencies ?? {})) {
      if (meta.peerDependenciesMeta?.[d]?.optional) continue;
      // Peers must be visible from the package's parent so they are shared, not nested.
      queue.push({ name: d, range: r, from: parentLocation(loc), optional: false, via: via + ' (peer)' });
    }
  }

  if (missing.length) {
    throw new Error(
      `Some packages are not available offline:\n  ${missing.join('\n  ')}\n` +
        `Add them to registry.config.json and rebuild the registry, import their .tgz files, or turn on the online registry.`,
    );
  }

  // Mark packages only reachable from devDependencies, as npm does.
  const prod = new Set<string>();
  const walk = (from: string, deps: DepMap = {}) => {
    for (const name of Object.keys(deps)) {
      const hit = findVisible(tree, from, name);
      if (!hit || prod.has(hit[0])) continue;
      prod.add(hit[0]);
      walk(hit[0], { ...hit[1].meta.dependencies, ...hit[1].meta.optionalDependencies, ...hit[1].meta.peerDependencies });
    }
  };
  walk('', pkg.dependencies);

  const lock: Lockfile = {
    name: pkg.name ?? 'project',
    version: pkg.version,
    lockfileVersion: 3,
    requires: true,
    packages: {
      '': { name: pkg.name, version: pkg.version, dependencies: pkg.dependencies, devDependencies: pkg.devDependencies },
    },
  };
  for (const loc of [...tree.keys()].sort()) {
    const { meta } = tree.get(loc)!;
    const entry: LockEntry = {
      version: meta.version,
      resolved: meta.tarball,
      integrity: meta.integrity,
      dependencies: meta.dependencies,
      optionalDependencies: meta.optionalDependencies,
      peerDependencies: meta.peerDependencies,
    };
    if (loc.slice(loc.lastIndexOf('node_modules/') + 13) !== meta.name) entry.name = meta.name;
    if (!prod.has(loc)) entry.dev = true;
    lock.packages[loc] = JSON.parse(JSON.stringify(entry));
  }
  return { lock, warnings };
}

/** Builds the node_modules file map ("/node_modules/...") from a lockfile. */
export async function extractTree(lock: Lockfile, registry: Registry, progress: Progress): Promise<Map<string, Uint8Array>> {
  const files = new Map<string, Uint8Array>();
  const entries = Object.entries(lock.packages).filter(([loc]) => loc) as [string, LockEntry][];
  // Download a few tarballs at a time: a first install fetches hundreds of them.
  const CONCURRENCY = 6;
  let next = 0;
  let done = 0;
  let failed = false;
  const worker = async () => {
    while (!failed && next < entries.length) {
      const [loc, entry] = entries[next++];
      const name = entry.name ?? loc.slice(loc.lastIndexOf('node_modules/') + 13);
      try {
        const tgz = await registry.getTarball({ name, version: entry.version, tarball: entry.resolved, integrity: entry.integrity });
        for (const f of untgz(tgz)) files.set(`/${loc}/${f.path}`, f.data);
      } catch (e) {
        failed = true; // stop the other workers; the downloads so far stay cached for a retry
        throw e;
      }
      progress(`Extracted ${name}@${entry.version} (${++done}/${entries.length})`);
      await new Promise((r) => setTimeout(r)); // keep the UI responsive
    }
  };
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, entries.length) }, worker));
  return files;
}

/** Installed top-level versions, e.g. { react: "19.2.0" }. */
export function installedVersions(lock: Lockfile | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [loc, e] of Object.entries(lock?.packages ?? {})) {
    if (!loc.startsWith('node_modules/') || loc.indexOf('/node_modules/') !== -1) continue;
    out[loc.slice(13)] = (e as LockEntry).version;
  }
  return out;
}
