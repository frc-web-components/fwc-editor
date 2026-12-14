// What the app around the editor provides. The editor runs in more than one app:
// apps/web serves it as a static site, and apps/electron wraps it in a desktop app,
// where it can do things a browser can't. Each app passes its host to mountEditor.
//
// A member every host has is required here, and the browser's way of doing it is the
// default: an app overrides only what it does differently. A feature only some apps
// can offer is an optional member, and the editor hides it where it's missing.

/** A file the editor made, such as an exported zip. */
export interface SavedFile {
  name: string;
  data: Uint8Array;
  /** Its MIME type. */
  type: string;
}

/**
 * Files in folders on disk that the user picked, such as a robot project. `root` is
 * a folder `pick` returned; paths are relative to it, with "/" ("src/main/deploy").
 */
export interface ProjectFolders {
  /** Asks the user for a folder. Resolves to it, or null when they cancel. */
  pick(title: string): Promise<string | null>;
  /** The files under `dir`, at any depth, as paths relative to `root`. Empty when `dir` doesn't exist. */
  list(root: string, dir: string): Promise<string[]>;
  /** A text file's contents, or null when there's no such file. */
  readText(root: string, path: string): Promise<string | null>;
  /** Writes a file, making its folders. */
  write(root: string, path: string, data: string | Uint8Array): Promise<void>;
  /** Deletes a folder and everything in it, if it's there. */
  removeDir(root: string, dir: string): Promise<void>;
}

export interface EditorHost {
  /**
   * Saves a file the editor made. Resolves false when the user cancels. The browser
   * downloads it; the desktop app asks where to save it.
   */
  saveFile(file: SavedFile): Promise<boolean>;
  /** Folders on disk. Only the desktop app has them; the Robot tab needs them. */
  folders?: ProjectFolders;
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
};

let current: EditorHost = browserHost;

/** The host the editor was mounted with. */
export const host = (): EditorHost => current;

export function setHost(h: EditorHost) {
  current = h;
}
