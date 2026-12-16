// The workspace controller. It owns the active project's files, the Monaco models,
// package installs, builds and exports. React components read `workspace.state` and
// call its methods.
//
//   saved files (Map) ──save──▶ the host's project store (IndexedDB, or a folder on disk)
//        ▲   │
//      Ctrl+S └──write──▶ bundler worker (esbuild-wasm) ──▶ preview iframe (srcdoc)
//        │
//   Monaco models (working copies, may be dirty)
//
// Several projects can be open, one tab each; one at a time is active. The others keep
// only their unsaved changes and where they were (a Session), and are loaded again
// from the store when their tab is picked.
import { unzipSync, zipSync, strToU8 } from 'fflate';
import { Store, decoder, encoder, errorMessage } from './lib/store';
import { host, type ProjectSummary } from './host';
import { copyDashboard } from './robot/robotProject';
import { APP_VERSION } from './version';
import { prefs, type FileContent } from './lib/storage';
import { askChoice } from './components/TextPrompt';
import { basename, dirname, isNodeModules, isTextPath, normalize } from './lib/path';
import { BundlerClient } from './bundler/client';
import type { BuildMessage } from './bundler/protocol';
import { exportDocument, findEntry, previewDocument } from './bundler/html';
import { PREVIEW_RUNTIME } from './preview/runtime';
import { Registry, type AvailablePackage } from './npm/registry';
import { extractTree, installedVersions, lockIsStale, lockMatches, reachableLock, resolveTree, withoutDevDeps } from './npm/install';
import type { Lockfile, PackageJson } from './npm/types';
import { disposeAllModels, disposeModel, getModel, revealPosition, setNodeModulesTypes, upsertModel } from './editor/monaco';
import { DEFAULT_TEMPLATE, starterFiles, toolingNames, withStandaloneTooling, withoutStandaloneTooling } from './template';
import { findComponentExports, readComponentProps, type ComponentPropsInfo } from './preview/props';
import { APP_PATH, HARNESS_PATH, appEntry, harnessEntry, type StoreImport } from './preview/harness';
import { canHoldComponents, componentLabel, findComponents, findImports, isComponentName, isPackagePath, type FoundComponent } from './preview/components';
import { defaultTargetPath, emptyValue, generateComponent, harnessBindings, type Binding, type Bindings, type HarnessBinding } from './preview/codegen';
import type { Shape } from './preview/shape';

export type ConsoleLevel = 'log' | 'info' | 'warn' | 'error' | 'debug' | 'system';
export interface ConsoleEntry {
  id: number;
  level: ConsoleLevel;
  text: string;
  count: number;
}

export interface WorkspaceState {
  ready: boolean;
  /** The projects to offer to open, from the host's project store. */
  projects: ProjectSummary[];
  /** The projects open in tabs, in order. */
  openProjects: OpenProject[];
  /** The active project: the one shown. Undefined when none is open. */
  projectId?: string;
  projectName: string;
  /** Saved project files (no node_modules), sorted. */
  paths: string[];
  openTabs: string[];
  activePath?: string;
  dirty: string[];
  installing: boolean;
  installMessage: string;
  installError?: string;
  installWarnings: string[];
  building: boolean;
  buildErrors: BuildMessage[];
  buildWarnings: BuildMessage[];
  buildTimeMs?: number;
  previewDoc: string;
  previewKey: number;
  console: ConsoleEntry[];
  allowOnline: boolean;
  available: AvailablePackage[];
  packageJson: PackageJson;
  installed: Record<string, string>;
  notice?: { kind: 'info' | 'error'; text: string };
  /** The component the preview shows, instead of the app. */
  componentPreview?: PreviewTarget;
  /** Its props, once read; undefined while reading. */
  componentProps?: ComponentPropsInfo;
  componentPropsError?: string;
  /** What each of its props is set to in the props panel. */
  bindings: Bindings;
  /** Whether the project has the template's NetworkTables store and hooks, which topic bindings use. */
  ntAvailable: boolean;
  /** NetworkTables as the preview sees it. `mock` is whether the project filled it with mock data, so there's no robot. */
  nt?: { connected: boolean; mock?: boolean; address: string; topics: NtTopic[] };
  /** Whether the project has the WPILib WebSocket store (useWpilibWsStore), which simulator bindings use. */
  simAvailable: boolean;
  /** The robot simulator's devices as the preview sees them, through its WebSocket (HALSim WS). */
  sim?: SimState;
  /** The topic or device field being dragged from the topics tree, so props it fits can show it. */
  dragTopic?: DragItem;
  /** The robot the preview connects to, chosen in the Sources tab or the app's own title bar. */
  robot: RobotTarget;
  /** The components of the packages looked at so far: their names, or why they couldn't be listed. Empty while looking. */
  packageComponents: Record<string, { names?: string[]; error?: string }>;
  /** The robot project folder this project is linked to, in the Robot tab (desktop app only). */
  robotProject?: string;
}

/** A project open in a tab. */
export interface OpenProject {
  id: string;
  name: string;
  /** How many of its files have unsaved changes, while it isn't the active project. */
  unsaved: number;
}

/** What's kept of an open project while another is active. */
interface Session {
  /** Unsaved changes: the text in the editor, by path. */
  unsaved: Record<string, string>;
  openTabs: string[];
  activePath?: string;
  componentPreview?: PreviewTarget;
}

/** The simulator on this computer, or a team's robot. */
export interface RobotTarget {
  mode: 'simulation' | 'robot';
  /** Kept when switching to the simulator, so switching back needs no typing. */
  team: number | null;
}

/** The address the NT4 client is given: "localhost", or a team number it turns into the robot's addresses. */
export const robotAddress = (r: RobotTarget) => (r.mode === 'robot' && r.team !== null ? String(r.team) : 'localhost');

/**
 * A component to preview: its file and its name there ('default' for an unnamed default
 * export), or a package such as '@mui/material' and the name it exports it as.
 */
export interface PreviewTarget {
  path: string;
  name: string;
}

const sameTarget = (a?: PreviewTarget, b?: PreviewTarget) => a?.path === b?.path && a?.name === b?.name;

/**
 * A NetworkTables topic: its name, its NT4 type, and a short text of its value. A struct
 * or array value also has its fields, as paths below the topic with short texts of their
 * values ("0/angle/value", "1.571"), and a struct its shape, to match it to props.
 */
export type NtTopic = [key: string, type: string, value: string, fields?: [path: string, value: string][], shape?: Shape];

/**
 * A field of a device the robot simulator reports over its WebSocket: the device's type
 * ("PWM"), the device ("0", "ADXRS450[0]", or "" for DriverStation), the field ("<speed"),
 * a type for its value named as NT4 names them ("double", "boolean[]"; "object" for others),
 * and, as for topics, a short text of the value, its fields and its shape.
 */
export type SimSignal = [
  type: string,
  device: string,
  field: string,
  valueType: string,
  value: string,
  fields?: [path: string, value: string][],
  shape?: Shape,
];

/** The simulator's WebSocket as the preview sees it. `started` is whether the page asked to connect. */
export interface SimState {
  connected: boolean;
  started: boolean;
  address: string;
  signals: SimSignal[];
}

/** Where a prop's value can come from: a NetworkTables topic, or a field of a simulated device. */
export type DataRef = { source: 'nt'; topic: string } | { source: 'sim'; type: string; device: string; field: string };

/** Something dragged from the topics tree: where it comes from, a name for messages, and what its value is. */
export interface DragItem {
  ref: DataRef;
  name: string;
  type: string;
  shape?: Shape;
}

/** How a simulated device's field is named in messages: "PWM 0 › <speed". */
export const simName = (type: string, device: string, field: string) => `${type}${device ? ' ' + device : ''} › ${field}`;

export const ntItem = (t: NtTopic): DragItem => ({ ref: { source: 'nt', topic: t[0] }, name: t[0], type: t[1], shape: t[4] });
export const simItem = (s: SimSignal): DragItem => ({
  ref: { source: 'sim', type: s[0], device: s[1], field: s[2] },
  name: simName(s[0], s[1], s[2]),
  type: s[3],
  shape: s[6],
});

/** The package with the NetworkTables store (useNt4Store) and hooks (useNTValue), as in the template. */
export const NT_PACKAGE = '@frc-web-components/react';
/** The package with the WPILib WebSocket client, which NT_PACKAGE's useWpilibWsStore uses. */
const SIM_CLIENT_PACKAGE = '@frc-web-components/wpilib-ws';
/** Project files with the same store and hooks, in projects made before the package, without their extension. */
const NT_STORE = '/src/store/useNt4Store';
const NT_HOOKS = '/src/store/useNetworktables';
/** The project file whose default export wraps a previewed component, without its extension. */
const PREVIEW_WRAPPER = '/src/preview';
/** The export a copy of a file adds for a component the file doesn't export. */
const EXPOSED_EXPORT = '__fwc_component__';
/** Where that copy goes: next to the file, so its relative imports still work. */
const exposedPath = (path: string) => `${dirname(path) === '/' ? '' : dirname(path)}/__fwc_preview__.${basename(path)}`;
const SOURCE_EXT = ['.tsx', '.ts', '.jsx', '.js'];


const PKG = '/package.json';
const LOCK = '/package-lock.json';
const MAX_CONSOLE = 1000;
/** How many extracted node_modules trees to keep, so switching between open projects doesn't extract them again. */
const KEPT_TREES = 3;

const projectStore = () => host().projects;
/** A folder's name, from its path: a project on disk is named after its folder. */
const lastPart = (path: string) => path.split(/[\\/]/).filter(Boolean).at(-1) ?? path;
const plural = (n: number, one: string, many = one + 's') => `${n} ${n === 1 ? one : many}`;
const slug =(s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'app';
const sortPaths = (paths: Iterable<string>) => [...paths].sort((a, b) => a.localeCompare(b));
const asText = (c: FileContent) => (typeof c === 'string' ? c : decoder.decode(c));
const asBytes = (c: FileContent) => (typeof c === 'string' ? encoder.encode(c) : c);

class Workspace {
  readonly store = new Store<WorkspaceState>({
    ready: false,
    projects: [],
    openProjects: [],
    projectName: '',
    paths: [],
    openTabs: [],
    dirty: [],
    installing: false,
    installMessage: '',
    installWarnings: [],
    building: false,
    buildErrors: [],
    buildWarnings: [],
    previewDoc: '',
    previewKey: 0,
    console: [],
    allowOnline: prefs.get('allowOnline', false),
    available: [],
    packageJson: {},
    installed: {},
    bindings: {},
    ntAvailable: false,
    simAvailable: false,
    robot: prefs.get<RobotTarget>('robot', { mode: 'simulation', team: null }),
    packageComponents: {},
  });

  private files = new Map<string, FileContent>();
  private nodeModules = new Map<string, Uint8Array>();
  private savedVersion = new Map<string, number>();
  private extractedLock = '';
  /** What the editor resolved for a lockfile npm wrote, which it leaves as it is (see install). */
  private ownLock?: { from: string; lock: Lockfile; warnings: string[] };
  /** Extracted node_modules by the lockfile packages they're from, most recently used last. */
  private trees = new Map<string, Map<string, Uint8Array>>();
  /** Open projects other than the active one, by id. */
  private sessions = new Map<string, Session>();
  /** Opening and closing projects, one after another. */
  private projectQueue: Promise<unknown> = Promise.resolve();
  private bundler = new BundlerClient();
  private registry = new Registry(() => this.state.allowOnline);
  private buildQueued = false;
  private consoleId = 0;
  private propsRequest = 0;
  /** The copy of a file that exports a component it doesn't, while one is previewed. */
  private exposed: string | undefined;

  get state() {
    return this.store.get();
  }

  private set(patch: Partial<WorkspaceState>) {
    this.store.set(patch);
  }

  // ---- lifecycle -------------------------------------------------------------

  /** Opens the projects that were open last time, or, the first time in a browser, a new one. */
  async init() {
    window.addEventListener('beforeunload', (e) => {
      if (this.hasUnsaved()) e.preventDefault();
    });
    this.bundler.ready.catch((e) => this.notify('error', `Bundler failed to start: ${errorMessage(e)}`));
    await this.refreshAvailable();
    const store = projectStore();
    const projects = await store.recent();
    this.set({ projects });
    // Before tabs, the editor kept only the last project it had open.
    const last = prefs.get<string | null>('lastProject', null);
    const ids = prefs.get<string[] | null>('openProjects', null) ?? (last ? [last] : projects.slice(0, 1).map((p) => p.id));
    const known = (id: string) => projects.find((p) => p.id === id);
    // A project on disk is looked for when it's opened; one in the browser is either stored or gone.
    const open = ids.filter((id) => store.kind === 'disk' || known(id));
    this.set({ openProjects: open.map((id) => ({ id, name: known(id)?.name ?? lastPart(id), unsaved: 0 })) });
    const active = prefs.get<string | null>('activeProject', null);
    const opened = await this.openFirst(active && open.includes(active) ? [active, ...open.filter((id) => id !== active)] : open);
    if (!opened && store.kind === 'browser' && !projects.length) await this.newProject('My App');
    this.set({ ready: true });
  }

  /** Whether any open project has unsaved changes. */
  hasUnsaved() {
    return this.state.dirty.length > 0 || this.state.openProjects.some((p) => p.unsaved > 0);
  }

  async refreshAvailable() {
    this.set({ available: await this.registry.listAvailable() });
  }

  notify(kind: 'info' | 'error', text: string) {
    this.set({ notice: { kind, text } });
  }

  dismissNotice() {
    this.set({ notice: undefined });
  }

  // ---- projects --------------------------------------------------------------

  /** Versions the editor can install, by package name. */
  private availableVersions(): Record<string, string[]> {
    return Object.fromEntries(this.state.available.map((p) => [p.name, p.versions]));
  }

  /**
   * Creates a project from a template, by its id, or from the given files, and opens it.
   * A project on disk is made in `parent`, or in the store's home folder. Resolves to
   * whether it did.
   */
  async newProject(name: string, from: string | Record<string, FileContent> = DEFAULT_TEMPLATE, parent?: string): Promise<boolean> {
    const store = projectStore();
    let id: string;
    try {
      let files = typeof from === 'string' ? await starterFiles(name, this.availableVersions(), from) : from;
      // On disk, a project is a Vite project that runs on its own, like an exported one.
      if (store.kind === 'disk') files = withStandaloneTooling(files, this.availableVersions());
      id = await store.create(name, files, parent);
    } catch (e) {
      this.notify('error', `Could not create the project: ${errorMessage(e)}`);
      return false;
    }
    this.set({ projects: await store.recent() });
    return this.openProject(id);
  }

  /** Opens a project in a tab, or switches to its tab, and makes it the active one. Resolves to whether it could. */
  openProject(id: string): Promise<boolean> {
    return this.queued(() => this.activate(id, true));
  }

  /** Asks for a project folder on disk and opens it. */
  async openExisting() {
    const id = await projectStore().pickExisting?.();
    if (id) await this.openProject(id);
  }

  /** Runs project switches one at a time: each one waits for the install of the one before. */
  private queued<T>(fn: () => Promise<T>): Promise<T> {
    const run = this.projectQueue.then(fn);
    this.projectQueue = run.catch(() => {});
    return run;
  }

  /** Opens the first of these projects that can be opened. */
  private async openFirst(ids: string[]): Promise<boolean> {
    for (const id of ids) if (await this.queued(() => this.activate(id, false))) return true;
    return false;
  }

  /** Loads a project and makes it the active one. `stash` keeps the active project open in its tab. */
  private async activate(id: string, stash: boolean): Promise<boolean> {
    if (id === this.state.projectId) return true;
    const store = projectStore();
    const name = this.state.openProjects.find((p) => p.id === id)?.name ?? this.state.projects.find((p) => p.id === id)?.name ?? lastPart(id);
    let rec;
    let gone = false;
    try {
      rec = await store.load(id);
      gone = !rec;
      if (!rec) throw new Error(store.kind === 'disk' ? `${id} isn't there any more.` : `“${name}” isn't stored in this browser any more.`);
    } catch (e) {
      this.notify('error', `Could not open the project: ${errorMessage(e)}`);
      // One that's still there stays in the recent list, to try again.
      if (gone) await store.forget?.(id);
      this.set({ openProjects: this.state.openProjects.filter((p) => p.id !== id), projects: await store.recent() });
      this.saveOpenList();
      return false;
    }
    if (stash) this.stash();
    this.load(id, rec);
    this.set({ projects: await store.recent() });
    await this.install();
    return true;
  }

  /** Keeps the active project's unsaved changes, and where it was, while another project is active. */
  private stash() {
    const { projectId, dirty, openTabs, activePath, componentPreview } = this.state;
    if (!projectId) return;
    const unsaved: Record<string, string> = {};
    for (const p of dirty) {
      const model = getModel(p);
      if (model) unsaved[p] = model.getValue();
    }
    this.sessions.set(projectId, { unsaved, openTabs, activePath, componentPreview });
    this.setOpen(projectId, { unsaved: Object.keys(unsaved).length });
  }

  /** Makes a project the active one, from its stored files and, if it was open, its session. */
  private load(id: string, rec: { name: string; files: Record<string, FileContent> }) {
    const session = this.sessions.get(id);
    this.sessions.delete(id);
    disposeAllModels();
    this.savedVersion.clear();
    this.files = new Map(Object.entries(rec.files).filter(([p]) => !isNodeModules(p)));
    for (const [path, content] of this.files) if (typeof content === 'string') this.trackModel(path, content);
    const tabs = (session?.openTabs ?? prefs.get<string[]>(`tabs:${id}`, [])).filter((p) => this.files.has(p));
    const openTabs = tabs.length ? tabs : ['/src/App.tsx', '/src/main.tsx'].filter((p) => this.files.has(p)).slice(0, 1);
    const activePath = session?.activePath && openTabs.includes(session.activePath) ? session.activePath : openTabs[0];
    const open = this.state.openProjects;
    const entry = { id, name: rec.name, unsaved: 0 };
    this.extractedLock = '';
    this.set({
      projectId: id,
      projectName: rec.name,
      openProjects: open.some((p) => p.id === id) ? open.map((p) => (p.id === id ? entry : p)) : [...open, entry],
      paths: sortPaths(this.files.keys()),
      openTabs,
      activePath,
      dirty: [],
      buildErrors: [],
      buildWarnings: [],
      console: [],
      installError: undefined,
      installWarnings: [],
      componentPreview: undefined,
      componentProps: undefined,
      componentPropsError: undefined,
      bindings: {},
      nt: undefined,
      sim: undefined,
      robotProject: prefs.get<string | null>(`robotProject:${id}`, null) ?? undefined,
    });
    // The preview shows the component it showed when the project was last active.
    const preview = session?.componentPreview;
    if (preview && (isPackagePath(preview.path) || this.files.has(preview.path))) {
      this.set({ componentPreview: preview, bindings: prefs.get<Bindings>(this.bindingsKey(preview), {}) });
    }
    // Unsaved changes go back in the editor, which marks their files dirty.
    for (const [path, text] of Object.entries(session?.unsaved ?? {})) getModel(path)?.setValue(text);
    this.saveOpenList();
  }

  /** Leaves no project active, after closing the last one. */
  private unload() {
    disposeAllModels();
    this.savedVersion.clear();
    this.files = new Map();
    this.set({
      projectId: undefined,
      projectName: '',
      paths: [],
      openTabs: [],
      activePath: undefined,
      dirty: [],
      buildErrors: [],
      buildWarnings: [],
      buildTimeMs: undefined,
      previewDoc: '',
      console: [],
      installError: undefined,
      installWarnings: [],
      componentPreview: undefined,
      componentProps: undefined,
      componentPropsError: undefined,
      bindings: {},
      nt: undefined,
      sim: undefined,
      robotProject: undefined,
      packageJson: {},
      installed: {},
    });
    this.saveOpenList();
  }

  private setOpen(id: string, patch: Partial<OpenProject>) {
    this.set({ openProjects: this.state.openProjects.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  }

  /** Remembers the open projects, to open them again next time. */
  private saveOpenList() {
    prefs.set(
      'openProjects',
      this.state.openProjects.map((p) => p.id),
    );
    prefs.set('activeProject', this.state.projectId ?? null);
  }

  /**
   * Closes a project's tab, the active project's by default. With unsaved changes, it
   * asks whether to save them first. Resolves to whether it closed.
   */
  async closeProject(id = this.state.projectId): Promise<boolean> {
    const entry = this.state.openProjects.find((p) => p.id === id);
    if (!id || !entry) return false;
    const active = id === this.state.projectId;
    const unsaved = active ? this.state.dirty.length : entry.unsaved;
    if (unsaved) {
      const answer = await askChoice(
        `Save the changes to “${entry.name}”?`,
        ['Cancel', "Don't save", 'Save'],
        `${plural(unsaved, 'file has', 'files have')} unsaved changes. If you don't save them, they're lost.`,
      );
      if (answer === null || answer === 'Cancel') return false;
      if (answer === 'Save' && !(await (active ? this.save() : this.saveSession(id)))) return false;
    }
    await this.queued(() => this.drop(id));
    return true;
  }

  /** Closes a project's tab without asking. Another open project becomes the active one. */
  private async drop(id: string) {
    const open = this.state.openProjects;
    const i = open.findIndex((p) => p.id === id);
    if (i === -1) return;
    const rest = open.filter((p) => p.id !== id);
    this.sessions.delete(id);
    this.set({ openProjects: rest });
    if (id !== this.state.projectId) return this.saveOpenList();
    this.unload();
    // The tab that takes its place, then the others.
    const next = rest.slice(Math.min(i, rest.length - 1)).concat(rest.slice(0, Math.min(i, rest.length - 1)));
    for (const p of next) if (await this.activate(p.id, false)) return;
  }

  /** Saves an open project's unsaved changes while another project is active. */
  private async saveSession(id: string): Promise<boolean> {
    const session = this.sessions.get(id);
    if (!session || !Object.keys(session.unsaved).length) return true;
    const store = projectStore();
    try {
      const rec = await store.load(id);
      if (!rec) throw new Error("it isn't there any more");
      const files = new Map(Object.entries(rec.files));
      for (const [path, text] of Object.entries(session.unsaved)) files.set(path, text);
      await store.write(id, rec.name, files, { write: Object.keys(session.unsaved), remove: [] });
    } catch (e) {
      this.notify('error', `Could not save “${lastPart(id)}”: ${errorMessage(e)}`);
      return false;
    }
    session.unsaved = {};
    this.setOpen(id, { unsaved: 0 });
    return true;
  }

  /** Saves every open project's unsaved changes. */
  async saveAll(): Promise<boolean> {
    let ok = !this.state.dirty.length || (await this.save());
    for (const id of this.sessions.keys()) ok = (await this.saveSession(id)) && ok;
    return ok;
  }

  /** Renames the active project. On disk, that renames its folder. */
  async renameProject(rawName: string) {
    const id = this.state.projectId;
    const name = rawName.trim();
    if (!id || !name) return;
    const store = projectStore();
    let renamed: string;
    try {
      renamed = await store.rename(id, name);
    } catch (e) {
      return this.notify('error', `Could not rename the project: ${errorMessage(e)}`);
    }
    const shown = store.kind === 'disk' ? lastPart(renamed) : name;
    if (renamed !== id) prefs.moveProject(id, renamed);
    this.set({
      projectId: renamed,
      projectName: shown,
      openProjects: this.state.openProjects.map((p) => (p.id === id ? { ...p, id: renamed, name: shown } : p)),
      projects: await store.recent(),
    });
    this.saveOpenList();
  }

  /** Deletes a project from the browser's storage, closing it first. */
  async deleteProject(id: string) {
    const store = projectStore();
    if (!store.delete) return;
    await this.queued(() => this.drop(id));
    await store.delete(id);
    this.set({ projects: await store.recent() });
  }

  /** Shows the active project's folder in the system's file manager. */
  revealProject() {
    const id = this.state.projectId;
    if (id) void projectStore().reveal?.(id);
  }

  /**
   * Stores the active project's files. `change` names those written and removed, so a
   * project on disk writes only those. Resolves to whether it could, after saying why not.
   */
  private async persist(change?: { write?: string[]; remove?: string[] }): Promise<boolean> {
    const { projectId, projectName } = this.state;
    if (!projectId) return false;
    const store = projectStore();
    try {
      await store.write(projectId, projectName, this.files, change ? { write: change.write ?? [], remove: change.remove ?? [] } : null);
    } catch (e) {
      this.notify('error', `Could not save “${projectName}”: ${errorMessage(e)}`);
      return false;
    }
    this.set({ projects: await store.recent() });
    return true;
  }

  // ---- models & dirty tracking ----------------------------------------------

  private trackModel(path: string, content: string) {
    const existed = !!getModel(path);
    const model = upsertModel(path, content);
    this.savedVersion.set(path, model.getAlternativeVersionId());
    if (!existed) {
      model.onDidChangeContent(() => {
        const dirty = model.getAlternativeVersionId() !== this.savedVersion.get(path);
        const has = this.state.dirty.includes(path);
        if (dirty && !has) this.set({ dirty: [...this.state.dirty, path] });
        else if (!dirty && has) this.set({ dirty: this.state.dirty.filter((p) => p !== path) });
      });
    }
    if (this.state.dirty.includes(path)) this.set({ dirty: this.state.dirty.filter((p) => p !== path) });
  }

  /** Writes a file as saved (updating its model) without triggering a build. */
  private putFile(path: string, content: FileContent) {
    this.files.set(path, content);
    if (typeof content === 'string') this.trackModel(path, content);
    if (!this.state.paths.includes(path)) this.set({ paths: sortPaths([...this.state.paths, path]) });
  }

  fileContent(path: string): FileContent | undefined {
    return this.files.get(path);
  }

  // ---- tabs -----------------------------------------------------------------

  /**
   * Opens a project file, or a file in node_modules that the editor has loaded, such as
   * the .d.ts of a definition, read-only. Returns whether it could.
   */
  openFile(path: string, line?: number, column?: number): boolean {
    if (!this.files.has(path) && !(isNodeModules(path) && getModel(path))) return false;
    const openTabs = this.state.openTabs.includes(path) ? this.state.openTabs : [...this.state.openTabs, path];
    this.set({ openTabs, activePath: path });
    prefs.set(`tabs:${this.state.projectId}`, openTabs);
    if (line) setTimeout(() => revealPosition(line, column), 0);
    return true;
  }

  closeTab(path: string) {
    if (this.state.dirty.includes(path) && !confirm(`Discard unsaved changes to ${path}?`)) return;
    if (this.state.dirty.includes(path)) {
      const saved = this.files.get(path);
      if (typeof saved === 'string') this.trackModel(path, saved);
    }
    const i = this.state.openTabs.indexOf(path);
    const openTabs = this.state.openTabs.filter((p) => p !== path);
    const activePath = this.state.activePath === path ? openTabs[Math.min(i, openTabs.length - 1)] : this.state.activePath;
    this.set({ openTabs, activePath });
    prefs.set(`tabs:${this.state.projectId}`, openTabs);
    // A node_modules file's model is a copy TypeScript also reads; it's made again when needed.
    if (isNodeModules(path)) disposeModel(path);
  }

  // ---- save / build ---------------------------------------------------------

  /**
   * Saves the active project's dirty files, then rebuilds (or reinstalls if package.json
   * changed). Resolves to whether they were stored; when they weren't, they stay dirty,
   * and the preview is still built from them.
   */
  async save(): Promise<boolean> {
    if (!this.state.projectId) return false;
    const changed: [path: string, version: number][] = [];
    for (const path of this.state.dirty) {
      const model = getModel(path);
      if (!model) continue;
      this.files.set(path, model.getValue());
      changed.push([path, model.getAlternativeVersionId()]);
    }
    const paths = changed.map(([p]) => p);
    const stored = !changed.length || (await this.persist({ write: paths }));
    if (stored) {
      for (const [path, version] of changed) this.savedVersion.set(path, version);
      // A file edited again while it was being stored stays dirty.
      this.set({ dirty: this.state.dirty.filter((p) => getModel(p)?.getAlternativeVersionId() !== this.savedVersion.get(p)) });
    }
    if (paths.includes(PKG)) await this.install();
    else {
      await this.bundler.write(paths.map((p) => [p, this.files.get(p)!]));
      await this.rebuild();
    }
    return stored;
  }

  async rebuild() {
    if (this.state.building) {
      this.buildQueued = true;
      return;
    }
    const previewed = this.state.componentPreview;
    if (previewed && !isPackagePath(previewed.path) && !this.files.has(previewed.path)) {
      this.set({ componentPreview: undefined, componentProps: undefined, componentPropsError: undefined, bindings: {}, nt: undefined, sim: undefined });
    }
    const component = this.state.componentPreview;
    let found: FoundComponent | undefined;
    // A package's component is imported by the name it's exported as; the build says if there's none.
    if (component && isPackagePath(component.path)) found = this.found(component);
    else if (component) {
      // Built from the saved file, like the rest of the preview.
      const saved = asText(this.files.get(component.path)!);
      found = findComponents(saved).find((c) => c.name === component.name);
      if (!found) {
        const label = componentLabel(component.path, component.name);
        const unsaved = findComponents(getModel(component.path)?.getValue() ?? '').some((c) => c.name === component.name);
        const text = unsaved
          ? `Save ${component.path} to preview ${label}: the saved file doesn't have it yet.`
          : `${component.path} doesn't have a component named ${label} any more. Preview another one, or press "Show app".`;
        this.set({ buildErrors: [{ text }] });
        return;
      }
    }
    const store = this.ntModules()?.store;
    const simStore = this.simStore();
    const ntAvailable = !!store;
    const simAvailable = !!simStore;
    if (ntAvailable !== this.state.ntAvailable || simAvailable !== this.state.simAvailable) this.set({ ntAvailable, simAvailable });
    const appEntryPath = findEntry(this.files);
    // The app is built from a wrapper that also reports its topics and simulated devices to the editor.
    const entry = component ? HARNESS_PATH : appEntryPath && (store || simStore) ? APP_PATH : appEntryPath;
    if (!entry) {
      this.set({ buildErrors: [{ text: 'No entry point. Add <script type="module" src="/src/main.tsx"> to index.html or create src/main.tsx.' }] });
      return;
    }
    this.set({ building: true });
    try {
      await this.bundler.ready;
      // A component that isn't exported is previewed from a copy of its file that exports it.
      const exposed = component && !found!.exportName ? exposedPath(component.path) : undefined;
      if (this.exposed && this.exposed !== exposed) await this.bundler.write([[this.exposed, null]]);
      this.exposed = exposed;
      if (component && exposed) {
        const source = asText(this.files.get(component.path)!);
        await this.bundler.write([[exposed, `${source}\n;export { ${component.name} as ${EXPOSED_EXPORT} };\n`]]);
      }
      if (component) {
        const source = harnessEntry({
          componentPath: exposed ?? component.path,
          exportName: exposed ? EXPOSED_EXPORT : found!.exportName!,
          label: `${componentLabel(component.path, component.name)} in ${component.path}`,
          wrapperPath: this.projectFile(PREVIEW_WRAPPER),
          store,
          simStore,
          bindings: this.previewBindings(),
          address: robotAddress(this.state.robot),
        });
        await this.bundler.write([[HARNESS_PATH, source]]);
      } else if (entry === APP_PATH) {
        await this.bundler.write([[APP_PATH, appEntry(appEntryPath!, { store, sim: simStore, settings: this.packageExport('useConnectionSettings') })]]);
      }
      const r = await this.bundler.build(entry, 'development');
      // Messages about the copy are about the file: the copy only adds a line at the end.
      const real = <T extends { file?: string }>(m: T): T => (exposed && m.file === exposed ? { ...m, file: component!.path } : m);
      const patch: Partial<WorkspaceState> = { buildErrors: r.errors.map(real), buildWarnings: r.warnings.map(real), buildTimeMs: r.timeMs };
      if (r.ok && r.js) {
        const js = decoder.decode(r.files.find((f) => f.path === r.js)!.contents);
        const cssFile = r.css ? r.files.find((f) => f.path === r.css) : undefined;
        patch.previewDoc = previewDocument(this.files, PREVIEW_RUNTIME, js, cssFile && decoder.decode(cssFile.contents));
        patch.previewKey = this.state.previewKey + 1;
        patch.console = [];
      }
      this.set(patch);
    } catch (e) {
      this.set({ buildErrors: [{ text: errorMessage(e) }] });
    } finally {
      this.set({ building: false });
    }
    // Props are read again after each build, since saving may have changed them.
    if (component) void this.readProps(component);
    if (this.buildQueued) {
      this.buildQueued = false;
      await this.rebuild();
    }
  }

  // ---- component preview ----------------------------------------------------

  /** The project file at `base` plus a source extension, if there is one. */
  private projectFile(base: string): string | undefined {
    return SOURCE_EXT.map((ext) => base + ext).find((p) => this.files.has(p));
  }

  /** Where the project's NetworkTables store and its `useNTValue` hook come from, if it has them. */
  private ntModules(): { store: StoreImport; hooks: string } | undefined {
    // A project's own copy comes first: it's the store the project's components use.
    const store = this.projectFile(NT_STORE);
    const hooks = this.projectFile(NT_HOOKS);
    if (store && hooks) return { store: { from: store, name: 'default' }, hooks };
    if (this.nodeModules.has(`/node_modules/${NT_PACKAGE}/package.json`)) {
      return { store: { from: NT_PACKAGE, name: 'useNt4Store' }, hooks: NT_PACKAGE };
    }
    return undefined;
  }

  /** Where the WPILib WebSocket store comes from, if the project has it: the package, from the version that added it. */
  private simStore(): StoreImport | undefined {
    if (!this.nodeModules.has(`/node_modules/${SIM_CLIENT_PACKAGE}/package.json`)) return undefined;
    return this.packageExport('useWpilibWsStore');
  }

  /** An export of the installed NT_PACKAGE, if its version has it. */
  private packageExport(name: string): StoreImport | undefined {
    const index = this.nodeModules.get(`/node_modules/${NT_PACKAGE}/dist/index.js`);
    return index && new RegExp(`\\b${name}\\b`).test(decoder.decode(index)) ? { from: NT_PACKAGE, name } : undefined;
  }

  // Without a name for a default export, which is how the first version saved them.
  private bindingsKey(t: PreviewTarget) {
    return `bindings:${this.state.projectId}:${t.path}${t.name === 'default' || this.isDefaultExport(t) ? '' : '#' + t.name}`;
  }

  private isDefaultExport(t: PreviewTarget) {
    return this.found(t)?.exportName === 'default';
  }

  /** The components a file declares, as the editor shows it now, saved or not, or those a package exports, once looked up. */
  componentsIn(path: string): FoundComponent[] {
    if (isPackagePath(path)) return (this.state.packageComponents[path]?.names ?? []).map((name) => ({ name, exportName: name, line: 0 }));
    const content = this.files.get(path);
    if (!canHoldComponents(path) || content === undefined) return [];
    return findComponents(getModel(path)?.getValue() ?? asText(content));
  }

  /** The component as the file in the editor declares it now. */
  found(t: PreviewTarget): FoundComponent | undefined {
    if (isPackagePath(t.path)) return { name: t.name, exportName: t.name, line: 0 };
    return this.componentsIn(t.path).find((c) => c.name === t.name);
  }

  /** Whether an installed package can export React components: React itself, or a package that depends on it. */
  mayHaveComponents(name: string): boolean {
    if (name === 'react') return true;
    const data = this.nodeModules.get(`/node_modules/${name}/package.json`);
    if (!data) return false;
    try {
      const pkg = JSON.parse(decoder.decode(data)) as { dependencies?: Record<string, string>; peerDependencies?: Record<string, string> };
      return !!(pkg.dependencies?.react ?? pkg.peerDependencies?.react);
    } catch {
      return false;
    }
  }

  /** Looks up the components a package exports, for componentsIn, once per install. */
  async loadPackageComponents(specifier: string) {
    if (this.state.packageComponents[specifier]) return;
    const set = (v: { names?: string[]; error?: string }) => this.set({ packageComponents: { ...this.state.packageComponents, [specifier]: v } });
    set({});
    try {
      const names = await findComponentExports(specifier);
      set(names.length ? { names } : { error: `Found no components in ${specifier}. Components are read from a package's types, so a package without them has none.` });
    } catch (e) {
      set({ error: errorMessage(e) });
    }
  }

  /**
   * The component that `name` stands for in a file: one declared there, or one imported
   * from another file or from a package.
   */
  componentNamed(path: string, name: string): PreviewTarget | undefined {
    if (!isComponentName(name)) return undefined;
    const content = this.files.get(path);
    if (content === undefined) return undefined;
    const source = getModel(path)?.getValue() ?? asText(content);
    if (canHoldComponents(path) && findComponents(source).some((c) => c.name === name)) return { path, name };
    const imported = findImports(source).find((i) => i.local === name);
    if (!imported) return undefined;
    if (!/^[./]/.test(imported.from)) return { path: imported.from, name: imported.imported };
    const file = this.resolveImport(path, imported.from);
    const c = file && this.componentsIn(file).find((c) => c.exportName === imported.imported);
    return file && c ? { path: file, name: c.name } : undefined;
  }

  /** The project file a relative import in `from` refers to. */
  private resolveImport(from: string, specifier: string): string | undefined {
    const base = normalize((specifier.startsWith('/') ? '' : dirname(from) + '/') + specifier);
    const candidates = [base, ...SOURCE_EXT.map((ext) => base + ext), ...SOURCE_EXT.map((ext) => `${base}/index${ext}`)];
    return candidates.find((p) => this.files.has(p) && canHoldComponents(p));
  }

  /** Previews a component, or the whole app when `target` is undefined. */
  async previewComponent(target: PreviewTarget | undefined) {
    if (sameTarget(target, this.state.componentPreview)) return;
    this.set({
      componentPreview: target,
      componentProps: undefined,
      componentPropsError: undefined,
      bindings: target ? prefs.get<Bindings>(this.bindingsKey(target), {}) : {},
      nt: undefined,
      sim: undefined,
    });
    await this.rebuild();
  }

  private async readProps(target: PreviewTarget) {
    const request = ++this.propsRequest;
    try {
      const found = this.found(target);
      if (!found) throw new Error(`${target.path} has no component named ${componentLabel(target.path, target.name)}`);
      const info = await readComponentProps({ path: target.path, name: target.name, exportName: found.exportName });
      if (request !== this.propsRequest || !sameTarget(target, this.state.componentPreview)) return;
      // The first time, required props start with a value, so the component can render.
      const bindings = { ...this.state.bindings };
      if (!this.state.componentProps) for (const p of info.props) if (!p.optional && !bindings[p.name]) bindings[p.name] = { mode: 'value', value: emptyValue(p) };
      this.set({ componentProps: info, componentPropsError: undefined, bindings });
      prefs.set(this.bindingsKey(target), bindings);
    } catch (e) {
      if (request === this.propsRequest && sameTarget(target, this.state.componentPreview)) {
        this.set({ componentPropsError: `Could not read the props: ${errorMessage(e)}` });
      }
    }
  }

  /** Sets what a prop of the previewed component is bound to; undefined unsets it. */
  setBinding(name: string, binding: Binding | undefined) {
    const target = this.state.componentPreview;
    if (!target) return;
    const bindings = { ...this.state.bindings };
    if (binding) bindings[name] = binding;
    else delete bindings[name];
    this.set({ bindings });
    prefs.set(this.bindingsKey(target), bindings);
  }

  /**
   * The bindings in the form the preview harness reads. Null while the props are being
   * read, since a required prop without its starting value could make the component throw.
   */
  previewBindings(): Record<string, HarnessBinding> | null {
    const { componentProps, componentPropsError } = this.state;
    if (!componentProps && !componentPropsError) return null;
    return harnessBindings(this.state.bindings, componentProps?.props);
  }

  /** What the preview reports: its NetworkTables topics and its simulated devices. */
  setData(nt: WorkspaceState['nt'], sim: SimState | undefined) {
    this.set({ nt, sim });
  }

  /** Changes the robot the preview connects to, without a rebuild. */
  setRobot(robot: RobotTarget) {
    if (robot.mode === 'robot' && robot.team === null) return;
    if (robot.mode === this.state.robot.mode && robot.team === this.state.robot.team) return;
    this.set({ robot });
    prefs.set('robot', robot);
  }

  setDragTopic(dragTopic: DragItem | undefined) {
    if (dragTopic !== this.state.dragTopic) this.set({ dragTopic });
  }

  /** Where "Save as file" suggests putting the generated component. */
  suggestedComponentPath(): string | undefined {
    const t = this.state.componentPreview;
    // A package's component is wrapped in a file in src.
    return t && defaultTargetPath(isPackagePath(t.path) ? '/src/index.tsx' : t.path, componentLabel(t.path, t.name), (p) => this.files.has(p));
  }

  /** The previewed component with its bindings, as a component to save at `targetPath`. */
  componentCode(targetPath = this.suggestedComponentPath()): string {
    const { componentPreview, componentProps, bindings } = this.state;
    if (!componentPreview || !componentProps || !targetPath) return '';
    return generateComponent({
      componentPath: componentPreview.path,
      componentName: componentLabel(componentPreview.path, componentPreview.name),
      exportName: this.found(componentPreview)?.exportName,
      targetPath,
      props: componentProps.props,
      bindings,
      hooksModule: this.ntModules()?.hooks ?? NT_PACKAGE,
      simModule: NT_PACKAGE,
    });
  }

  async saveComponentCode(rawPath: string) {
    const path = normalize(rawPath);
    if (!/\.[jt]sx$/.test(path)) return this.notify('error', 'Give the file a .tsx name');
    await this.createFile(path, this.componentCode(path));
  }

  // ---- packages -------------------------------------------------------------

  private readPackageJson(): PackageJson {
    const model = getModel(PKG);
    const text = model ? model.getValue() : this.files.has(PKG) ? asText(this.files.get(PKG)!) : '{}';
    try {
      return JSON.parse(text) as PackageJson;
    } catch (e) {
      throw new Error(`package.json is not valid JSON: ${errorMessage(e)}`);
    }
  }

  private readLock(): Lockfile | undefined {
    const c = this.files.get(LOCK);
    if (c === undefined) return undefined;
    try {
      return JSON.parse(asText(c)) as Lockfile;
    } catch {
      return undefined;
    }
  }

  /**
   * Resolves (if package.json changed, or the registry has a different build of a locked
   * version), extracts node_modules, updates types, rebuilds.
   */
  async install(force = false) {
    this.set({ installing: true, installError: undefined, installMessage: 'Reading package.json' });
    const progress = (installMessage: string) => this.set({ installMessage });
    try {
      if (!this.state.available.length) await this.refreshAvailable(); // the registry index failed to load earlier
      // A project on disk lists its build tools (vite, ...) for npm; the preview doesn't need them.
      const skip = toolingNames(this.availableVersions());
      const pkg = withoutDevDeps(this.readPackageJson(), skip);
      let lock = this.readLock();
      let warnings: string[] = this.state.installWarnings;
      const matches = lockMatches(pkg, lock, skip);
      if (force || !matches || (await lockIsStale(reachableLock(lock!, pkg), this.registry))) {
        // npm, run in a project on disk, picks versions the editor's registry may not have.
        // The editor then resolves its own, but keeps them to itself while package.json
        // still matches the lockfile: writing them would undo the npm install.
        const lockFile = asText(this.files.get(LOCK) ?? '');
        const keepFile = !force && matches && projectStore().kind === 'disk';
        if (keepFile && this.ownLock?.from === lockFile) ({ lock, warnings } = this.ownLock);
        else {
          const r = await resolveTree(pkg, this.registry, force ? undefined : lock, progress);
          lock = r.lock;
          warnings = r.warnings;
          if (keepFile) this.ownLock = { from: lockFile, lock, warnings };
          else {
            this.putFile(LOCK, JSON.stringify(lock, null, 2) + '\n');
            await this.persist({ write: [LOCK] });
          }
        }
      }
      // A lockfile npm wrote also has the build tools, and what they need.
      const tree = reachableLock(lock!, pkg);
      const lockText = JSON.stringify(tree.packages);
      if (lockText !== this.extractedLock) {
        let nodeModules = this.trees.get(lockText);
        if (!nodeModules) nodeModules = await extractTree(tree, this.registry, progress);
        // Most recently used last; the first goes when there are too many.
        this.trees.delete(lockText);
        this.trees.set(lockText, nodeModules);
        if (this.trees.size > KEPT_TREES) this.trees.delete(this.trees.keys().next().value!);
        this.nodeModules = nodeModules;
        this.extractedLock = lockText;
        progress('Loading type definitions');
        setNodeModulesTypes(this.nodeModules);
        this.set({ packageComponents: {} });
      }
      await this.bundler.write([...this.files, ...this.nodeModules], true);
      this.set({ packageJson: pkg, installed: installedVersions(tree), installWarnings: warnings });
    } catch (e) {
      this.set({ installError: errorMessage(e) });
      // Still sync source files so the build reports what is missing.
      await this.bundler.write([...this.files, ...this.nodeModules], true);
    } finally {
      this.set({ installing: false, installMessage: '' });
    }
    await this.rebuild();
  }

  async addPackage(name: string, range: string, dev = false) {
    try {
      const pkg = this.readPackageJson();
      const section = dev ? 'devDependencies' : 'dependencies';
      const other = dev ? 'dependencies' : 'devDependencies';
      if (pkg[other]) delete pkg[other]![name];
      pkg[section] = Object.fromEntries(Object.entries({ ...(pkg[section] ?? {}), [name]: range }).sort(([a], [b]) => a.localeCompare(b)));
      this.putFile(PKG, JSON.stringify(pkg, null, 2) + '\n');
      await this.persist({ write: [PKG] });
      await this.install();
    } catch (e) {
      this.set({ installError: errorMessage(e) });
    }
  }

  async removePackage(name: string) {
    try {
      const pkg = this.readPackageJson();
      if (pkg.dependencies) delete pkg.dependencies[name];
      if (pkg.devDependencies) delete pkg.devDependencies[name];
      this.putFile(PKG, JSON.stringify(pkg, null, 2) + '\n');
      await this.persist({ write: [PKG] });
      await this.install();
    } catch (e) {
      this.set({ installError: errorMessage(e) });
    }
  }

  async importTarballs(list: FileList | File[]) {
    const done: string[] = [];
    const failed: string[] = [];
    for (const file of Array.from(list)) {
      try {
        done.push(await this.registry.importTarball(new Uint8Array(await file.arrayBuffer())));
      } catch (e) {
        failed.push(`${file.name}: ${errorMessage(e)}`);
      }
    }
    await this.refreshAvailable();
    if (failed.length) this.notify('error', `Import failed:\n${failed.join('\n')}`);
    else this.notify('info', `Imported ${done.join(', ')}`);
  }

  setAllowOnline(allowOnline: boolean) {
    prefs.set('allowOnline', allowOnline);
    this.set({ allowOnline });
  }

  searchOnline(text: string) {
    return this.registry.searchOnline(text);
  }

  // ---- file operations ------------------------------------------------------

  async createFile(rawPath: string, content: FileContent = '') {
    const path = normalize(rawPath);
    if (isNodeModules(path)) return this.notify('error', 'node_modules is managed by the package manager');
    if (this.files.has(path)) return this.notify('error', `${path} already exists`);
    this.putFile(path, content);
    await this.persist({ write: [path] });
    await this.bundler.write([[path, content]]);
    if (typeof content === 'string') this.openFile(path);
  }

  async uploadFiles(dir: string, list: FileList) {
    const written: string[] = [];
    for (const f of Array.from(list)) {
      const path = normalize(`${dir}/${f.name}`);
      const bytes = new Uint8Array(await f.arrayBuffer());
      const content = isTextPath(path) ? decoder.decode(bytes) : bytes;
      this.putFile(path, content);
      written.push(path);
      await this.bundler.write([[path, content]]);
    }
    await this.persist({ write: written });
    await this.rebuild();
  }

  /** Deletes a file, or a folder (every file under the prefix). */
  async deletePath(path: string) {
    const targets = [...this.files.keys()].filter((p) => p === path || p.startsWith(path + '/'));
    for (const p of targets) {
      this.files.delete(p);
      disposeModel(p);
      this.savedVersion.delete(p);
    }
    const gone = new Set(targets);
    const openTabs = this.state.openTabs.filter((p) => !gone.has(p));
    this.set({
      paths: this.state.paths.filter((p) => !gone.has(p)),
      dirty: this.state.dirty.filter((p) => !gone.has(p)),
      openTabs,
      activePath: gone.has(this.state.activePath ?? '') ? openTabs[0] : this.state.activePath,
    });
    await this.persist({ remove: targets });
    await this.bundler.write(targets.map((p) => [p, null]));
    if (gone.has(PKG)) await this.install();
    else await this.rebuild();
  }

  async renamePath(from: string, rawTo: string) {
    const to = normalize(rawTo);
    if (to === from) return;
    const moves = [...this.files.keys()]
      .filter((p) => p === from || p.startsWith(from + '/'))
      .map((p) => [p, to + p.slice(from.length)] as const);
    if (moves.some(([, dst]) => this.files.has(dst))) return this.notify('error', `${to} already exists`);
    const writes: [string, FileContent | null][] = [];
    for (const [src, dst] of moves) {
      const content = this.files.get(src)!;
      const unsaved = this.state.dirty.includes(src) ? getModel(src)?.getValue() : undefined;
      this.files.delete(src);
      disposeModel(src);
      this.savedVersion.delete(src);
      this.putFile(dst, content);
      if (unsaved !== undefined) getModel(dst)?.setValue(unsaved);
      writes.push([src, null], [dst, content]);
    }
    const map = new Map<string, string>(moves);
    const openTabs = this.state.openTabs.map((p) => map.get(p) ?? p);
    this.set({
      paths: sortPaths(this.files.keys()),
      dirty: this.state.dirty.filter((p) => !map.has(p)).concat(moves.filter(([s]) => this.state.dirty.includes(s)).map(([, d]) => d)),
      openTabs,
      activePath: map.get(this.state.activePath ?? '') ?? this.state.activePath,
    });
    const previewed = this.state.componentPreview;
    const moved = previewed && map.get(previewed.path);
    if (previewed && moved) {
      const target = { ...previewed, path: moved };
      this.set({ componentPreview: target });
      prefs.set(this.bindingsKey(target), this.state.bindings);
    }
    await this.persist({ write: moves.map(([, dst]) => dst), remove: moves.map(([src]) => src) });
    await this.bundler.write(writes);
    await this.rebuild();
  }

  // ---- console --------------------------------------------------------------

  log(level: ConsoleLevel, text: string) {
    const list = this.state.console;
    const last = list[list.length - 1];
    if (last && last.level === level && last.text === text) {
      this.set({ console: [...list.slice(0, -1), { ...last, count: last.count + 1 }] });
      return;
    }
    const next = [...list, { id: ++this.consoleId, level, text, count: 1 }];
    this.set({ console: next.length > MAX_CONSOLE ? next.slice(-MAX_CONSOLE) : next });
  }

  clearConsole() {
    this.set({ console: [] });
  }

  // ---- export / import ------------------------------------------------------

  /**
   * Production build as a static site: index.html, its JS and CSS, assets/ and the
   * public/ files, by path. Null when it can't build, after saying why.
   */
  private async buildSite(action: string): Promise<Record<string, Uint8Array> | null> {
    if (this.state.dirty.length) await this.save();
    const entry = findEntry(this.files);
    if (!entry) {
      this.notify('error', 'No entry point to build');
      return null;
    }
    await this.bundler.ready;
    const r = await this.bundler.build(entry, 'production');
    if (!r.ok || !r.js) {
      this.set({ buildErrors: r.errors });
      this.notify('error', `${action} failed: fix the build errors first`);
      return null;
    }
    const site: Record<string, Uint8Array> = {};
    for (const [p, c] of this.files) if (p.startsWith('/public/')) site[p.slice('/public/'.length)] = asBytes(c);
    for (const f of r.files) site[f.path] = f.contents;
    site['index.html'] = strToU8(exportDocument(this.files, r.js, r.css));
    return site;
  }

  /** Production build zipped as a static site. */
  async exportSite() {
    try {
      const site = await this.buildSite('Export');
      if (!site || !(await this.saveZip(`${slug(this.state.projectName)}-site.zip`, zipSync(site, { level: 6 })))) return;
      const kb = Object.values(site).reduce((n, b) => n + b.length, 0) / 1024;
      this.notify('info', `Exported ${Object.keys(site).length} files (${kb.toFixed(0)} KB)`);
    } catch (e) {
      this.notify('error', `Export failed: ${errorMessage(e)}`);
    }
  }

  // ---- robot project (desktop app) -------------------------------------------

  /** Links this project to a robot project folder, or unlinks it. */
  linkRobotProject(folder: string | undefined) {
    if (!this.state.projectId) return;
    prefs.set(`robotProject:${this.state.projectId}`, folder ?? null);
    this.set({ robotProject: folder });
  }

  /** Copies the production build into its folder in the linked robot project's deploy folder. True when it did. */
  async copyDashboardToRobot(): Promise<boolean> {
    const folders = host().folders;
    const root = this.state.robotProject;
    if (!folders || !root) return false;
    try {
      const site = await this.buildSite('Copy');
      if (!site) return false;
      const dir = await copyDashboard(folders, root, site, { project: this.state.projectName, version: APP_VERSION });
      this.notify('info', `Copied the dashboard (${Object.keys(site).length} files) to ${dir}/`);
      return true;
    } catch (e) {
      this.notify('error', `Could not copy the dashboard: ${errorMessage(e)}`);
      return false;
    }
  }

  /**
   * Source zip that runs on its own with `npm install && npm run dev` (or `npm run build`):
   * the template's scripts, build tooling and vite config are added where the project
   * has none. package-lock.json pins what the editor installed; npm adds the tooling.
   */
  async exportProject() {
    if (this.state.dirty.length) await this.save();
    const root = slug(this.state.projectName);
    const files = withStandaloneTooling(Object.fromEntries(this.files), this.availableVersions());
    const zip: Record<string, Uint8Array> = {};
    for (const [p, c] of Object.entries(files)) zip[root + p] = asBytes(c);
    await this.saveZip(`${root}-project.zip`, zipSync(zip, { level: 6 }));
  }

  /** Saves a zip through the host. False when the user cancels or it fails. */
  private async saveZip(name: string, data: Uint8Array): Promise<boolean> {
    try {
      return await host().saveFile({ name, data, type: 'application/zip' });
    } catch (e) {
      this.notify('error', `Could not save ${name}: ${errorMessage(e)}`);
      return false;
    }
  }

  async importProject(file: File) {
    try {
      const entries = Object.entries(unzipSync(new Uint8Array(await file.arrayBuffer()))).filter(([p]) => !p.endsWith('/'));
      // Remove a shared top-level folder, if there is one.
      const tops = new Set(entries.map(([p]) => p.split('/')[0]));
      const strip = tops.size === 1 && entries.every(([p]) => p.includes('/')) ? [...tops][0].length + 1 : 0;
      const files: Record<string, FileContent> = {};
      for (const [p, data] of entries) {
        const path = normalize('/' + p.slice(strip));
        if (/^\/(node_modules|dist|\.git)\//.test(path)) continue;
        files[path] = isTextPath(path) ? decoder.decode(data) : data;
      }
      if (!files[PKG] && !files['/index.html']) throw new Error('No package.json or index.html found in the zip');
      // An exported project lists build tooling (vite, ...) that the editor can't install.
      // A project on disk keeps it, for npm; the editor skips it when it installs.
      const onDisk = projectStore().kind === 'disk';
      if (typeof files[PKG] === 'string' && !onDisk) files[PKG] = withoutStandaloneTooling(files[PKG], this.availableVersions());
      let name = file.name.replace(/(-project)?\.zip$/i, '');
      try {
        name = (JSON.parse(asText(files[PKG])) as PackageJson).name || name;
      } catch {}
      if ((await this.newProject(name, files)) && onDisk) this.notify('info', `Imported the project to ${this.state.projectId}`);
    } catch (e) {
      this.notify('error', `Import failed: ${errorMessage(e)}`);
    }
  }
}

export const workspace = new Workspace();
