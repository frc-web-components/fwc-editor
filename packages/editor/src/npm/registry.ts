// Package sources, in priority order:
//   1. bundled  - registry/index.json + tarballs shipped with the static site (built by scripts/build-registry.mjs)
//   2. imported - .tgz files the user imported, kept in IndexedDB
//   3. online   - registry.npmjs.org; off by default, used only when the user turns it on
import semver from 'semver';
import { storage } from '../lib/storage';
import { readTarballManifest } from './tar';
import type { Packument, RegistrySource, SourceId, VersionMeta } from './types';

const ONLINE_REGISTRY = 'https://registry.npmjs.org';
const tarballKey = (m: { name: string; version: string }) => `${m.name}@${m.version}`;
/**
 * Where a downloaded tarball is cached. The key includes the integrity because a version's
 * contents can change: a local package such as @frc-web-components/react is packed into the bundled
 * registry again, under the same version, each time the registry is rebuilt. Imported
 * tarballs have no integrity and are kept under the plain "name@version".
 */
const cacheKey = (m: { name: string; version: string; integrity?: string }) =>
  m.integrity ? `${tarballKey(m)} ${m.integrity}` : tarballKey(m);

async function fetchWithTimeout(url: string, init: RequestInit = {}, ms = 8000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(t);
  }
}

const RETRY_DELAYS_MS = [500, 2000, 5000];
const retryableStatus = (s: number) => s === 408 || s === 429 || s >= 500;

class HttpError extends Error {
  constructor(public status: number) {
    super(`HTTP ${status}`);
  }
}

/**
 * Downloads `url` and reads it with `read`, retrying network errors, timeouts and
 * transient statuses (408, 429, 5xx). A first install downloads hundreds of files, so a
 * single dropped request shouldn't fail it. Other statuses throw an HttpError at once.
 */
async function fetchRetry<T>(url: string | URL, read: (r: Response) => Promise<T>, init: RequestInit = {}, timeoutMs = 120000): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetchWithTimeout(String(url), init, timeoutMs);
      if (!res.ok) throw new HttpError(res.status);
      return await read(res);
    } catch (e) {
      const retryable = !(e instanceof HttpError) || retryableStatus(e.status);
      if (!retryable || attempt >= RETRY_DELAYS_MS.length) throw e;
    }
    await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
  }
}

const readBytes = async (r: Response) => new Uint8Array(await r.arrayBuffer());
const errorText = (e: unknown) => (e instanceof Error ? e.message : String(e));

// Rebuilding the registry can change index.json and a tarball without renaming it (a local
// package packed again under the same version), so check with the server instead of
// trusting the browser's HTTP cache.
const REVALIDATE: RequestInit = { cache: 'no-cache' };

class BundledSource implements RegistrySource {
  id = 'bundled' as const;
  private index?: Promise<Record<string, Packument>>;

  private load() {
    return (this.index ??= fetchRetry(new URL('registry/index.json', document.baseURI), (r) => r.json(), REVALIDATE)
      .then((j: { packages?: Record<string, Packument> }) => j.packages ?? {})
      .catch((e): Record<string, Packument> => {
        console.warn('[registry] bundled registry unavailable', e);
        // A site built without a registry has none; otherwise try again next time.
        if (!(e instanceof HttpError && e.status === 404)) this.index = undefined;
        return {};
      }));
  }

  async getPackument(name: string) {
    return (await this.load())[name] ?? null;
  }

  async getTarball(meta: VersionMeta) {
    if (!meta.file) throw new Error(`${tarballKey(meta)} has no bundled tarball`);
    try {
      return await fetchRetry(new URL('registry/' + meta.file, document.baseURI), readBytes, REVALIDATE);
    } catch (e) {
      throw new Error(`Could not download ${tarballKey(meta)} from the bundled registry (${errorText(e)})`);
    }
  }

  async list() {
    return Object.values(await this.load());
  }
}

class ImportedSource implements RegistrySource {
  id = 'imported' as const;
  async getPackument(name: string) {
    return (await storage.getImported(name)) ?? null;
  }
  async getTarball(meta: VersionMeta) {
    const data = await storage.getTarball(tarballKey(meta));
    if (!data) throw new Error(`Imported tarball for ${tarballKey(meta)} is missing; import it again`);
    return data;
  }
  list() {
    return storage.listImported();
  }
}

interface NpmAbbrevPackument {
  name: string;
  'dist-tags': Record<string, string>;
  versions: Record<string, VersionMeta & { dist: { tarball: string; integrity?: string; shasum?: string } }>;
}

class OnlineSource implements RegistrySource {
  id = 'online' as const;
  private cache = new Map<string, Promise<Packument | null>>();

  getPackument(name: string) {
    if (!this.cache.has(name)) {
      const p = fetchWithTimeout(`${ONLINE_REGISTRY}/${name.replace('/', '%2f')}`, {
        headers: { accept: 'application/vnd.npm.install-v1+json' },
      })
        .then(async (r) => {
          if (r.status === 404) return null;
          if (!r.ok) throw new Error(`npm registry returned ${r.status}`);
          const j = (await r.json()) as NpmAbbrevPackument;
          const versions: Record<string, VersionMeta> = {};
          for (const [v, m] of Object.entries(j.versions)) {
            versions[v] = {
              name: j.name, version: v,
              dependencies: m.dependencies, optionalDependencies: m.optionalDependencies,
              peerDependencies: m.peerDependencies, peerDependenciesMeta: m.peerDependenciesMeta,
              os: m.os, cpu: m.cpu,
              integrity: m.dist.integrity, shasum: m.dist.shasum, tarball: m.dist.tarball,
            };
          }
          return { name: j.name, distTags: j['dist-tags'], versions };
        })
        .catch((e) => {
          this.cache.delete(name);
          throw new Error(`Online registry unreachable (${e instanceof Error ? e.message : e})`);
        });
      this.cache.set(name, p);
    }
    return this.cache.get(name)!;
  }

  async getTarball(meta: VersionMeta) {
    if (!meta.tarball) throw new Error(`No tarball URL for ${tarballKey(meta)}`);
    try {
      return await fetchRetry(meta.tarball, readBytes);
    } catch (e) {
      throw new Error(`Download failed for ${tarballKey(meta)} (${errorText(e)})`);
    }
  }

  async list() {
    return [];
  }

  async search(text: string): Promise<{ name: string; version: string; description?: string }[]> {
    const r = await fetchWithTimeout(`${ONLINE_REGISTRY}/-/v1/search?size=20&text=${encodeURIComponent(text)}`);
    if (!r.ok) throw new Error(`npm search returned ${r.status}`);
    const j = (await r.json()) as { objects: { package: { name: string; version: string; description?: string } }[] };
    return j.objects.map((o) => o.package);
  }
}

export interface AvailablePackage {
  name: string;
  description?: string;
  latest: string;
  versions: string[];
  sources: SourceId[];
}

export class Registry {
  private bundled = new BundledSource();
  private imported = new ImportedSource();
  private online = new OnlineSource();
  /** "name@version" -> source that provides its tarball */
  private origin = new Map<string, RegistrySource>();

  constructor(public allowOnline: () => boolean) {}

  private sources(): RegistrySource[] {
    return this.allowOnline() ? [this.bundled, this.imported, this.online] : [this.bundled, this.imported];
  }

  /**
   * The bundled registry's metadata for one version, if it has it. Reads only the bundled
   * index, which is local, so checking a whole lockfile costs no network requests.
   */
  async bundledVersion(name: string, version: string): Promise<VersionMeta | undefined> {
    return (await this.bundled.getPackument(name))?.versions[version];
  }

  /**
   * Whether the bundled registry has the package but no longer this version, and no
   * imported tarball provides it: the registry was rebuilt with a newer build, as
   * happens to local packages such as @frc-web-components/react. Reads only local
   * sources, so it costs no network requests.
   */
  async droppedFromBundle(name: string, version: string): Promise<boolean> {
    const bundled = await this.bundled.getPackument(name);
    if (!bundled || bundled.versions[version]) return false;
    return !(await this.imported.getPackument(name))?.versions[version];
  }

  /** Merges every source's versions; the earlier source wins when a version appears twice. */
  async getPackument(name: string): Promise<Packument | null> {
    let merged: Packument | null = null;
    let onlineError: unknown;
    for (const src of this.sources()) {
      let p: Packument | null = null;
      try {
        p = await src.getPackument(name);
      } catch (e) {
        onlineError = e;
      }
      if (!p) continue;
      merged ??= { name, description: p.description, distTags: {}, versions: {} };
      for (const [v, meta] of Object.entries(p.versions)) {
        if (merged.versions[v]) continue;
        merged.versions[v] = meta;
        this.origin.set(`${name}@${v}`, src);
      }
      merged.description ??= p.description;
      const latest = p.distTags.latest;
      if (latest && (!merged.distTags.latest || semver.gt(latest, merged.distTags.latest))) merged.distTags.latest = latest;
    }
    if (!merged && onlineError) throw onlineError;
    return merged;
  }

  /** Returns tarball bytes from the IndexedDB cache, downloading from the source on a miss. */
  async getTarball(meta: VersionMeta): Promise<Uint8Array> {
    const cached = await storage.getTarball(cacheKey(meta));
    if (cached) return cached;
    // Lockfile entries carry only name/version/resolved/integrity; the source needs its own
    // metadata (e.g. the bundled tarball path), so always go through the packument.
    const key = tarballKey(meta);
    const full = (await this.getPackument(meta.name))?.versions[meta.version];
    const src = this.origin.get(key);
    if (!full || !src) {
      throw new Error(`${key} is not available offline. Import its .tgz, add it to the bundled registry, or turn on the online registry.`);
    }
    // A lockfile written before the package was packed again names the old integrity.
    // Use the tarball the source has now.
    if (full.integrity !== meta.integrity) {
      const current = await storage.getTarball(cacheKey(full));
      if (current) return current;
    }
    const data = await src.getTarball(full);
    await storage.putTarball(cacheKey(full), data);
    // Before the key included the integrity, downloads were cached under "name@version".
    // Drop that copy, unless it's the user's own import of this version.
    if (src !== this.imported && cacheKey(full) !== key && !(await storage.getImported(meta.name))?.versions[meta.version]) {
      await storage.deleteTarball(key);
    }
    return data;
  }

  /** Packages available offline (bundled and imported), for the package browser. */
  async listAvailable(): Promise<AvailablePackage[]> {
    const byName = new Map<string, AvailablePackage>();
    for (const src of [this.bundled, this.imported]) {
      for (const p of await src.list()) {
        const entry = byName.get(p.name) ?? { name: p.name, description: p.description, latest: '0.0.0', versions: [], sources: [] };
        entry.sources.push(src.id);
        for (const v of Object.keys(p.versions)) if (!entry.versions.includes(v)) entry.versions.push(v);
        entry.versions = semver.rsort(entry.versions);
        entry.latest = entry.versions[0];
        byName.set(p.name, entry);
      }
    }
    return [...byName.values()].sort((a, b) => a.name.localeCompare(b.name));
  }

  searchOnline(text: string) {
    return this.online.search(text);
  }

  /** Imports a .tgz from disk so it can be installed offline. Returns "name@version". */
  async importTarball(data: Uint8Array): Promise<string> {
    const pkg = readTarballManifest(data) as Partial<VersionMeta> & { description?: string };
    if (typeof pkg.name !== 'string' || typeof pkg.version !== 'string' || !semver.valid(pkg.version)) {
      throw new Error('Tarball package.json has no valid name/version');
    }
    const meta: VersionMeta = {
      name: pkg.name, version: pkg.version,
      dependencies: pkg.dependencies, optionalDependencies: pkg.optionalDependencies,
      peerDependencies: pkg.peerDependencies, peerDependenciesMeta: pkg.peerDependenciesMeta,
      os: pkg.os, cpu: pkg.cpu,
      tarball: `${ONLINE_REGISTRY}/${pkg.name}/-/${pkg.name.split('/').pop()}-${pkg.version}.tgz`,
    };
    const existing = (await storage.getImported(pkg.name)) ?? { name: pkg.name, distTags: {}, versions: {} };
    existing.versions[pkg.version] = meta;
    existing.description = pkg.description ?? existing.description;
    existing.distTags.latest = semver.rsort(Object.keys(existing.versions))[0];
    await storage.putTarball(tarballKey(meta), data);
    await storage.putImported(existing);
    this.origin.set(tarballKey(meta), this.imported);
    return tarballKey(meta);
  }
}
