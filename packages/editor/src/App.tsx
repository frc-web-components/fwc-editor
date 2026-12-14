import { useEffect, useState } from 'react';
import { Group, Panel, Separator } from 'react-resizable-panels';
import { useStore } from './lib/store';
import { workspace } from './workspace';
import { CodeEditor, EditorTabs } from './components/CodeEditor';
import { FileTree } from './components/FileTree';
import { PackagesPanel } from './components/PackagesPanel';
import { TopicsPanel } from './components/TopicsPanel';
import { Preview } from './components/Preview';
import { BottomPanel } from './components/BottomPanel';
import { Notice, StatusBar, Toolbar } from './components/Toolbar';
import { TextPromptDialog } from './components/TextPrompt';
import { RobotPanel } from './components/RobotPanel';
import { host } from './host';

type SideTab = 'files' | 'topics' | 'packages' | 'robot';
const SIDE_TABS: [SideTab, string][] = [
  ['files', 'Files'],
  ['topics', 'Sources'],
  ['packages', 'Packages'],
];
/** The Robot tab works on folders on disk, which only some hosts have. */
const sideTabs = (): [SideTab, string][] => (host().folders ? [...SIDE_TABS, ['robot', 'Robot']] : SIDE_TABS);

export function App() {
  const ready = useStore(workspace.store, (s) => s.ready);
  const [sideTab, setSideTab] = useState<SideTab>('files');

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
            {sideTabs().map(([tab, label]) => (
              <button key={tab} role="tab" aria-selected={sideTab === tab} className={sideTab === tab ? 'active' : ''} onClick={() => setSideTab(tab)}>
                {label}
              </button>
            ))}
          </div>
          <div className="side-body">
            {sideTab === 'files' ? <FileTree /> : sideTab === 'packages' ? <PackagesPanel /> : sideTab === 'robot' ? <RobotPanel /> : <TopicsPanel />}
          </div>
        </Panel>
        <Separator className="separator" />
        <Panel defaultSize="45%" minSize={240} className="editor-pane">
          <EditorTabs />
          <CodeEditor />
        </Panel>
        <Separator className="separator" />
        <Panel defaultSize="35%" minSize={240}>
          <Group orientation="vertical">
            <Panel defaultSize="62%" minSize={120}>
              <Preview />
            </Panel>
            <Separator className="separator horizontal" />
            <Panel defaultSize="38%" minSize={60}>
              <BottomPanel />
            </Panel>
          </Group>
        </Panel>
      </Group>
      <StatusBar />
      <Notice />
      <TextPromptDialog />
      {!ready && <div className="loading">Loading workspace…</div>}
    </div>
  );
}
