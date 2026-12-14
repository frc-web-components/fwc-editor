// What the app around the editor provides. The editor runs in more than one app:
// apps/web serves it as a static site, and apps/electron wraps it in a desktop app,
// where it can do things a browser can't. Each app passes its host to mountEditor.
//
// A member every host has is required here, and the browser's way of doing it is the
// default: an app overrides only what it does differently. A feature only some apps
// can offer is an optional member, and the editor hides it where it's missing.
import { browserProjects } from './lib/projects';
import type { FileContent } from './lib/storage';

/** A file the editor made, such as an exported zip. */
export interface SavedFile {
  name: string;
  data: Uint8Array;
  /** Its MIME type. */
  type: string;
}

/**
 * Files in folders on disk that the user picked, such as a robot project. `root` is
 * a folder `pick` or `create` returned; paths are relative to it, with "/" ("src/main/deploy").
 */
export interface ProjectFolders {
  /** Asks the user for a folder. Resolves to it, or null when they cancel. */
  pick(title: string): Promise<string | null>;
  /**
   * The files under `dir`, at any depth, as paths relative to `root`. Empty when `dir`
   * doesn't exist. Folders named in `skip` (such as "node_modules") are left out.
   */
  list(root: string, dir: string, skip?: string[]): Promise<string[]>;
  /** A text file's contents, or null when there's no such file. */
  readText(root: string, path: string): Promise<string | null>;
  /** A file's bytes, or null when there's no such file. */
  read(root: string, path: string): Promise<Uint8Array | null>;
  /** Writes a file, making its folders. */
  write(root: string, path: string, data: string | Uint8Array): Promise<void>;
  /** Deletes a file, and then its folders, up to `root`, that it leaves empty. */
  remove(root: string, path: string): Promise<void>;
  /** Deletes a folder and everything in it, if it's there. */
  removeDir(root: string, dir: string): Promise<void>;
  /** Whether `root` is still a folder. */
  exists(root: string): Promise<boolean>;
  /**
   * Makes the folder `name` in `parent`, a picked folder or `home()`, and resolves to
   * its path. It fails when the folder is there and not empty, unless `unique` is set:
   * then it adds " (2)", " (3)", ... to the name until it's free.
   */
  create(parent: string, name: string, unique?: boolean): Promise<string>;
  /** Renames the folder `root`, keeping it in the same folder. Resolves to its new path. */
  rename(root: string, name: string): Promise<string>;
  /** The folder new projects go in unless the user picks another. */
  home(): Promise<string>;
  /** Shows the folder in the system's file manager. */
  reveal(root: string): Promise<void>;
}

/** A project the editor can open: in the browser's storage, or a folder on disk. */
export interface ProjectSummary {
  /** A key in the browser's storage, or the folder's path. */
  id: string;
  name: string;
  updatedAt: number;
}

/** Where the editor keeps projects. */
export interface ProjectStore {
  /** "browser": in this browser's storage. "disk": each project is a folder on disk, a Vite project. */
  readonly kind: 'browser' | 'disk';
  /** The projects to offer to open, most recently changed first. */
  recent(): Promise<ProjectSummary[]>;
  /** A project's name and files, or undefined when it's gone. It throws when it's there but can't be read. */
  load(id: string): Promise<{ name: string; files: Record<string, FileContent> } | undefined>;
  /** Stores a new project and resolves to its id. A store on disk makes it in `parent`, or in its home folder. */
  create(name: string, files: Record<string, FileContent>, parent?: string): Promise<string>;
  /**
   * Stores a project's files. `change` says which were written and which removed since
   * they were stored, for a store that can write just those; null means all of them.
   */
  write(id: string, name: string, files: ReadonlyMap<string, FileContent>, change: { write: string[]; remove: string[] } | null): Promise<void>;
  /** Renames a project, and resolves to its id, which renaming a folder changes. */
  rename(id: string, name: string): Promise<string>;
  /** Deletes a project. A store on disk doesn't: deleting a folder is left to the file manager. */
  delete?(id: string): Promise<void>;
  /** Takes a project off the list `recent` gives, and leaves it where it is. */
  forget?(id: string): Promise<void>;
  /** Asks for a project folder that's already there, and resolves to its id, or null when the user cancels. */
  pickExisting?(): Promise<string | null>;
  /** Asks for a folder to make a new project in. */
  pickParent?(): Promise<string | null>;
  /** The folder new projects go in unless one is picked. */
  home?(): Promise<string>;
  /** Shows the project's folder in the system's file manager. */
  reveal?(id: string): Promise<void>;
}

/**
 * The window the editor is in, in the desktop app. The editor draws the title bar,
 * menus included; the system draws its buttons (minimize, maximize, close) over it.
 */
export interface WindowControls {
  zoom(step: 1 | -1 | 0): void;
  toggleFullScreen(): void;
  toggleDevTools(): void;
  /** Closes the window, which asks first if there are unsaved changes. */
  close(): void;
}

export interface EditorHost {
  /**
   * Saves a file the editor made. Resolves false when the user cancels. The browser
   * downloads it; the desktop app asks where to save it.
   */
  saveFile(file: SavedFile): Promise<boolean>;
  /** Where projects are kept: in the browser's storage, or in folders on disk. */
  projects: ProjectStore;
  /** Folders on disk. Only the desktop app has them; the Robot tab needs them. */
  folders?: ProjectFolders;
  /** The window, when the editor draws its title bar. Only the desktop app has it. */
  window?: WindowControls;
}

/** The host for a plain browser page. */
export const browserHost: EditorHost = {
  async saveFile({ name, data, type }) {
    const url = URL.createObjectURL(new Blob([data as BlobPart], { type }));
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
    return true;
  },
  projects: browserProjects,
};

let current: EditorHost = browserHost;

/** The host the editor was mounted with. */
export const host = (): EditorHost => current;

export function setHost(h: EditorHost) {
  current = h;
}
