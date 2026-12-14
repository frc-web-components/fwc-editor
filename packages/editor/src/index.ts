// The editor as a library. The apps in apps/ mount it and pass their host; build them
// with the Vite plugin from "fwc-editor/vite".
export { mountEditor, type EditorOptions } from './mount';
export type { EditorHost, ProjectFolders, SavedFile } from './host';
