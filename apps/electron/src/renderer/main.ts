import { mountEditor } from 'fwc-editor';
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
    folders: bridge.folders,
  },
});
