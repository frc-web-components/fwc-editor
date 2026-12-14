// Files in folders the user picked with the folder dialog, for the editor's
// ProjectFolders (the Robot tab). The page can only reach those folders: they're
// remembered in folders.json in the app's data folder, and every path must stay
// inside one of them.
import { app, BrowserWindow, dialog, type IpcMainInvokeEvent } from 'electron';
import { mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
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

/** The absolute path of `rel` in `root`, if root was picked and rel stays inside it. */
function resolve(root: unknown, rel: unknown, { allowRoot = false } = {}): string {
  if (typeof root !== 'string' || typeof rel !== 'string') throw new Error('Expected a folder and a path');
  const base = path.resolve(root);
  if (!pickedFolders().some((p) => same(path.resolve(p), base))) throw new Error(`${root} wasn't picked in the folder dialog`);
  const full = path.resolve(base, rel);
  const inside = path.relative(base, full);
  if (inside.startsWith('..') || path.isAbsolute(inside) || (!inside && !allowRoot)) throw new Error(`${rel} is outside ${root}`);
  return full;
}

const toPosix = (p: string) => p.split(path.sep).join('/');

export async function pick(e: IpcMainInvokeEvent, title: unknown): Promise<string | null> {
  const options = { title: typeof title === 'string' ? title : 'Choose a folder', properties: ['openDirectory' as const] };
  const win = BrowserWindow.fromWebContents(e.sender);
  const result = win ? await dialog.showOpenDialog(win, options) : await dialog.showOpenDialog(options);
  const folder = result.canceled ? undefined : result.filePaths[0];
  if (!folder) return null;
  remember(folder);
  return folder;
}

export async function list(_e: IpcMainInvokeEvent, root: unknown, dir: unknown): Promise<string[]> {
  const base = resolve(root, '.', { allowRoot: true });
  const start = resolve(root, dir, { allowRoot: true });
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
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile()) out.push(toPosix(path.relative(base, full)));
    }
  };
  await walk(start);
  return out;
}

export async function readText(_e: IpcMainInvokeEvent, root: unknown, rel: unknown): Promise<string | null> {
  try {
    return await readFile(resolve(root, rel), 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return null;
    throw err;
  }
}

export async function write(_e: IpcMainInvokeEvent, root: unknown, rel: unknown, data: unknown): Promise<void> {
  if (typeof data !== 'string' && !(data instanceof Uint8Array)) throw new Error('Expected text or bytes');
  const file = resolve(root, rel);
  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, data);
}

export async function removeDir(_e: IpcMainInvokeEvent, root: unknown, rel: unknown): Promise<void> {
  await rm(resolve(root, rel), { recursive: true, force: true });
}
