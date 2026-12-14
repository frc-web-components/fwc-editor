import { useEffect, useState } from 'react';
import { Group, Panel, Separator } from 'react-resizable-panels';
import { ThemeProvider } from '@mui/material/styles';
import { useStore } from './lib/store';
import { workspace } from './workspace';
import { theme } from './theme';
import { CodeEditor, EditorTabs } from './components/CodeEditor';
import { FileTree } from './components/FileTree';
import { PackagesPanel } from './components/PackagesPanel';
import { TopicsPanel } from './components/TopicsPanel';
import { Preview } from './components/Preview';
import { BottomPanel } from './components/BottomPanel';
import { Notice, StatusBar } from './components/StatusBar';
import { TitleBar } from './components/TitleBar';
import { StartPage } from './components/StartPage';
import { NewProjectDialog, openNewProject } from './components/NewProjectDialog';
import { ChoiceDialog, TextPromptDialog } from './components/TextPrompt';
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

/**
 * The keyboard shortcuts the menus show, by keys: "Mod" is Ctrl, or ⌘ on macOS. Ctrl+S
 * works everywhere; the others only in the desktop app, since a browser keeps Ctrl+N,
 * Ctrl+O and Ctrl+W, zoom, full screen and its developer tools for itself.
 */
const SHORTCUTS: Record<string, () => void> = {
  'Mod+s': () => void workspace.save(),
};
const zoom = (step: 1 | -1 | 0) => () => host().window?.zoom(step);
const DESKTOP_SHORTCUTS: Record<string, () => void> = {
  'Mod+n': openNewProject,
  'Mod+o': () => void workspace.openExisting(),
  'Mod+w': () => void workspace.closeProject(),
  'Mod+=': zoom(1),
  'Mod++': zoom(1),
  'Mod+Shift++': zoom(1),
  'Mod+-': zoom(-1),
  'Mod+0': zoom(0),
  F11: () => host().window?.toggleFullScreen(),
  'Mod+Shift+i': () => host().window?.toggleDevTools(),
};

/** The keys pressed, as SHORTCUTS names them. */
const keysOf = (e: KeyboardEvent) =>
  (e.ctrlKey || e.metaKey ? 'Mod+' : '') + (e.altKey ? 'Alt+' : '') + (e.shiftKey ? 'Shift+' : '') + (e.key.length === 1 ? e.key.toLowerCase() : e.key);

export function App() {
  const ready = useStore(workspace.store, (s) => s.ready);
  const projectId = useStore(workspace.store, (s) => s.projectId);
  const [sideTab, setSideTab] = useState<SideTab>('files');

  useEffect(() => {
    // Caught before the code editor sees them, so they work wherever the focus is.
    const onKey = (e: KeyboardEvent) => {
      const keys = keysOf(e);
      const action = SHORTCUTS[keys] ?? (host().window ? DESKTOP_SHORTCUTS[keys] : undefined);
      if (!action) return;
      e.preventDefault();
      e.stopPropagation();
      action();
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  return (
    <ThemeProvider theme={theme}>
      <div className="app">
        <TitleBar />
        {ready && !projectId ? <StartPage /> : <Workbench sideTab={sideTab} setSideTab={setSideTab} />}
        <StatusBar />
        <Notice />
        <NewProjectDialog />
        <TextPromptDialog />
        <ChoiceDialog />
        {!ready && <div className="loading">Loading workspace…</div>}
      </div>
    </ThemeProvider>
  );
}

/** The side panels, the code editor and the preview, for the active project. */
function Workbench({ sideTab, setSideTab }: { sideTab: SideTab; setSideTab: (tab: SideTab) => void }) {
  return (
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
  );
}
