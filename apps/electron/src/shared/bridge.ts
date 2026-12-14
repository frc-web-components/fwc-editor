// The bridge between the editor's page (src/renderer) and the main process
// (src/main). The preload script (src/preload) exposes it as window.fwcElectron.

/** Main-process features the page can call. */
export interface ElectronBridge {
  /** Asks where to save the file and writes it. Resolves false when the user cancels. */
  saveFile(name: string, data: Uint8Array): Promise<boolean>;
  /** Folders the user picked, such as robot projects. The editor's ProjectFolders. */
  folders: {
    pick(title: string): Promise<string | null>;
    list(root: string, dir: string): Promise<string[]>;
    readText(root: string, path: string): Promise<string | null>;
    write(root: string, path: string, data: string | Uint8Array): Promise<void>;
    removeDir(root: string, dir: string): Promise<void>;
  };
}

/** IPC channels, one per bridge method. */
export const IPC = {
  saveFile: 'fwc:save-file',
  folders: {
    pick: 'fwc:folders:pick',
    list: 'fwc:folders:list',
    readText: 'fwc:folders:read-text',
    write: 'fwc:folders:write',
    removeDir: 'fwc:folders:remove-dir',
  },
} as const;
