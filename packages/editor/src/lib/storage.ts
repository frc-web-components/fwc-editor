// Persistence in IndexedDB. OPFS needs a secure context, so it isn't available on plain HTTP.
// Everything is wrapped in try/catch: storage can be blocked (private mode, policy).
import { createStore, get, set, del, entries, type UseStore } from 'idb-keyval';
import type { Packument } from '../npm/types';
import type { ProjectSummary } from '../host';

export type FileContent = string | Uint8Array;

export interface ProjectRecord {
  id: string;
  name: string;
  updatedAt: number;
  /** Source files only (never node_modules); keys are absolute VFS paths. */
  files: Record<string, FileContent>;
}

let projectsDb: UseStore | undefined;
let tarballsDb: UseStore | undefined;
let importedDb: UseStore | undefined;
// idb-keyval allows one object store per database, so each store gets its own database.
const projects = () => (projectsDb ??= createStore('fwc-projects', 'projects'));
const tarballs = () => (tarballsDb ??= createStore('fwc-tarballs', 'tarballs'));
const imported = () => (importedDb ??= createStore('fwc-imported', 'packuments'));

async function safe<T>(fn: () => Promise<T>, fallback: T): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    console.warn('[storage]', e);
    return fallback;
  }
}

export const storage = {
  async listProjects(): Promise<ProjectSummary[]> {
    const all = await safe(() => entries<string, ProjectRecord>(projects()), []);
    return all
      .map(([, p]) => ({ id: p.id, name: p.name, updatedAt: p.updatedAt }))
      .sort((a, b) => b.updatedAt - a.updatedAt);
  },
  loadProject: (id: string) => safe(() => get<ProjectRecord>(id, projects()), undefined),
  saveProject: (p: ProjectRecord) => safe(() => set(p.id, p, projects()), undefined),
  deleteProject: (id: string) => safe(() => del(id, projects()), undefined),

  /**
   * Tarballs shared by all projects: downloads keyed by "name@version integrity", and
   * imported .tgz files by "name@version".
   */
  getTarball: (key: string) => safe(() => get<Uint8Array>(key, tarballs()), undefined),
  putTarball: (key: string, data: Uint8Array) => safe(() => set(key, data, tarballs()), undefined),
  deleteTarball: (key: string) => safe(() => del(key, tarballs()), undefined),

  /** Packuments for packages the user imported from .tgz files. */
  listImported: () => safe(() => entries<string, Packument>(imported()).then((e) => e.map(([, p]) => p)), []),
  getImported: (name: string) => safe(() => get<Packument>(name, imported()), undefined),
  putImported: (p: Packument) => safe(() => set(p.name, p, imported()), undefined),
  deleteImported: (name: string) => safe(() => del(name, imported()), undefined),
};

/** Per-browser UI preferences; failures are ignored. */
export const prefs = {
  get<T>(key: string, fallback: T): T {
    try {
      const v = localStorage.getItem('fwc:' + key);
      return v === null ? fallback : (JSON.parse(v) as T);
    } catch {
      return fallback;
    }
  },
  set(key: string, value: unknown) {
    try {
      localStorage.setItem('fwc:' + key, JSON.stringify(value));
    } catch {}
  },
  /**
   * Moves a project's preferences to its new id, after renaming its folder: the keys
   * "<kind>:<id>" and "<kind>:<id>:<more>", such as "tabs:<id>" and "bindings:<id>:<file>".
   */
  moveProject(from: string, to: string) {
    try {
      for (const key of Object.keys(localStorage)) {
        const m = /^fwc:([^:]+):/.exec(key);
        if (!m) continue;
        const rest = key.slice(m[0].length);
        if (rest !== from && !rest.startsWith(from + ':')) continue;
        localStorage.setItem(`fwc:${m[1]}:${to}${rest.slice(from.length)}`, localStorage.getItem(key)!);
        localStorage.removeItem(key);
      }
    } catch {}
  },
};
