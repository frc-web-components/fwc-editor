// The title bar: the menus (File, View, Help) and a tab for each open project. In the
// desktop app it's the window's title bar: the window is dragged by it, and the system
// draws its buttons (minimize, maximize, close) over its right end (the left on macOS),
// where the CSS env(titlebar-area-*) values leave room for them.
import { Fragment, useEffect, useRef, useState, type KeyboardEvent } from 'react';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import ClickAwayListener from '@mui/material/ClickAwayListener';
import Dialog from '@mui/material/Dialog';
import DialogActions from '@mui/material/DialogActions';
import DialogContent from '@mui/material/DialogContent';
import DialogTitle from '@mui/material/DialogTitle';
import Divider from '@mui/material/Divider';
import IconButton from '@mui/material/IconButton';
import Link from '@mui/material/Link';
import ListItemText from '@mui/material/ListItemText';
import MenuItem from '@mui/material/MenuItem';
import MenuList from '@mui/material/MenuList';
import Paper from '@mui/material/Paper';
import Popper from '@mui/material/Popper';
import Tab from '@mui/material/Tab';
import Tabs from '@mui/material/Tabs';
import Tooltip from '@mui/material/Tooltip';
import Typography from '@mui/material/Typography';
import AddIcon from '@mui/icons-material/Add';
import ChevronRightIcon from '@mui/icons-material/ChevronRight';
import CloseIcon from '@mui/icons-material/Close';
import { Store, useStore } from '../lib/store';
import { host } from '../host';
import { workspace } from '../workspace';
import { askChoice, askText } from './TextPrompt';
import { openNewProject } from './NewProjectDialog';
import { APP_BUILD_DATE, APP_COMMIT, APP_COMMIT_URL, APP_VERSION } from '../version';

const HOMEPAGE = 'https://github.com/frc-web-components/fwc-editor';
const DOCS = 'https://frc-web-components.github.io/fwc-editor-docs/';
const isMac = /Mac|iPhone|iPad/.test(navigator.platform);
/** A shortcut as the system writes it: "Ctrl+S", or "⌘S" on macOS. */
const keys = (k: string) => (isMac ? k.replace('Ctrl+', '⌘').replace('Shift+', '⇧') : k);

// ---- actions shared with the start page and the keyboard shortcuts -------------------

/** Asks for a project .zip and imports it as a new project. */
export function importZip() {
  const input = Object.assign(document.createElement('input'), { type: 'file', accept: '.zip,application/zip' });
  input.addEventListener('change', () => {
    const file = input.files?.[0];
    if (file) void workspace.importProject(file);
  });
  input.click();
}

async function renameProject() {
  const { projectName } = workspace.state;
  const onDisk = host().projects.kind === 'disk';
  const name = await askText(onDisk ? 'Rename the project and its folder:' : 'Rename the project:', projectName);
  if (name && name.trim() !== projectName) await workspace.renameProject(name);
}

async function deleteProject() {
  const { projectId, projectName } = workspace.state;
  if (!projectId) return;
  const answer = await askChoice(`Delete the project “${projectName}”?`, ['Cancel', 'Delete'], 'It is deleted from this browser, and it cannot be undone.');
  if (answer === 'Delete') await workspace.deleteProject(projectId);
}

const about = new Store<{ open: boolean }>({ open: false });

// ---- menus ---------------------------------------------------------------------------

type MenuEntry = 'divider' | { label: string; detail?: string; shortcut?: string; disabled?: boolean; onClick?: () => void; submenu?: MenuEntry[] };
interface MenuDef {
  label: string;
  items: MenuEntry[];
}

/** The menus, as they are now: what's enabled depends on the state. */
function useMenus(): MenuDef[] {
  const projectId = useStore(workspace.store, (s) => s.projectId);
  const unsaved = useStore(workspace.store, (s) => s.dirty.length > 0 || s.openProjects.some((p) => p.unsaved > 0));
  const recent = useStore(workspace.store, (s) => s.projects);
  const busy = useStore(workspace.store, (s) => s.installing || s.building);
  const store = host().projects;
  const win = host().window;
  const onDisk = store.kind === 'disk';
  const none = !projectId;

  const recentItems: MenuEntry[] = recent.length
    ? recent.map((p) => ({
        label: p.name,
        detail: onDisk ? p.id : undefined,
        disabled: p.id === projectId,
        onClick: () => void workspace.openProject(p.id),
      }))
    : [{ label: onDisk ? 'No recent projects' : 'No projects', disabled: true }];

  const file: MenuEntry[] = [
    { label: 'New Project…', shortcut: win && keys('Ctrl+N'), onClick: openNewProject },
    ...(store.pickExisting ? [{ label: 'Open Folder…', shortcut: win && keys('Ctrl+O'), onClick: () => void workspace.openExisting() }] : []),
    { label: onDisk ? 'Open Recent' : 'Open Project', submenu: recentItems },
    'divider',
    { label: 'Save', shortcut: keys('Ctrl+S'), disabled: none, onClick: () => void workspace.save() },
    { label: 'Save All', disabled: !unsaved, onClick: () => void workspace.saveAll() },
    'divider',
    { label: 'Rename Project…', disabled: none, onClick: () => void renameProject() },
    ...(store.reveal ? [{ label: isMac ? 'Reveal in Finder' : 'Show in Folder', disabled: none, onClick: () => workspace.revealProject() }] : []),
    ...(store.delete ? [{ label: 'Delete Project…', disabled: none, onClick: () => void deleteProject() }] : []),
    { label: 'Close Project', shortcut: win && keys('Ctrl+W'), disabled: none, onClick: () => void workspace.closeProject() },
    'divider',
    { label: 'Import Project (.zip)…', onClick: importZip },
    { label: 'Export Project (.zip)…', disabled: none, onClick: () => void workspace.exportProject() },
    { label: 'Export Site (.zip)…', detail: 'The production build, as a static site', disabled: none || busy, onClick: () => void workspace.exportSite() },
    ...(win ? (['divider', { label: 'Exit', onClick: () => win.close() }] as MenuEntry[]) : []),
  ];

  const menus: MenuDef[] = [{ label: 'File', items: file }];
  if (win) {
    menus.push({
      label: 'View',
      items: [
        { label: 'Zoom In', shortcut: keys('Ctrl+='), onClick: () => win.zoom(1) },
        { label: 'Zoom Out', shortcut: keys('Ctrl+-'), onClick: () => win.zoom(-1) },
        { label: 'Actual Size', shortcut: keys('Ctrl+0'), onClick: () => win.zoom(0) },
        'divider',
        { label: 'Full Screen', shortcut: isMac ? '⌃⌘F' : 'F11', onClick: () => win.toggleFullScreen() },
        { label: 'Developer Tools', shortcut: isMac ? '⌥⌘I' : 'Ctrl+Shift+I', onClick: () => win.toggleDevTools() },
      ],
    });
  }
  menus.push({
    label: 'Help',
    items: [
      { label: 'Documentation', onClick: () => window.open(DOCS, '_blank', 'noopener') },
      { label: 'FWC Editor on GitHub', onClick: () => window.open(HOMEPAGE, '_blank', 'noopener') },
      'divider',
      { label: 'About FWC Editor', onClick: () => about.set({ open: true }) },
    ],
  });
  return menus;
}

/** A menu's items, and the submenu of the item that has one open. */
function MenuItems({ items, onClose, onKeyDown }: { items: MenuEntry[]; onClose: () => void; onKeyDown?: (e: KeyboardEvent) => void }) {
  const [sub, setSub] = useState<{ index: number; anchor: HTMLElement; keyboard: boolean }>();
  const subItems = sub && items[sub.index] !== 'divider' ? (items[sub.index] as { submenu?: MenuEntry[] }).submenu : undefined;

  return (
    <>
      <MenuList dense autoFocusItem onKeyDown={onKeyDown} sx={{ minWidth: 240, py: 0.5 }}>
        {items.map((item, i) =>
          item === 'divider' ? (
            <Divider key={i} sx={{ my: '4px !important' }} />
          ) : (
            <MenuItem
              key={i}
              disabled={item.disabled}
              selected={sub?.index === i}
              aria-haspopup={item.submenu ? 'menu' : undefined}
              onMouseEnter={(e) => setSub(item.submenu ? { index: i, anchor: e.currentTarget, keyboard: false } : undefined)}
              onKeyDown={(e) => {
                if (item.submenu && (e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ')) {
                  e.preventDefault();
                  e.stopPropagation();
                  setSub({ index: i, anchor: e.currentTarget, keyboard: true });
                }
              }}
              onClick={(e) => {
                if (item.submenu) return setSub({ index: i, anchor: e.currentTarget, keyboard: false });
                onClose();
                item.onClick?.();
              }}
            >
              <ListItemText
                primary={item.label}
                secondary={item.detail}
                slotProps={{ secondary: { noWrap: true, sx: { fontSize: 11, maxWidth: 360 } } }}
              />
              {item.shortcut && (
                <Typography variant="body2" color="text.secondary" sx={{ ml: 4, fontSize: 12 }}>
                  {item.shortcut}
                </Typography>
              )}
              {item.submenu && <ChevronRightIcon fontSize="small" sx={{ ml: 2, mr: -1, color: 'text.secondary' }} />}
            </MenuItem>
          ),
        )}
      </MenuList>
      {sub && subItems && (
        <Popper open anchorEl={sub.anchor} placement="right-start" sx={{ zIndex: 1500 }}>
          <Paper elevation={8}>
            <MenuItems
              items={subItems}
              onClose={onClose}
              onKeyDown={(e) => {
                if (e.key === 'ArrowLeft' || e.key === 'Escape') {
                  e.preventDefault();
                  e.stopPropagation();
                  sub.anchor.focus();
                  setSub(undefined);
                }
              }}
            />
          </Paper>
        </Popper>
      )}
    </>
  );
}

/** The menu bar. Once a menu is open, pointing at another opens that one instead, as in a desktop app's. */
function MenuBar() {
  const menus = useMenus();
  const [open, setOpen] = useState<number>();
  const bar = useRef<HTMLDivElement>(null);
  const buttons = useRef<(HTMLButtonElement | null)[]>([]);
  const close = (refocus = false) => {
    if (refocus && open !== undefined) buttons.current[open]?.focus();
    setOpen(undefined);
  };

  return (
    <Box ref={bar} role="menubar" className="menubar">
      {menus.map((menu, i) => (
        <Fragment key={menu.label}>
          <Button
            ref={(el) => {
              buttons.current[i] = el;
            }}
            role="menuitem"
            aria-haspopup="menu"
            aria-expanded={open === i}
            color="inherit"
            size="small"
            className={open === i ? 'open' : undefined}
            onClick={() => setOpen(open === i ? undefined : i)}
            onMouseEnter={() => open !== undefined && open !== i && setOpen(i)}
          >
            {menu.label}
          </Button>
        </Fragment>
      ))}
      {open !== undefined && (
        <Popper open anchorEl={buttons.current[open]} placement="bottom-start" sx={{ zIndex: 1500 }}>
          <ClickAwayListener onClickAway={(e) => !bar.current?.contains(e.target as Node) && close()}>
            <Paper elevation={8}>
              <MenuItems
                key={open}
                items={menus[open].items}
                onClose={() => close()}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    close(true);
                  } else if (e.key === 'Tab') {
                    close();
                  } else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    e.preventDefault();
                    setOpen((open + (e.key === 'ArrowRight' ? 1 : -1) + menus.length) % menus.length);
                  }
                }}
              />
            </Paper>
          </ClickAwayListener>
        </Popper>
      )}
    </Box>
  );
}

// ---- project tabs ----------------------------------------------------------------------

/** A tab for each open project: its name, a dot while it has unsaved changes, and a button that closes it. */
function ProjectTabs() {
  const open = useStore(workspace.store, (s) => s.openProjects);
  const active = useStore(workspace.store, (s) => s.projectId);
  const dirty = useStore(workspace.store, (s) => s.dirty.length);
  const onDisk = host().projects.kind === 'disk';

  return (
    <Box className="project-tabs">
      <Tabs
        value={active && open.some((p) => p.id === active) ? active : false}
        onChange={(_, id: string) => void workspace.openProject(id)}
        variant="scrollable"
        scrollButtons="auto"
        aria-label="Open projects"
      >
        {open.map((p) => {
          const unsaved = p.id === active ? dirty : p.unsaved;
          return (
            <Tab
              key={p.id}
              value={p.id}
              component="div"
              className={unsaved ? 'unsaved' : undefined}
              title={`${onDisk ? p.id : p.name}${unsaved ? ` (${unsaved} unsaved)` : ''}`}
              onAuxClick={(e) => e.button === 1 && void workspace.closeProject(p.id)}
              onDoubleClick={() => p.id === active && void renameProject()}
              label={
                <span className="project-tab-label">
                  <span className="project-tab-name">{p.name}</span>
                  <IconButton
                    size="small"
                    className="project-tab-close"
                    aria-label={`Close ${p.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      void workspace.closeProject(p.id);
                    }}
                  >
                    <span className="project-tab-dot" aria-hidden>
                      ●
                    </span>
                    <CloseIcon sx={{ fontSize: 14 }} />
                  </IconButton>
                </span>
              }
            />
          );
        })}
      </Tabs>
      <Tooltip title="New project">
        <IconButton size="small" className="project-tabs-new" aria-label="New project" onClick={openNewProject}>
          <AddIcon sx={{ fontSize: 18 }} />
        </IconButton>
      </Tooltip>
    </Box>
  );
}

function AboutDialog() {
  const open = useStore(about, (s) => s.open);
  const onClose = () => about.set({ open: false });
  return (
    <Dialog open={open} onClose={onClose}>
      <DialogTitle>FWC Editor {APP_VERSION}</DialogTitle>
      <DialogContent>
        <Typography variant="body2" gutterBottom>
          Make dashboards for FRC robots, offline, in the browser or on the desktop.
        </Typography>
        {APP_COMMIT && (
          <Typography variant="body2" color="text.secondary">
            Commit{' '}
            {APP_COMMIT_URL ? (
              <Link href={APP_COMMIT_URL} target="_blank" rel="noopener noreferrer">
                {APP_COMMIT}
              </Link>
            ) : (
              APP_COMMIT
            )}
          </Typography>
        )}
        <Typography variant="body2" color="text.secondary">
          Built {new Date(APP_BUILD_DATE).toLocaleString()}
        </Typography>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} autoFocus>
          Close
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function TitleBar() {
  const projectName = useStore(workspace.store, (s) => s.projectName);
  const dirty = useStore(workspace.store, (s) => s.dirty.length > 0);

  useEffect(() => {
    document.title = projectName ? `${dirty ? '● ' : ''}${projectName} — FWC Editor` : 'FWC Editor';
  }, [projectName, dirty]);

  return (
    <header className={'titlebar' + (host().window ? ' window' : '')}>
      <span className="titlebar-brand">FWC Editor</span>
      <MenuBar />
      <ProjectTabs />
      <AboutDialog />
    </header>
  );
}
