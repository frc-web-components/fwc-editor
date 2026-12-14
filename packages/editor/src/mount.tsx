import { createRoot } from 'react-dom/client';
import { App } from './App';
import { browserHost, setHost, type EditorHost } from './host';
import { workspace } from './workspace';
import './styles.css';

export interface EditorOptions {
  /** What the app does differently from a browser page. The rest is the browser's way. */
  host?: Partial<EditorHost>;
}

/** Renders the editor into `container` and opens the last project. Call it once. */
export function mountEditor(container: HTMLElement, options: EditorOptions = {}) {
  setHost({ ...browserHost, ...options.host });
  createRoot(container).render(<App />);
  void workspace.init();
}
