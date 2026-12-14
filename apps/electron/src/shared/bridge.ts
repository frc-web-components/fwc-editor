// The bridge between the editor's page (src/renderer) and the main process
// (src/main). The preload script (src/preload) exposes it as window.fwcElectron.

/** Main-process features the page can call. */
export interface ElectronBridge {
  /** Asks where to save the file and writes it. Resolves false when the user cancels. */
  saveFile(name: string, data: Uint8Array): Promise<boolean>;
}

/** IPC channels, one per bridge method. */
export const IPC = {
  saveFile: 'fwc:save-file',
} as const;
