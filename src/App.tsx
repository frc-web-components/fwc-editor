import { useEffect, useState } from 'react';
import { Group, Panel, Separator } from 'react-resizable-panels';
import { useStore } from './lib/store';
import { workspace } from './workspace';
import { CodeEditor, EditorTabs } from './components/CodeEditor';
import { FileTree } from './components/FileTree';
import { PackagesPanel } from './components/PackagesPanel';
import { ConsolePanel, Preview } from './components/Preview';
import { Notice, StatusBar, Toolbar } from './components/Toolbar';

export function App() {
  const ready = useStore(workspace.store, (s) => s.ready);
  const [sideTab, setSideTab] = useState<'files' | 'packages'>('files');

  useEffect(() => {
    // Ctrl+S works even when the focus is outside the editor.
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void workspace.save();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="app">
      <Toolbar />
      <Group orientation="horizontal" className="main">
        <Panel defaultSize="20%" minSize={180} className="sidebar">
          <div className="side-tabs" role="tablist">
            <button role="tab" aria-selected={sideTab === 'files'} className={sideTab === 'files' ? 'active' : ''} onClick={() => setSideTab('files')}>
              Files
            </button>
            <button role="tab" aria-selected={sideTab === 'packages'} className={sideTab === 'packages' ? 'active' : ''} onClick={() => setSideTab('packages')}>
              Packages
            </button>
          </div>
          <div className="side-body">{sideTab === 'files' ? <FileTree /> : <PackagesPanel />}</div>
        </Panel>
        <Separator className="separator" />
        <Panel defaultSize="45%" minSize={240} className="editor-pane">
          <EditorTabs />
          <CodeEditor />
        </Panel>
        <Separator className="separator" />
        <Panel defaultSize="35%" minSize={240}>
          <Group orientation="vertical">
            <Panel defaultSize="70%" minSize={120}>
              <Preview />
            </Panel>
            <Separator className="separator horizontal" />
            <Panel defaultSize="30%" minSize={60}>
              <ConsolePanel />
            </Panel>
          </Group>
        </Panel>
      </Group>
      <StatusBar />
      <Notice />
      {!ready && <div className="loading">Loading workspace…</div>}
    </div>
  );
}
