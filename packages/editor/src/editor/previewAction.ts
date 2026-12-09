// "Preview Component" in the code editor's context menu, on a component's name: one
// declared in the file, or imported from another file or a package (`<Button` from
// '@mui/material'), wherever the name is used.
import { monaco } from './monaco';
import { isNodeModules } from '../lib/path';
import { workspace, type PreviewTarget } from '../workspace';

const HAS_COMPONENT = 'fwc.componentAtCursor';

export function registerPreviewAction(editor: monaco.editor.IStandaloneCodeEditor): monaco.IDisposable {
  const atCursor = (): PreviewTarget | undefined => {
    const model = editor.getModel();
    const position = editor.getPosition();
    if (!model || !position || isNodeModules(model.uri.path)) return undefined;
    const word = model.getWordAtPosition(position);
    return word ? workspace.componentNamed(model.uri.path, word.word) : undefined;
  };

  // The menu item shows only on a component. Right-clicking moves the cursor first.
  const hasComponent = editor.createContextKey<boolean>(HAS_COMPONENT, false);
  const update = () => hasComponent.set(!!atCursor());
  const subscriptions = [editor.onDidChangeCursorPosition(update), editor.onDidChangeModel(update)];

  const action = editor.addAction({
    id: 'fwc.previewComponentAtCursor',
    label: 'Preview Component',
    precondition: HAS_COMPONENT,
    contextMenuGroupId: 'navigation',
    contextMenuOrder: 0,
    run: () => {
      const target = atCursor();
      if (target) void workspace.previewComponent(target);
    },
  });

  return {
    dispose() {
      action.dispose();
      for (const s of subscriptions) s.dispose();
    },
  };
}
