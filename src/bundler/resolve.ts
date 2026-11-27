// Node/bundler-style module resolution over the in-memory file map.
// Supports relative paths, bare packages, package.json "exports"/"imports" (with conditions
// and "*" patterns), the "browser" field (string and object forms), "module"/"main" and
// index files. Node built-ins resolve to empty modules unless a polyfill is installed.
import { basename, dirname, join } from '../lib/path';

export type FileMap = Map<string, Uint8Array | string>;
export type ResolveResult = { path: string } | { empty: true; reason: string } | null;

const EXTENSIONS = ['.tsx', '.ts', '.jsx', '.js', '.mjs', '.cjs', '.json', '.css'];
const NODE_BUILTINS = new Set(
  'assert async_hooks buffer child_process cluster console constants crypto dgram diagnostics_channel dns domain events fs http http2 https inspector module net os path perf_hooks process punycode querystring readline repl stream string_decoder sys timers tls trace_events tty url util v8 vm wasi worker_threads zlib'.split(
    ' ',
  ),
);

type Conditions = Set<string>;
type ExportsTarget = string | null | ExportsTarget[] | { [k: string]: ExportsTarget };

interface PackageJson {
  name?: string;
  main?: string;
  module?: string;
  browser?: string | Record<string, string | false>;
  exports?: ExportsTarget;
  imports?: Record<string, ExportsTarget>;
}

export function parseBareSpecifier(spec: string): { name: string; subpath: string } {
  const parts = spec.split('/');
  const n = spec.startsWith('@') ? 2 : 1;
  return { name: parts.slice(0, n).join('/'), subpath: parts.length > n ? './' + parts.slice(n).join('/') : '.' };
}

export class Resolver {
  private pkgCache = new Map<string, PackageJson | null>();

  constructor(private files: FileMap, private mode: 'development' | 'production') {}

  /** Call after the file map changes. */
  invalidate() {
    this.pkgCache.clear();
  }

  private readPkg(dir: string): PackageJson | null {
    const key = dir;
    if (this.pkgCache.has(key)) return this.pkgCache.get(key)!;
    const raw = this.files.get(join(dir, 'package.json'));
    let pkg: PackageJson | null = null;
    if (raw !== undefined) {
      try {
        pkg = JSON.parse(typeof raw === 'string' ? raw : new TextDecoder().decode(raw));
      } catch {
        pkg = null;
      }
    }
    this.pkgCache.set(key, pkg);
    return pkg;
  }

  private conditions(kind: string): Conditions {
    const c = new Set(['browser', 'default', this.mode]);
    if (kind === 'require-call' || kind === 'require-resolve') c.add('require');
    else c.add('import').add('module');
    if (kind === 'import-rule' || kind === 'url-token') c.add('style');
    return c;
  }

  resolve(spec: string, importer: string, kind: string): ResolveResult {
    const fromDir = dirname(importer);
    if (spec.startsWith('/') || spec.startsWith('./') || spec.startsWith('../') || spec === '.' || spec === '..') {
      const p = this.resolveFile(spec.startsWith('/') ? spec : join(fromDir, spec));
      return p ? this.applyBrowserMap(p) : null;
    }
    if (spec.startsWith('#')) return this.resolveImports(spec, fromDir, kind);

    // A package's "browser" object can redirect bare imports (e.g. { "fs": false }).
    const ownerDir = this.packageRoot(fromDir);
    const ownerBrowser = ownerDir ? this.readPkg(ownerDir)?.browser : undefined;
    if (ownerBrowser && typeof ownerBrowser === 'object' && spec in ownerBrowser) {
      const to = ownerBrowser[spec];
      if (to === false) return { empty: true, reason: `"${spec}" is disabled by the browser field` };
      if (to.startsWith('.')) {
        const p = this.resolveFile(join(ownerDir!, to));
        return p ? { path: p } : null;
      }
      spec = to;
    }

    const bare = spec.startsWith('node:') ? spec.slice(5) : spec;
    const { name, subpath } = parseBareSpecifier(bare);
    for (let dir = fromDir; ; dir = dirname(dir)) {
      if (!dir.endsWith('/node_modules')) {
        const pkgDir = join(dir, 'node_modules', name);
        if (this.readPkg(pkgDir) || this.files.has(join(pkgDir, 'index.js'))) {
          const r = this.resolvePackage(pkgDir, subpath, kind);
          if (r) return r;
        }
      }
      if (dir === '/') break;
    }
    if (NODE_BUILTINS.has(name)) return { empty: true, reason: `Node built-in "${name}" is not available in the browser` };
    return null;
  }

  /** Directory of the package that contains `dir` (only inside node_modules), or undefined. */
  private packageRoot(dir: string): string | undefined {
    for (let d = dir; d !== '/'; d = dirname(d)) {
      const parent = dirname(d);
      const isPackageDir =
        parent.endsWith('/node_modules') || (basename(parent).startsWith('@') && dirname(parent).endsWith('/node_modules'));
      if (isPackageDir && this.readPkg(d)) return d;
    }
    return undefined;
  }

  private resolvePackage(pkgDir: string, subpath: string, kind: string): ResolveResult {
    const pkg = this.readPkg(pkgDir) ?? {};
    if (pkg.exports !== undefined && pkg.exports !== null) {
      const target = resolveExportsMap(pkg.exports, subpath, this.conditions(kind));
      if (target === null) return null;
      if (target !== undefined) {
        const p = this.resolveFile(join(pkgDir, target), false);
        return p ? this.applyBrowserMap(p) : null;
      }
      // Not exported: fall back to the file, as older bundlers do, but only for deep paths.
      if (subpath === '.') return null;
    }
    if (subpath !== '.') {
      const p = this.resolveFile(join(pkgDir, subpath));
      return p ? this.applyBrowserMap(p) : null;
    }
    const entries = [typeof pkg.browser === 'string' ? pkg.browser : undefined, pkg.module, pkg.main, 'index'];
    for (const e of entries) {
      if (!e) continue;
      const p = this.resolveFile(join(pkgDir, e));
      if (p) return this.applyBrowserMap(p);
    }
    return null;
  }

  private resolveImports(spec: string, fromDir: string, kind: string): ResolveResult {
    for (let d = fromDir; ; d = dirname(d)) {
      const pkg = this.readPkg(d);
      if (pkg) {
        if (!pkg.imports) return null;
        const target = resolveExportsMap(pkg.imports as ExportsTarget, spec, this.conditions(kind), true);
        if (!target) return null;
        if (target.startsWith('./')) {
          const p = this.resolveFile(join(d, target));
          return p ? this.applyBrowserMap(p) : null;
        }
        return this.resolve(target, join(d, 'package.json'), kind);
      }
      if (d === '/') return null;
    }
  }

  /** Applies a package's browser-field object mapping to a resolved file. */
  private applyBrowserMap(file: string): ResolveResult {
    const root = this.packageRoot(dirname(file));
    if (!root) return { path: file };
    const browser = this.readPkg(root)?.browser;
    if (!browser || typeof browser !== 'object') return { path: file };
    const rel = '.' + file.slice(root.length);
    for (const key of [rel, rel.replace(/\.(js|mjs|cjs|json)$/, '')]) {
      if (key in browser) {
        const to = browser[key];
        if (to === false) return { empty: true, reason: `${rel} is disabled by the browser field` };
        const p = this.resolveFile(join(root, to));
        if (p) return { path: p };
      }
    }
    return { path: file };
  }

  /** Exact file, then with extensions, then as a directory. */
  resolveFile(p: string, tryExtensions = true): string | null {
    const isFile = (f: string) => this.files.has(f);
    if (isFile(p)) return p;
    if (!tryExtensions) return null;
    for (const ext of EXTENSIONS) if (isFile(p + ext)) return p + ext;
    // TypeScript-style "./foo.js" that actually points at foo.ts/foo.tsx
    const m = /\.(m|c)?jsx?$/.exec(p);
    if (m) {
      const base = p.slice(0, -m[0].length);
      for (const ext of ['.ts', '.tsx', '.mts', '.cts']) if (isFile(base + ext)) return base + ext;
    }
    const pkg = p.includes('/node_modules/') ? this.readPkg(p) : null;
    if (pkg) {
      for (const e of [typeof pkg.browser === 'string' ? pkg.browser : undefined, pkg.module, pkg.main]) {
        const r = e && this.resolveFile(join(p, e));
        if (r) return r;
      }
    }
    for (const ext of EXTENSIONS) if (isFile(p + '/index' + ext)) return p + '/index' + ext;
    return null;
  }
}

/**
 * Resolves a package.json "exports" (or "imports") map.
 * Returns the target path, `null` if explicitly blocked, or `undefined` if the subpath isn't listed.
 */
export function resolveExportsMap(
  exportsField: ExportsTarget,
  subpath: string,
  conditions: Conditions,
  isImports = false,
): string | null | undefined {
  let map: Record<string, ExportsTarget>;
  if (typeof exportsField === 'string' || Array.isArray(exportsField) || exportsField === null) map = { '.': exportsField };
  else if (!isImports && !Object.keys(exportsField).some((k) => k.startsWith('.'))) map = { '.': exportsField };
  else map = exportsField;

  if (Object.prototype.hasOwnProperty.call(map, subpath) && !subpath.includes('*')) return resolveTarget(map[subpath], '', conditions);

  let bestKey = '';
  let bestStar = '';
  for (const key of Object.keys(map)) {
    const star = key.indexOf('*');
    if (star !== -1) {
      const pre = key.slice(0, star);
      const post = key.slice(star + 1);
      if (subpath.startsWith(pre) && subpath.endsWith(post) && subpath.length >= key.length - 1 && pre.length > bestKey.indexOf('*')) {
        bestKey = key;
        bestStar = subpath.slice(pre.length, subpath.length - post.length);
      }
    } else if (key.endsWith('/') && subpath.startsWith(key) && key.length > bestKey.length && !bestKey.includes('*')) {
      bestKey = key;
      bestStar = subpath.slice(key.length);
    }
  }
  if (!bestKey) return undefined;
  if (bestKey.includes('*')) return resolveTarget(map[bestKey], bestStar, conditions);
  const t = resolveTarget(map[bestKey], '', conditions);
  return typeof t === 'string' ? t + bestStar : t;
}

function resolveTarget(target: ExportsTarget, star: string, conditions: Conditions): string | null | undefined {
  if (target === null) return null;
  if (typeof target === 'string') return target.split('*').join(star);
  if (Array.isArray(target)) {
    for (const t of target) {
      const r = resolveTarget(t, star, conditions);
      if (r !== undefined) return r;
    }
    return undefined;
  }
  for (const [cond, t] of Object.entries(target)) {
    if (cond === 'default' || conditions.has(cond)) {
      const r = resolveTarget(t, star, conditions);
      if (r !== undefined) return r;
    }
  }
  return undefined;
}
