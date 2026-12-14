// The two places projects are kept (host.ts's ProjectStore): the browser's IndexedDB,
// for the web app, and folders on disk, for the desktop app. A project on disk is a
// Vite project as Export project makes it, so `npm install && npm run dev` runs it.
import type { ProjectFolders, ProjectStore, ProjectSummary } from '../host';
import { isTextPath } from './path';
import { decoder, randomId } from './store';
import { prefs, storage, type FileContent } from './storage';

/** Projects in this browser's IndexedDB. */
export const browserProjects: ProjectStore = {
  kind: 'browser',
  recent: () => storage.listProjects(),
  async load(id) {
    const rec = await storage.loadProject(id);
    return rec && { name: rec.name, files: rec.files };
  },
  async create(name, files) {
    const id = randomId();
    await storage.saveProject({ id, name, updatedAt: Date.now(), files });
    return id;
  },
  async write(id, name, files) {
    await storage.saveProject({ id, name, updatedAt: Date.now(), files: Object.fromEntries(files) });
  },
  async rename(id, name) {
    const rec = await storage.loadProject(id);
    if (rec) await storage.saveProject({ ...rec, name, updatedAt: Date.now() });
    return id;
  },
  delete: (id) => storage.deleteProject(id),
};

/** Folders a project on disk can have that aren't its source: they're never read. */
const NOT_SOURCE = ['node_modules', '.git', 'dist'];
/** More files than a dashboard's source has. A folder with more isn't one. */
const MAX_FILES = 2000;
const RECENT_KEY = 'recentProjects';
const MAX_RECENT = 20;

/** The folder name for a project: what Windows, macOS and Linux all allow. */
export const folderName = (name: string) =>
  name
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '-')
    .replace(/[. ]+$/, '')
    .trim() || 'My App';

const lastPart = (path: string) => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;

/** Projects in folders on disk, which `folders` reads and writes. */
export function diskProjects(folders: ProjectFolders): ProjectStore {
  const recent = () => prefs.get<ProjectSummary[]>(RECENT_KEY, []);
  const touch = (id: string, from = id) => {
    const rest = recent().filter((p) => p.id !== id && p.id !== from);
    prefs.set(RECENT_KEY, [{ id, name: lastPart(id), updatedAt: Date.now() }, ...rest].slice(0, MAX_RECENT));
  };

  const writeAll = async (root: string, files: Iterable<[string, FileContent]>) => {
    for (const [path, content] of files) await folders.write(root, path.slice(1), content);
  };

  return {
    kind: 'disk',
    recent: async () => recent(),
    async load(root) {
      if (!(await folders.exists(root))) return undefined;
      const paths = await folders.list(root, '', NOT_SOURCE);
      if (!paths.includes('package.json') && !paths.includes('index.html')) {
        throw new Error(`${root} isn't a web project: it has no package.json or index.html.`);
      }
      if (paths.length > MAX_FILES) throw new Error(`${root} has more than ${MAX_FILES} files, too many for a dashboard's source.`);
      const files: Record<string, FileContent> = {};
      for (const path of paths) {
        const data = await folders.read(root, path);
        if (data) files['/' + path] = isTextPath(path) ? decoder.decode(data) : data;
      }
      touch(root);
      return { name: lastPart(root), files };
    },
    async create(name, files, parent) {
      const root = await folders.create(parent ?? (await folders.home()), folderName(name), !parent);
      await writeAll(root, Object.entries(files));
      touch(root);
      return root;
    },
    async write(root, _name, files, change) {
      if (!change) await writeAll(root, files);
      else {
        for (const path of change.remove) await folders.remove(root, path.slice(1));
        await writeAll(
          root,
          change.write.flatMap((p) => (files.has(p) ? [[p, files.get(p)!] as [string, FileContent]] : [])),
        );
      }
      touch(root);
    },
    async rename(root, name) {
      const renamed = await folders.rename(root, folderName(name));
      touch(renamed, root);
      return renamed;
    },
    async forget(root) {
      prefs.set(
        RECENT_KEY,
        recent().filter((p) => p.id !== root),
      );
    },
    pickExisting: () => folders.pick('Open a project folder'),
    pickParent: () => folders.pick('Choose the folder to make the project in'),
    home: () => folders.home(),
    reveal: (root) => folders.reveal(root),
  };
}
