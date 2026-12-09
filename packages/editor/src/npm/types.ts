export type DepMap = Record<string, string>;

/** One published version, trimmed to what installing needs. */
export interface VersionMeta {
  name: string;
  version: string;
  dependencies?: DepMap;
  optionalDependencies?: DepMap;
  peerDependencies?: DepMap;
  peerDependenciesMeta?: Record<string, { optional?: boolean }>;
  os?: string[];
  cpu?: string[];
  integrity?: string;
  shasum?: string;
  /** Original registry tarball URL; written to the lockfile so real npm can use it. */
  tarball?: string;
  /** Bundled registry only: tarball path relative to registry/. */
  file?: string;
  size?: number;
}

export interface Packument {
  name: string;
  description?: string;
  distTags: Record<string, string>;
  versions: Record<string, VersionMeta>;
}

export type SourceId = 'bundled' | 'imported' | 'online';

export interface RegistrySource {
  id: SourceId;
  getPackument(name: string): Promise<Packument | null>;
  getTarball(meta: VersionMeta): Promise<Uint8Array>;
  /** Packages this source can list without a search query (offline sources). */
  list(): Promise<Packument[]>;
}

export interface PackageJson {
  name?: string;
  version?: string;
  dependencies?: DepMap;
  devDependencies?: DepMap;
  [key: string]: unknown;
}

/** npm lockfile v3 entry (the subset we write). */
export interface LockEntry {
  name?: string;
  version: string;
  resolved?: string;
  integrity?: string;
  dependencies?: DepMap;
  optionalDependencies?: DepMap;
  peerDependencies?: DepMap;
  dev?: boolean;
  optional?: boolean;
  peer?: boolean;
}

export interface Lockfile {
  name: string;
  version?: string;
  lockfileVersion: 3;
  requires: true;
  /** "" is the root project; other keys are install locations like "node_modules/react". */
  packages: Record<string, LockEntry | (PackageJson & { version?: string })>;
}
