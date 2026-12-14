// The editor as a library. The apps in apps/ mount it and pass their host; build them
// with the Vite plugin from "fwc-editor/vite".
export { mountEditor, type EditorOptions } from './mount';
export { diskProjects } from './lib/projects';
export type { EditorHost, ProjectFolders, ProjectStore, ProjectSummary, SavedFile, WindowControls } from './host';
