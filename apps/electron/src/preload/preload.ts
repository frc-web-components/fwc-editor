// Runs before the page, sandboxed: it can use only `electron`, and it's built into
// one file (scripts/build-electron.mjs). The main process checks who calls.
import { contextBridge, ipcRenderer } from 'electron';
import { IPC, type ElectronBridge } from '../shared/bridge';

const bridge: ElectronBridge = {
  saveFile: (name, data) => ipcRenderer.invoke(IPC.saveFile, name, data),
  folders: {
    pick: (title) => ipcRenderer.invoke(IPC.folders.pick, title),
    list: (root, dir) => ipcRenderer.invoke(IPC.folders.list, root, dir),
    readText: (root, path) => ipcRenderer.invoke(IPC.folders.readText, root, path),
    write: (root, path, data) => ipcRenderer.invoke(IPC.folders.write, root, path, data),
    removeDir: (root, dir) => ipcRenderer.invoke(IPC.folders.removeDir, root, dir),
  },
};

contextBridge.exposeInMainWorld('fwcElectron', bridge);
