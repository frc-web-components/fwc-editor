// Files in folders the user picked with the folder dialog, for the editor's
// ProjectFolders: its projects, and the Robot tab's robot project. The page can only
// reach those folders, and the ones it made in them: they're remembered in
// folders.json in the app's data folder, and every path must stay inside one of them.
import { app, BrowserWindow, dialog, shell, type IpcMainInvokeEvent } from 'electron';
import { mkdir, readdir, readFile, rename as move, rm, rmdir, stat, writeFile } from 'node:fs/promises';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';

/** More files than a robot project's source has; list stops there. */
const MAX_FILES = 20_000;

const store = () => path.join(app.getPath('userData'), 'folders.json');
let picked: string[] | undefined;

const same = (a: string, b: string) => (process.platform === 'win32' || process.platform === 'darwin' ? a.toLowerCase() === b.toLowerCase() : a === b);

function pickedFolders(): string[] {
  if (!picked) {
    try {
      const saved: unknown = JSON.parse(readFileSync(store(), 'utf8'));
      picked = Array.isArray(saved) ? saved.filter((p): p is string => typeof p === 'string') : [];
    } catch {
      picked = [];
    }
  }
  return picked;
}

function remember(folder: string) {
  const all = pickedFolders();
  if (all.some((p) => same(p, folder))) return;
  all.push(folder);
  writeFileSync(store(), JSON.stringify(all, null, 2));
}

function forget(folder: string) {
  picked = pickedFolders().filter((p) => !same(p, folder));
  writeFileSync(store(), JSON.stringify(picked, null, 2));
}

/** Whether `folder` is `parent` or in it. On Windows, path.relative ignores case, and gives an absolute path across drives. */
function within(parent: string, folder: string) {
  const rel = path.relative(path.resolve(parent), folder);
  return rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel);
}

/** The absolute path of `rel` in `root`, if root is a picked folder or in one, and rel stays inside it. */
function resolve(root: unknown, rel: unknown, { allowRoot = false } = {}): string {
  if (typeof root !== 'string' || typeof rel !== 'string') throw new Error('Expected a folder and a path');
  const base = path.resolve(root);
  if (!pickedFolders().some((p) => within(p, base))) throw new Error(`${root} wasn't picked in the folder dialog`);
  const full = path.resolve(base, rel);
  const inside = path.relative(base, full);
  if (inside.startsWith('..') || path.isAbsolute(inside) || (!inside && !allowRoot)) throw new Error(`${rel} is outside ${root}`);
  return full;
}

/** A picked folder itself. */
const pickedRoot = (root: unknown) => resolve(root, '.', { allowRoot: true });

/** A name for a folder in another: no separators, and not "." or "..". */
function folderName(name: unknown): string {
  if (typeof name !== 'string' || !name.trim() || /[\\/]/.test(name) || name === '.' || name === '..') {
    throw new Error(`${String(name)} can't be a folder's name`);
  }
  return name.trim();
}

const toPosix = (p: string) => p.split(path.sep).join('/');
const isMissing = (err: unknown) => (err as NodeJS.ErrnoException).code === 'ENOENT';

async function isDir(folder: string) {
  try {
    return (await stat(folder)).isDirectory();
  } catch (err) {
    if (isMissing(err)) return false;
    throw err;
  }
}

export async function pick(e: IpcMainInvokeEvent, title: unknown): Promise<string | null> {
  const options = { title: typeof title === 'string' ? title : 'Choose a folder', properties: ['openDirectory' as const, 'createDirectory' as const] };
  const win = BrowserWindow.fromWebContents(e.sender);
  const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
  const folder = result.canceled ? undefined : result.filePaths[0];
  if (!folder) return null;
  remember(folder);
  return folder;
}

export async function list(_e: IpcMainInvokeEvent, root: unknown, dir: unknown, skip: unknown): Promise<string[]> {
  const base = pickedRoot(root);
  const start = resolve(root, dir, { allowRoot: true });
  const skipped = new Set(Array.isArray(skip) ? skip.filter((s): s is string => typeof s === 'string') : []);
  const out: string[] = [];
  const walk = async (folder: string) => {
    let entries;
    try {
      entries = await readdir(folder, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (out.length >= MAX_FILES) return;
      const full = path.join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!skipped.has(entry.name)) await walk(full);
      } else if (entry.isFile()) out.push(toPosix(path.relative(base, full)));
    }
  };
  await walk(start);
  return out;
}

export async function readText(_e: IpcMainInvokeEvent, root: unknown, rel: unknown): Promise<string | null> {
  try {
    return await readFile(resolve(root, rel), 'utf8');
  } catch (err) {
    if (isMissing(err)) return null;
    throw err;
  }
}

export async function read(_e: IpcMainInvokeEvent, root: unknown, rel: unknown): Promise<Uint8Array | null> {
  try {
    const data = await readFile(resolve(root, rel));
    return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
  } catch (err) {
    if (isMissing(err)) return null;
    throw err;
  }
}

export async function write(_e: IpcMainInvokeEvent, root: unknown, rel: unknown, data: unknown): Promise<void> {
  if (typeof data !== 'string' && !(data instanceof Uint8Array)) throw new Error('Expected text or bytes');
  const file = resolve(root, rel);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
}

/** Deletes a file, and then the folders it leaves empty, up to the root. */
export async function remove(_e: IpcMainInvokeEvent, root: unknown, rel: unknown): Promise<void> {
  const base = pickedRoot(root);
  const file = resolve(root, rel);
  await rm(file, { force: true });
  for (let dir = path.dirname(file); path.relative(base, dir) && !path.relative(base, dir).startsWith('..'); dir = path.dirname(dir)) {
    try {
      await rmdir(dir);
    } catch {
      return; // not empty, or not there
    }
  }
}

export async function removeDir(_e: IpcMainInvokeEvent, root: unknown, rel: unknown): Promise<void> {
  await rm(resolve(root, rel), { recursive: true, force: true });
}

export async function exists(_e: IpcMainInvokeEvent, root: unknown): Promise<boolean> {
  return isDir(pickedRoot(root));
}

/**
 * Makes a folder in a picked one, and lets the page reach it. With `unique`, a name
 * that's taken gets " (2)", " (3)", ...; without it, a folder that's there is only
 * used if it's empty.
 */
export async function create(_e: IpcMainInvokeEvent, parent: unknown, name: unknown, unique: unknown): Promise<string> {
  const base = pickedRoot(parent);
  const wanted = folderName(name);
  let folder = path.join(base, wanted);
  if (unique) {
    for (let n = 2; await isDir(folder); n++) folder = path.join(base, `${wanted} (${n})`);
  } else if ((await isDir(folder)) && (await readdir(folder)).length) {
    throw new Error(`${folder} is already there, with files in it. Pick another name or location.`);
  }
  await mkdir(folder, { recursive: true });
  remember(folder);
  return folder;
}

/** Renames a picked folder, in the folder it's in. */
export async function rename(_e: IpcMainInvokeEvent, root: unknown, name: unknown): Promise<string> {
  const from = pickedRoot(root);
  const to = path.join(path.dirname(from), folderName(name));
  if (to === from) return from;
  // Only the case can differ from the folder's own name; anything else that's there is in the way.
  if (!same(to, from) && (await isDir(to))) throw new Error(`There's already a folder named ${path.basename(to)} in ${path.dirname(to)}.`);
  await move(from, to);
  remember(to);
  forget(from);
  return to;
}

/** The folder new projects go in unless the user picks another: "FWC Projects" in Documents. */
export async function home(): Promise<string> {
  const folder = path.join(app.getPath('documents'), 'FWC Projects');
  await mkdir(folder, { recursive: true });
  remember(folder);
  return folder;
}

export async function reveal(_e: IpcMainInvokeEvent, root: unknown): Promise<void> {
  const error = await shell.openPath(pickedRoot(root));
  if (error) throw new Error(error);
}
