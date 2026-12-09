// "▶ Preview" code lenses above each component in the code editor.
import { monaco } from './monaco';
import { workspace, type PreviewTarget } from '../workspace';
import { canHoldComponents, componentLabel, findComponents } from '../preview/components';

const COMMAND = 'fwc.previewComponent';

export function registerPreviewLenses(): monaco.IDisposable {
  const changed = new monaco.Emitter<monaco.languages.CodeLensProvider>();
  const command = monaco.editor.registerCommand(COMMAND, (_accessor, target?: PreviewTarget) => void workspace.previewComponent(target));

  const provider: monaco.languages.CodeLensProvider = {
    onDidChange: changed.event,
    provideCodeLenses(model) {
      const path = model.uri.path;
      const current = workspace.state.componentPreview;
      const lenses: monaco.languages.CodeLens[] = canHoldComponents(path)
        ? findComponents(model.getValue()).map((c) => {
            const range = new monaco.Range(c.line, 1, c.line, 1);
            const label = componentLabel(path, c.name);
            return current?.path === path && current.name === c.name
              ? { range, command: { id: COMMAND, title: `● Previewing ${label} · Show app`, tooltip: 'Show the whole app again', arguments: [undefined] } }
              : { range, command: { id: COMMAND, title: `▶ Preview ${label}`, tooltip: `Show only ${label} in the preview, and set its props`, arguments: [{ path, name: c.name }] } };
          })
        : [];
      return { lenses, dispose() {} };
    },
  };

  // The lens of the previewed component reads differently.
  let previewed = workspace.state.componentPreview;
  const unsubscribe = workspace.store.subscribe(() => {
    if (workspace.state.componentPreview === previewed) return;
    previewed = workspace.state.componentPreview;
    changed.fire(provider);
  });

  const registration = monaco.languages.registerCodeLensProvider(['typescript', 'javascript'], provider);
  return {
    dispose() {
      registration.dispose();
      command.dispose();
      unsubscribe();
      changed.dispose();
    },
  };
}
