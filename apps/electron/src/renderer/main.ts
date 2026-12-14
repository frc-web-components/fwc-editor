import { diskProjects, mountEditor } from 'fwc-editor';
import type { ElectronBridge } from '../shared/bridge';

declare global {
  interface Window {
    fwcElectron: ElectronBridge;
  }
}

const bridge = window.fwcElectron;

mountEditor(document.getElementById('root')!, {
  host: {
    saveFile: ({ name, data }) => bridge.saveFile(name, data),
    // Each project is a folder on disk: a Vite project that also runs with npm.
    projects: diskProjects(bridge.folders),
    folders: bridge.folders,
    window: bridge.window,
  },
});
