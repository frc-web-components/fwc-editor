// The bridge between the editor's page (src/renderer) and the main process
// (src/main). The preload script (src/preload) exposes it as window.fwcElectron.

/** Main-process features the page can call. */
export interface ElectronBridge {
  /** Asks where to save the file and writes it. Resolves false when the user cancels. */
  saveFile(name: string, data: Uint8Array): Promise<boolean>;
  /** Folders the user picked: projects, and robot projects. The editor's ProjectFolders. */
  folders: {
    pick(title: string): Promise<string | null>;
    list(root: string, dir: string, skip?: string[]): Promise<string[]>;
    readText(root: string, path: string): Promise<string | null>;
    read(root: string, path: string): Promise<Uint8Array | null>;
    write(root: string, path: string, data: string | Uint8Array): Promise<void>;
    remove(root: string, path: string): Promise<void>;
    removeDir(root: string, dir: string): Promise<void>;
    exists(root: string): Promise<boolean>;
    create(parent: string, name: string, unique?: boolean): Promise<string>;
    rename(root: string, name: string): Promise<string>;
    home(): Promise<string>;
    reveal(root: string): Promise<void>;
  };
  /** The window, whose title bar the page draws. The editor's WindowControls. */
  window: {
    zoom(step: 1 | -1 | 0): void;
    toggleFullScreen(): void;
    toggleDevTools(): void;
    close(): void;
  };
}

/** IPC channels, one per bridge method. */
export const IPC = {
  saveFile: 'fwc:save-file',
  folders: {
    pick: 'fwc:folders:pick',
    list: 'fwc:folders:list',
    readText: 'fwc:folders:read-text',
    read: 'fwc:folders:read',
    write: 'fwc:folders:write',
    remove: 'fwc:folders:remove',
    removeDir: 'fwc:folders:remove-dir',
    exists: 'fwc:folders:exists',
    create: 'fwc:folders:create',
    rename: 'fwc:folders:rename',
    home: 'fwc:folders:home',
    reveal: 'fwc:folders:reveal',
  },
  window: 'fwc:window',
} as const;

/** What the page asks the window to do, over IPC.window. */
export type WindowAction = 'zoom-in' | 'zoom-out' | 'zoom-reset' | 'full-screen' | 'dev-tools' | 'close';

/** The height of the title bar the page draws, in CSS pixels: the system's window buttons match it. */
export const TITLE_BAR_HEIGHT = 36;
