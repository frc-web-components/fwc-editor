import { useEffect, useMemo, useRef } from 'react';
import { monaco, getModel, registerFileOpener, setActiveEditor } from '../editor/monaco';
import { handleDrops } from '../editor/drop';
import { registerHighlighting } from '../editor/highlight';
import { registerPreviewLenses } from '../editor/codelens';
import { registerPreviewAction } from '../editor/previewAction';
import { useStore } from '../lib/store';
import { basename, extname, isNodeModules } from '../lib/path';
import { workspace } from '../workspace';

const IMAGE_EXT = new Set(['.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.ico', '.bmp']);

export function CodeEditor() {
  const host = useRef<HTMLDivElement>(null);
  const editor = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
  const viewStates = useRef(new Map<string, monaco.editor.ICodeEditorViewState | null>());
  const current = useRef<string | undefined>(undefined);
  const activePath = useStore(workspace.store, (s) => s.activePath);
  const projectId = useStore(workspace.store, (s) => s.projectId);
  const content = activePath ? workspace.fileContent(activePath) : undefined;
  const isBinary = content instanceof Uint8Array;

  useEffect(() => {
    const highlighting = registerHighlighting();
    const ed = monaco.editor.create(host.current!, {
      model: null,
      theme: 'vs-dark',
      automaticLayout: true,
      fontSize: 13,
      tabSize: 2,
      minimap: { enabled: false },
      scrollBeyondLastLine: false,
      fixedOverflowWidgets: true,
      'semanticHighlighting.enabled': true,
      // Dropped text is inserted by handleDrops.
      dropIntoEditor: { enabled: false },
    });
    const drops = handleDrops(ed);
    const lenses = registerPreviewLenses();
    const opener = registerFileOpener((path, line, column) => workspace.openFile(path, line, column));
    const previewAction = registerPreviewAction(ed);
    ed.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, () => void workspace.save());
    editor.current = ed;
    setActiveEditor(ed);
    return () => {
      setActiveEditor(undefined);
      highlighting.dispose();
      drops.dispose();
      lenses.dispose();
      opener.dispose();
      previewAction.dispose();
      ed.dispose();
    };
  }, []);

  useEffect(() => {
    const ed = editor.current;
    if (!ed) return;
    if (current.current && ed.getModel()) viewStates.current.set(current.current, ed.saveViewState());
    const model = activePath ? getModel(activePath) : null;
    ed.setModel(model);
    ed.updateOptions({ readOnly: !!activePath && isNodeModules(activePath) });
    current.current = activePath;
    const vs = activePath && viewStates.current.get(activePath);
    if (vs) ed.restoreViewState(vs);
    if (model) ed.focus();
  }, [activePath, projectId]);

  useEffect(() => {
    viewStates.current.clear();
  }, [projectId]);

  const imageUrl = useMemo(() => {
    if (!isBinary || !activePath || !IMAGE_EXT.has(extname(activePath).toLowerCase())) return undefined;
    return URL.createObjectURL(new Blob([content as BlobPart]));
  }, [isBinary, activePath, content]);
  useEffect(() => {
    return () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl);
    };
  }, [imageUrl]);

  return (
    <div className="editor-host">
      {/* monaco-component: Monaco's theme colors apply to it, and so to the context menu it puts in here. */}
      <div ref={host} className="monaco monaco-component" style={{ visibility: activePath && !isBinary ? 'visible' : 'hidden' }} />
      {!activePath && <div className="editor-empty">Open a file from the sidebar</div>}
      {isBinary && (
        <div className="editor-empty">
          {imageUrl && <img src={imageUrl} alt={basename(activePath!)} className="binary-preview" />}
          <div>
            {basename(activePath!)} · binary file · {(content as Uint8Array).length.toLocaleString()} bytes
          </div>
        </div>
      )}
    </div>
  );
}

export function EditorTabs() {
  const tabs = useStore(workspace.store, (s) => s.openTabs);
  const active = useStore(workspace.store, (s) => s.activePath);
  const dirty = useStore(workspace.store, (s) => s.dirty);
  return (
    <div className="tabs" role="tablist">
      {tabs.map((p) => (
        <div
          key={p}
          role="tab"
          aria-selected={p === active}
          className={'tab' + (p === active ? ' active' : '')}
          title={p}
          onClick={() => workspace.openFile(p)}
          onAuxClick={(e) => e.button === 1 && workspace.closeTab(p)}
        >
          <span>{basename(p)}</span>
          <button
            className={'tab-close' + (dirty.includes(p) ? ' dirty' : '')}
            aria-label={`Close ${basename(p)}`}
            onClick={(e) => {
              e.stopPropagation();
              workspace.closeTab(p);
            }}
          >
            <span className="dot">●</span>
            <span className="x">×</span>
          </button>
        </div>
      ))}
    </div>
  );
}
