// Text dropped into the code editor, such as a topic from the topics tree.
//
// Monaco's own drop handling is turned off: its standalone build inserts dropped text
// as an unparsed snippet, so "abc" lands as "abc$0". This inserts the text itself.
import { monaco } from './monaco';
import { TOPIC_MIME } from '../lib/drag';

/** A topic's name, quoted unless it is dropped inside a string or a comment. */
function topicText(model: monaco.editor.ITextModel, at: monaco.Position, topic: string): string {
  const line = model.getLineContent(at.lineNumber);
  const tokens = monaco.editor.tokenize(line, model.getLanguageId())[0] ?? [];
  const typeAt = (index: number) => {
    if (index < 0 || index >= line.length) return undefined;
    let type = '';
    for (const t of tokens) {
      if (t.offset > index) break;
      type = t.type;
    }
    return type;
  };
  const near = [typeAt(at.column - 2), typeAt(at.column - 1)].filter((t) => t !== undefined);
  // As in useNTValue('|'), where the quotes are already there.
  const inText = near.length > 0 && near.every((t) => /string|comment/.test(t));
  return inText ? topic : `'${topic.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

export function handleDrops(editor: monaco.editor.IStandaloneCodeEditor): monaco.IDisposable {
  const node = editor.getContainerDomNode();
  const caret = editor.createDecorationsCollection();
  const hasText = (e: DragEvent) => !!e.dataTransfer && [...e.dataTransfer.types].some((t) => t === 'text/plain' || t === TOPIC_MIME);
  const positionAt = (e: DragEvent) => {
    const target = editor.getTargetAtClientPoint(e.clientX, e.clientY);
    return target?.position ?? undefined;
  };

  const onDragOver = (e: DragEvent) => {
    if (!hasText(e) || editor.getOption(monaco.editor.EditorOption.readOnly)) return;
    e.preventDefault();
    e.dataTransfer!.dropEffect = 'copy';
    const at = positionAt(e);
    caret.set(at ? [{ range: monaco.Range.fromPositions(at), options: { beforeContentClassName: 'drop-caret' } }] : []);
  };
  const onDragLeave = (e: DragEvent) => {
    if (!node.contains(e.relatedTarget as Node | null)) caret.clear();
  };
  const onDrop = (e: DragEvent) => {
    caret.clear();
    const model = editor.getModel();
    if (!hasText(e) || !model || editor.getOption(monaco.editor.EditorOption.readOnly)) return;
    e.preventDefault();
    e.stopPropagation();
    const at = positionAt(e) ?? editor.getPosition();
    if (!at) return;
    const topic = e.dataTransfer!.getData(TOPIC_MIME);
    const text = topic ? topicText(model, at, topic) : e.dataTransfer!.getData('text/plain');
    if (!text) return;
    const range = monaco.Range.fromPositions(at);
    editor.pushUndoStop();
    editor.executeEdits('drop', [{ range, text, forceMoveMarkers: true }]);
    editor.pushUndoStop();
    const end = model.getPositionAt(model.getOffsetAt(at) + text.length);
    editor.setPosition(end);
    editor.focus();
  };

  node.addEventListener('dragover', onDragOver, true);
  node.addEventListener('dragleave', onDragLeave, true);
  node.addEventListener('drop', onDrop, true);
  return {
    dispose() {
      node.removeEventListener('dragover', onDragOver, true);
      node.removeEventListener('dragleave', onDragLeave, true);
      node.removeEventListener('drop', onDrop, true);
      caret.clear();
    },
  };
}
