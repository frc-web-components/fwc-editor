// The workspace controller. It owns the project's files, the Monaco models, package
// installs, builds and exports. React components read `workspace.state` and call its methods.
//
//   saved files (Map) ──save──▶ IndexedDB
//        ▲   │
//      Ctrl+S └──write──▶ bundler worker (esbuild-wasm) ──▶ preview iframe (srcdoc)
//        │
//   Monaco models (working copies, may be dirty)
import { unzipSync, zipSync, strToU8 } from 'fflate';
import { Store, decoder, encoder, errorMessage, randomId } from './lib/store';
import { prefs, storage, type FileContent, type ProjectSummary } from './lib/storage';
import { isNodeModules, isTextPath, normalize } from './lib/path';
import { BundlerClient } from './bundler/client';
import type { BuildMessage } from './bundler/protocol';
import { exportDocument, findEntry, previewDocument } from './bundler/html';
import { PREVIEW_RUNTIME } from './preview/runtime';
import { Registry, type AvailablePackage } from './npm/registry';
import { extractTree, installedVersions, lockMatches, resolveTree } from './npm/install';
import type { Lockfile, PackageJson } from './npm/types';
import { disposeAllModels, disposeModel, getModel, revealPosition, setNodeModulesTypes, upsertModel } from './editor/monaco';
import { starterFiles, withStandaloneTooling, withoutStandaloneTooling } from './template';
import { readComponentProps, type ComponentPropsInfo } from './preview/props';
import { APP_PATH, HARNESS_PATH, appEntry, harnessEntry } from './preview/harness';
import { defaultTargetPath, emptyValue, generateComponent, harnessBindings, type Binding, type Bindings, type HarnessBinding } from './preview/codegen';

export type ConsoleLevel = 'log' | 'info' | 'warn' | 'error' | 'debug' | 'system';
export interface ConsoleEntry {
  id: number;
  level: ConsoleLevel;
  text: string;
  count: number;
}

export interface WorkspaceState {
  ready: boolean;
  projects: ProjectSummary[];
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
  /** The file whose default export the preview shows, instead of the app. */
  componentPreview?: string;
  /** Its props, once read; undefined while reading. */
  componentProps?: ComponentPropsInfo;
  componentPropsError?: string;
  /** What each of its props is set to in the props panel. */
  bindings: Bindings;
  /** Whether the project has the template's NetworkTables store and hooks, which topic bindings use. */
  ntAvailable: boolean;
  /** NetworkTables as the preview sees it. */
  nt?: { connected: boolean; address: string; topics: NtTopic[] };
  /** The topic being dragged from the topics tree, so props it fits can show it. */
  dragTopic?: NtTopic;
  /** The robot a previewed component connects to, chosen in the Topics tab. */
  robot: RobotTarget;
}

/** The simulator on this computer, or a team's robot. */
export interface RobotTarget {
  mode: 'simulation' | 'robot';
  /** Kept when switching to the simulator, so switching back needs no typing. */
  team: number | null;
}

/** The address the NT4 client is given: "localhost", or a team number it turns into the robot's addresses. */
export const robotAddress = (r: RobotTarget) => (r.mode === 'robot' && r.team !== null ? String(r.team) : 'localhost');

/** A NetworkTables topic: its name, its NT4 type, and a short text of its value. */
export type NtTopic = [key: string, type: string, value: string];

/** Project files the component preview builds on, without their extension. */
const NT_STORE = '/src/store/useNt4Store';
const NT_HOOKS = '/src/store/useNetworktables';
const PREVIEW_WRAPPER = '/src/preview';
const SOURCE_EXT = ['.tsx', '.ts', '.jsx', '.js'];

/** Whether a file's source has a default export, so its component can be previewed. */
export const hasDefaultExport = (source: string) => /\bexport\s+default\b|\bexport\s*\{[^}]*\bas\s+default\b/.test(source);

const PKG = '/package.json';
const LOCK = '/package-lock.json';
const MAX_CONSOLE = 1000;

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'app';
const sortPaths = (paths: Iterable<string>) => [...paths].sort((a, b) => a.localeCompare(b));
const asText = (c: FileContent) => (typeof c === 'string' ? c : decoder.decode(c));
const asBytes = (c: FileContent) => (typeof c === 'string' ? encoder.encode(c) : c);

function download(data: Uint8Array | string, filename: string, type = 'application/zip') {
  const url = URL.createObjectURL(new Blob([data as BlobPart], { type }));
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

class Workspace {
  readonly store = new Store<WorkspaceState>({
    ready: false,
    projects: [],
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
    robot: prefs.get<RobotTarget>('robot', { mode: 'simulation', team: null }),
  });

  private files = new Map<string, FileContent>();
  private nodeModules = new Map<string, Uint8Array>();
  private savedVersion = new Map<string, number>();
  private extractedLock = '';
  private bundler = new BundlerClient();
  private registry = new Registry(() => this.state.allowOnline);
  private buildQueued = false;
  private consoleId = 0;
  private propsRequest = 0;

  get state() {
    return this.store.get();
  }

  private set(patch: Partial<WorkspaceState>) {
    this.store.set(patch);
  }

  // ---- lifecycle -------------------------------------------------------------

  async init() {
    window.addEventListener('beforeunload', (e) => {
      if (this.state.dirty.length) e.preventDefault();
    });
    this.bundler.ready.catch((e) => this.notify('error', `Bundler failed to start: ${errorMessage(e)}`));
    await this.refreshAvailable();
    const projects = await storage.listProjects();
    this.set({ projects });
    const last = prefs.get<string | null>('lastProject', null);
    const target = projects.find((p) => p.id === last) ?? projects[0];
    if (target) await this.openProject(target.id);
    else await this.newProject('My App');
    this.set({ ready: true });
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

  async newProject(name: string, files?: Record<string, FileContent>) {
    if (!files) {
      try {
        files = await starterFiles(name, this.availableVersions());
      } catch (e) {
        return this.notify('error', `Could not create the project: ${errorMessage(e)}`);
      }
    }
    const id = randomId();
    await storage.saveProject({ id, name, updatedAt: Date.now(), files });
    this.set({ projects: await storage.listProjects() });
    await this.openProject(id);
  }

  async openProject(id: string) {
    if (this.state.dirty.length && !confirm('Discard unsaved changes?')) return;
    const rec = await storage.loadProject(id);
    if (!rec) return this.notify('error', 'Project not found');
    disposeAllModels();
    this.savedVersion.clear();
    this.files = new Map(Object.entries(rec.files).filter(([p]) => !isNodeModules(p)));
    for (const [path, content] of this.files) if (typeof content === 'string') this.trackModel(path, content);
    const tabs = prefs.get<string[]>(`tabs:${id}`, []).filter((p) => this.files.has(p));
    const openTabs = tabs.length ? tabs : ['/src/App.tsx', '/src/main.tsx'].filter((p) => this.files.has(p)).slice(0, 1);
    prefs.set('lastProject', id);
    this.extractedLock = '';
    this.set({
      projectId: id,
      projectName: rec.name,
      paths: sortPaths(this.files.keys()),
      openTabs,
      activePath: openTabs[0],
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
    });
    await this.install();
  }

  async renameProject(name: string) {
    if (!this.state.projectId || !name.trim()) return;
    this.set({ projectName: name.trim() });
    await this.persist();
  }

  async deleteProject(id: string) {
    await storage.deleteProject(id);
    const projects = await storage.listProjects();
    this.set({ projects });
    if (id === this.state.projectId) {
      this.set({ dirty: [] });
      if (projects[0]) await this.openProject(projects[0].id);
      else await this.newProject('My App');
    }
  }

  private async persist() {
    const { projectId, projectName } = this.state;
    if (!projectId) return;
    await storage.saveProject({ id: projectId, name: projectName, updatedAt: Date.now(), files: Object.fromEntries(this.files) });
    this.set({ projects: await storage.listProjects() });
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

  openFile(path: string, line?: number, column?: number) {
    if (!this.files.has(path)) return;
    const openTabs = this.state.openTabs.includes(path) ? this.state.openTabs : [...this.state.openTabs, path];
    this.set({ openTabs, activePath: path });
    prefs.set(`tabs:${this.state.projectId}`, openTabs);
    if (line) setTimeout(() => revealPosition(line, column), 0);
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
  }

  // ---- save / build ---------------------------------------------------------

  /** Saves every dirty file, then rebuilds (or reinstalls if package.json changed). */
  async save() {
    const changed: string[] = [];
    for (const path of this.state.dirty) {
      const model = getModel(path);
      if (!model) continue;
      this.files.set(path, model.getValue());
      this.savedVersion.set(path, model.getAlternativeVersionId());
      changed.push(path);
    }
    this.set({ dirty: [] });
    if (changed.length) await this.persist();
    if (changed.includes(PKG)) return this.install();
    await this.bundler.write(changed.map((p) => [p, this.files.get(p)!]));
    await this.rebuild();
  }

  async rebuild() {
    if (this.state.building) {
      this.buildQueued = true;
      return;
    }
    if (this.state.componentPreview && !this.files.has(this.state.componentPreview)) {
      this.set({ componentPreview: undefined, componentProps: undefined, componentPropsError: undefined, bindings: {}, nt: undefined });
    }
    const component = this.state.componentPreview;
    const ntAvailable = !!this.projectFile(NT_STORE) && !!this.projectFile(NT_HOOKS);
    if (ntAvailable !== this.state.ntAvailable) this.set({ ntAvailable });
    const appEntryPath = findEntry(this.files);
    const storePath = ntAvailable ? this.projectFile(NT_STORE) : undefined;
    // The app is built from a wrapper that also reports its topics to the editor.
    const entry = component ? HARNESS_PATH : appEntryPath && storePath ? APP_PATH : appEntryPath;
    if (!entry) {
      this.set({ buildErrors: [{ text: 'No entry point. Add <script type="module" src="/src/main.tsx"> to index.html or create src/main.tsx.' }] });
      return;
    }
    this.set({ building: true });
    try {
      await this.bundler.ready;
      if (component) {
        const source = harnessEntry({
          componentPath: component,
          wrapperPath: this.projectFile(PREVIEW_WRAPPER),
          storePath,
          bindings: this.previewBindings(),
          address: robotAddress(this.state.robot),
        });
        await this.bundler.write([[HARNESS_PATH, source]]);
      } else if (entry === APP_PATH) {
        await this.bundler.write([[APP_PATH, appEntry(appEntryPath!, storePath!)]]);
      }
      const r = await this.bundler.build(entry, 'development');
      const patch: Partial<WorkspaceState> = { buildErrors: r.errors, buildWarnings: r.warnings, buildTimeMs: r.timeMs };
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

  private bindingsKey(path: string) {
    return `bindings:${this.state.projectId}:${path}`;
  }

  /** Previews the default export of `path`, or the whole app when `path` is undefined. */
  async previewComponent(path: string | undefined) {
    if (path === this.state.componentPreview) return;
    this.set({
      componentPreview: path,
      componentProps: undefined,
      componentPropsError: undefined,
      bindings: path ? prefs.get<Bindings>(this.bindingsKey(path), {}) : {},
      nt: undefined,
    });
    await this.rebuild();
  }

  private async readProps(path: string) {
    const request = ++this.propsRequest;
    try {
      const info = await readComponentProps(path);
      if (request !== this.propsRequest || path !== this.state.componentPreview) return;
      const first = !this.state.componentProps;
      this.set({ componentProps: info, componentPropsError: undefined });
      // Required props start with a value, so the component can render.
      if (first) for (const p of info.props) if (!p.optional && !this.state.bindings[p.name]) this.setBinding(p.name, { mode: 'value', value: emptyValue(p) });
    } catch (e) {
      if (request === this.propsRequest && path === this.state.componentPreview) {
        this.set({ componentPropsError: `Could not read the props: ${errorMessage(e)}` });
      }
    }
  }

  /** Sets what a prop of the previewed component is bound to; undefined unsets it. */
  setBinding(name: string, binding: Binding | undefined) {
    const path = this.state.componentPreview;
    if (!path) return;
    const bindings = { ...this.state.bindings };
    if (binding) bindings[name] = binding;
    else delete bindings[name];
    this.set({ bindings });
    prefs.set(this.bindingsKey(path), bindings);
  }

  /** The bindings in the form the preview harness reads. */
  previewBindings(): Record<string, HarnessBinding> {
    return harnessBindings(this.state.bindings, this.state.componentProps?.props);
  }

  setNt(nt: WorkspaceState['nt']) {
    this.set({ nt });
  }

  /** Changes the robot a previewed component connects to, without a rebuild. */
  setRobot(robot: RobotTarget) {
    if (robot.mode === 'robot' && robot.team === null) return;
    this.set({ robot });
    prefs.set('robot', robot);
  }

  setDragTopic(dragTopic: NtTopic | undefined) {
    if (dragTopic !== this.state.dragTopic) this.set({ dragTopic });
  }

  /** Where "Save as file" suggests putting the generated component. */
  suggestedComponentPath(): string | undefined {
    const path = this.state.componentPreview;
    return path && defaultTargetPath(path, (p) => this.files.has(p));
  }

  /** The previewed component with its bindings, as a component to save at `targetPath`. */
  componentCode(targetPath = this.suggestedComponentPath()): string {
    const { componentPreview, componentProps, bindings } = this.state;
    if (!componentPreview || !componentProps || !targetPath) return '';
    return generateComponent({
      componentPath: componentPreview,
      targetPath,
      props: componentProps.props,
      bindings,
      hooksPath: this.projectFile(NT_HOOKS) ?? NT_HOOKS,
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

  /** Resolves (if package.json changed), extracts node_modules, updates types, rebuilds. */
  async install(force = false) {
    this.set({ installing: true, installError: undefined, installMessage: 'Reading package.json' });
    const progress = (installMessage: string) => this.set({ installMessage });
    try {
      if (!this.state.available.length) await this.refreshAvailable(); // the registry index failed to load earlier
      const pkg = this.readPackageJson();
      let lock = this.readLock();
      let warnings: string[] = this.state.installWarnings;
      if (force || !lockMatches(pkg, lock)) {
        const r = await resolveTree(pkg, this.registry, force ? undefined : lock, progress);
        lock = r.lock;
        warnings = r.warnings;
        this.putFile(LOCK, JSON.stringify(lock, null, 2) + '\n');
        await this.persist();
      }
      const lockText = JSON.stringify(lock!.packages);
      if (lockText !== this.extractedLock) {
        this.nodeModules = await extractTree(lock!, this.registry, progress);
        this.extractedLock = lockText;
        progress('Loading type definitions');
        setNodeModulesTypes(this.nodeModules);
      }
      await this.bundler.write([...this.files, ...this.nodeModules], true);
      this.set({ packageJson: pkg, installed: installedVersions(lock), installWarnings: warnings });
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
      await this.persist();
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
      await this.persist();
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
    await this.persist();
    await this.bundler.write([[path, content]]);
    if (typeof content === 'string') this.openFile(path);
  }

  async uploadFiles(dir: string, list: FileList) {
    for (const f of Array.from(list)) {
      const path = normalize(`${dir}/${f.name}`);
      const bytes = new Uint8Array(await f.arrayBuffer());
      const content = isTextPath(path) ? decoder.decode(bytes) : bytes;
      this.putFile(path, content);
      await this.bundler.write([[path, content]]);
    }
    await this.persist();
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
    await this.persist();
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
    const previewed = map.get(this.state.componentPreview ?? '');
    if (previewed) {
      this.set({ componentPreview: previewed });
      prefs.set(this.bindingsKey(previewed), this.state.bindings);
    }
    await this.persist();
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

  /** Production build zipped as a static site: index.html + JS/CSS + assets/ + public/ files. */
  async exportSite() {
    if (this.state.dirty.length) await this.save();
    const entry = findEntry(this.files);
    if (!entry) return this.notify('error', 'No entry point to build');
    try {
      await this.bundler.ready;
      const r = await this.bundler.build(entry, 'production');
      if (!r.ok || !r.js) {
        this.set({ buildErrors: r.errors });
        return this.notify('error', 'Export failed: fix the build errors first');
      }
      const zip: Record<string, Uint8Array> = {};
      for (const [p, c] of this.files) if (p.startsWith('/public/')) zip[p.slice('/public/'.length)] = asBytes(c);
      for (const f of r.files) zip[f.path] = f.contents;
      zip['index.html'] = strToU8(exportDocument(this.files, r.js, r.css));
      download(zipSync(zip, { level: 6 }), `${slug(this.state.projectName)}-site.zip`);
      const kb = Object.values(zip).reduce((n, b) => n + b.length, 0) / 1024;
      this.notify('info', `Exported ${Object.keys(zip).length} files (${kb.toFixed(0)} KB)`);
    } catch (e) {
      this.notify('error', `Export failed: ${errorMessage(e)}`);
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
    download(zipSync(zip, { level: 6 }), `${root}-project.zip`);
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
      // An exported project lists build tooling (vite, ...) that can't be installed here.
      if (typeof files[PKG] === 'string') files[PKG] = withoutStandaloneTooling(files[PKG], this.availableVersions());
      let name = file.name.replace(/(-project)?\.zip$/i, '');
      try {
        name = (JSON.parse(asText(files[PKG])) as PackageJson).name || name;
      } catch {}
      await this.newProject(name, files);
    } catch (e) {
      this.notify('error', `Import failed: ${errorMessage(e)}`);
    }
  }
}

export const workspace = new Workspace();
