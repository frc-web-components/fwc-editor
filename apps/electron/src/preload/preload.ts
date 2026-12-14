// Runs before the page, sandboxed: it can use only `electron`, and it's built into
// one file (scripts/build-electron.mjs). The main process checks who calls.
import { contextBridge, ipcRenderer } from 'electron';
import { IPC, type ElectronBridge, type WindowAction } from '../shared/bridge';

const windowAction = (action: WindowAction) => void ipcRenderer.invoke(IPC.window, action);

const bridge: ElectronBridge = {
  saveFile: (name, data) => ipcRenderer.invoke(IPC.saveFile, name, data),
  folders: {
    pick: (title) => ipcRenderer.invoke(IPC.folders.pick, title),
    list: (root, dir, skip) => ipcRenderer.invoke(IPC.folders.list, root, dir, skip),
    readText: (root, path) => ipcRenderer.invoke(IPC.folders.readText, root, path),
    read: (root, path) => ipcRenderer.invoke(IPC.folders.read, root, path),
    write: (root, path, data) => ipcRenderer.invoke(IPC.folders.write, root, path, data),
    remove: (root, path) => ipcRenderer.invoke(IPC.folders.remove, root, path),
    removeDir: (root, dir) => ipcRenderer.invoke(IPC.folders.removeDir, root, dir),
    exists: (root) => ipcRenderer.invoke(IPC.folders.exists, root),
    create: (parent, name, unique) => ipcRenderer.invoke(IPC.folders.create, parent, name, unique),
    rename: (root, name) => ipcRenderer.invoke(IPC.folders.rename, root, name),
    home: () => ipcRenderer.invoke(IPC.folders.home),
    reveal: (root) => ipcRenderer.invoke(IPC.folders.reveal, root),
  },
  window: {
    zoom: (step) => windowAction(step > 0 ? 'zoom-in' : step < 0 ? 'zoom-out' : 'zoom-reset'),
    toggleFullScreen: () => windowAction('full-screen'),
    toggleDevTools: () => windowAction('dev-tools'),
    close: () => windowAction('close'),
  },
};

contextBridge.exposeInMainWorld('fwcElectron', bridge);
