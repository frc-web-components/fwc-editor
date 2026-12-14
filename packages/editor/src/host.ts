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

export interface EditorHost {
  /**
   * Saves a file the editor made. Resolves false when the user cancels. The browser
   * downloads it; the desktop app asks where to save it.
   */
  saveFile(file: SavedFile): Promise<boolean>;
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
