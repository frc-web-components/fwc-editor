// Runs before the page, sandboxed: it can use only `electron`, and it's built into
// one file (scripts/build-electron.mjs). The main process checks who calls.
import { contextBridge, ipcRenderer } from 'electron';
import { IPC, type ElectronBridge } from '../shared/bridge';

const bridge: ElectronBridge = {
  saveFile: (name, data) => ipcRenderer.invoke(IPC.saveFile, name, data),
};

contextBridge.exposeInMainWorld('fwcElectron', bridge);
