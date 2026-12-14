// A WPILib robot project on disk, set up to work with the dashboard:
//
// - build.gradle starts the simulator's WebSocket server (HALSim WS) when simulating,
//   which the simulator templates connect to.
// - The robot class serves the deploy folder over HTTP with WPILib's WebServer, as
//   Elastic does, at http://<robot>:5800/. In simulation the deploy folder is the
//   project's src/main/deploy, so the same line serves it on localhost.
// - Each dashboard's production build is copied into its own folder,
//   src/main/deploy/dashboard/<project name>/, so deploying the robot code puts it on
//   the robot, at http://<robot>:5800/dashboard/<project name>/. A landing page at
//   src/main/deploy/dashboard/index.html links to each of them.
// - build.gradle's deploy artifact for src/main/deploy deletes old files on the robot,
//   so each build replaces the last one there, as it does in the project. Its file
//   names change with every build.
//
// The edits are plain text changes that keep the file's line endings. This module
// only reads and writes through ProjectFolders, so it doesn't care where it runs.
import type { ProjectFolders } from '../host';

export const WEB_SERVER_PORT = 5800;
/** Where the dashboards' builds go, each in a folder of its own, relative to the robot project. */
export const DASHBOARD_DIR = 'src/main/deploy/dashboard';
/** Written into each dashboard's folder, so the folder is known to be the editor's to replace. */
export const DASHBOARD_MARKER = 'fwc-dashboard.json';
/** The landing page in DASHBOARD_DIR, which links to each dashboard. */
const LANDING = 'index.html';
/** In the landing page, so it's known to be the editor's to replace. */
const LANDING_GENERATOR = '<meta name="generator" content="FWC Editor" />';
const JAVA_DIR = 'src/main/java';

export type WebsocketsState = 'on' | 'off' | 'missing';

export interface RobotProjectInfo {
  /** Team number from .wpilib/wpilib_preferences.json. */
  team: number | null;
  /** Whether build.gradle starts the simulator's WebSocket server by default. Null when it has no build.gradle. */
  websockets: WebsocketsState | null;
  /** The robot class, or why it couldn't be found. */
  robot: { path: string; webServer: boolean } | { error: string };
  /** The file that starts a WebServer, when one does: it may not be the robot class. */
  webServerIn?: string;
  /** The folder in DASHBOARD_DIR for this project's dashboard. */
  dashboardFolder: string;
  /** What is in that folder: nothing, a build copied by the editor, or files of someone else's. */
  dashboard: 'none' | 'ours' | 'other';
  /** When copying is blocked: the path, in the robot project, of the files the editor didn't put there. */
  blockedBy?: string;
  /** The dashboards the editor copied into DASHBOARD_DIR, by name. */
  dashboards: DeployedDashboard[];
  /** Whether deploying deletes files on the robot that aren't in src/main/deploy. Null when build.gradle doesn't deploy that folder. */
  deleteOldFiles: 'on' | 'off' | null;
}

export interface DeployedDashboard {
  /** Its folder in DASHBOARD_DIR. */
  folder: string;
  /** The name of the editor project it was built from. */
  project: string;
  copiedAt?: string;
  /** Copied by an earlier version of the editor into DASHBOARD_DIR itself. The next copy moves it into `folder`. */
  legacy?: boolean;
}

/** The robot's address for a team number, 10.TE.AM.2. */
export const teamAddress = (team: number) => `10.${Math.floor(team / 100)}.${team % 100}.2`;

const eol = (text: string) => (text.includes('\r\n') ? '\r\n' : '\n');

// ---- build.gradle -------------------------------------------------------------

const WEBSOCKETS_LINE = /^([ \t]*)wpi\.sim\.addWebsocketsServer\(\)(.*)$/m;

export function websocketsState(gradle: string): WebsocketsState {
  const m = WEBSOCKETS_LINE.exec(gradle);
  if (!m) return 'missing';
  return /\.defaultEnabled\s*=\s*true\b/.test(m[2]) ? 'on' : 'off';
}

/** build.gradle with the simulator's WebSocket server on by default. */
export function enableWebsockets(gradle: string): string {
  const nl = eol(gradle);
  const m = WEBSOCKETS_LINE.exec(gradle);
  if (m) {
    if (websocketsState(gradle) === 'on') return gradle;
    return gradle.replace(WEBSOCKETS_LINE, `${m[1]}wpi.sim.addWebsocketsServer().defaultEnabled = true`);
  }
  // Next to the other simulation extensions (wpi.sim.addGui(), ...), or else at the end.
  const sims = [...gradle.matchAll(/^[ \t]*wpi\.sim\.add\w+\(\).*$/gm)];
  const last = sims.at(-1);
  if (last) {
    const at = last.index + last[0].length;
    const indent = /^[ \t]*/.exec(last[0])![0];
    return gradle.slice(0, at) + `${nl}${indent}wpi.sim.addWebsocketsServer().defaultEnabled = true` + gradle.slice(at);
  }
  const body = gradle.endsWith(nl) ? gradle : gradle + nl;
  return body + `${nl}// Starts the simulator's WebSocket server (HALSim WS) when simulating, for dashboards.${nl}wpi.sim.addWebsocketsServer().defaultEnabled = true${nl}`;
}

/** The deploy artifact for src/main/deploy: from its fileTree(...) to the `}` that closes it. */
function deployArtifact(gradle: string): { start: number; end: number } | null {
  const files = /fileTree\(\s*['"]src\/main\/deploy\/?['"]\s*\)/.exec(gradle);
  if (!files) return null;
  const end = gradle.indexOf('}', files.index);
  return end < 0 ? null : { start: files.index, end };
}

const DELETE_OLD_FILES = /deleteOldFiles\s*=\s*(true|false)\b/;

/** Whether deploying deletes old files from the robot's deploy folder. DeployUtils keeps them unless told otherwise. */
export function deleteOldFilesState(gradle: string): 'on' | 'off' | null {
  const artifact = deployArtifact(gradle);
  if (!artifact) return null;
  return DELETE_OLD_FILES.exec(gradle.slice(artifact.start, artifact.end))?.[1] === 'true' ? 'on' : 'off';
}

/** build.gradle with deleteOldFiles = true in the deploy artifact for src/main/deploy. Null when it has none. */
export function enableDeleteOldFiles(gradle: string): string | null {
  const artifact = deployArtifact(gradle);
  if (!artifact) return null;
  const m = DELETE_OLD_FILES.exec(gradle.slice(artifact.start, artifact.end));
  if (m) {
    if (m[1] === 'true') return gradle;
    const at = artifact.start + m.index;
    return gradle.slice(0, at) + 'deleteOldFiles = true' + gradle.slice(at + m[0].length);
  }
  // No setting yet: add one under the `files = ...` line, with its indent.
  const lineStart = gradle.lastIndexOf('\n', artifact.start) + 1;
  const indent = /^[ \t]*/.exec(gradle.slice(lineStart))![0];
  const lineEnd = gradle.indexOf('\n', artifact.start);
  const at = lineEnd < 0 ? gradle.length : gradle[lineEnd - 1] === '\r' ? lineEnd - 1 : lineEnd;
  return gradle.slice(0, at) + `${eol(gradle)}${indent}deleteOldFiles = true` + gradle.slice(at);
}

// ---- the robot class --------------------------------------------------------

/** WPILib's names for the classes the web server line uses: org.wpilib from 2027, edu.wpi.first before. */
function wpilibClasses(java: string, gradle: string | null) {
  const modern = /^\s*import\s+(static\s+)?org\.wpilib\./m.test(java) || (!/^\s*import\s+(static\s+)?edu\.wpi\.first\./m.test(java) && /org\.wpilib\.GradleRIO/.test(gradle ?? ''));
  return modern
    ? { webServer: 'org.wpilib.net.WebServer', filesystem: 'org.wpilib.system.Filesystem' }
    : { webServer: 'edu.wpi.first.net.WebServer', filesystem: 'edu.wpi.first.wpilibj.Filesystem' };
}

// TimedRobot, OpModeRobot, RobotBase, IterativeRobotBase, LoggedRobot, ...
const ROBOT_CLASS = /\bclass\s+(\w+)\s+extends\s+[\w.]*Robot(?:Base)?\b/;

/** Whether the code starts a WebServer. */
export const startsWebServer = (java: string) => /\bWebServer\s*\.\s*start\s*\(/.test(java.replace(/\/\/.*$/gm, ''));

const isImported = (java: string, fqcn: string) => {
  const pkg = fqcn.slice(0, fqcn.lastIndexOf('.'));
  const esc = (s: string) => s.replace(/\./g, '\\.');
  return new RegExp(`^\\s*import\\s+(${esc(fqcn)}|${esc(pkg)}\\.\\*)\\s*;`, 'm').test(java);
};

/**
 * The robot class with a line in its constructor that serves the deploy folder, and
 * the imports it needs. Null when there's no class that extends a robot base class.
 */
export function addWebServer(java: string, gradle: string | null = null): string | null {
  const cls = ROBOT_CLASS.exec(java);
  if (!cls) return null;
  const name = cls[1];
  const nl = eol(java);
  const { webServer, filesystem } = wpilibClasses(java, gradle);
  const call = `WebServer.start(${WEB_SERVER_PORT}, Filesystem.getDeployDirectory().getPath());`;
  const comment = `// Serves the deploy folder, with the dashboard in it, at http://<robot>:${WEB_SERVER_PORT}/`;

  // The constructor WPILib calls has no parameters; take another one if that's all there is.
  const ctor = (params: string) => new RegExp(`^([ \\t]*)(?:(?:public|protected|private)\\s+)?${name}\\s*\\(${params}\\)\\s*(?:throws[^{]*)?\\{`, 'm');
  const found = ctor('\\s*').exec(java) ?? ctor('[^)]*').exec(java);
  let out: string;
  if (found) {
    const at = found.index + found[0].length;
    const rest = java.slice(at);
    const next = /^[^\n]*\r?\n([ \t]*)\S/.exec(rest);
    const hasStatements = !!next && next[1].length > found[1].length && !/^\s*\}/.test(rest);
    // The indent of the constructor's first statement, or one level in from the constructor.
    const first = hasStatements ? next![1] : found[1] + (found[1] || '  ');
    const lines = `${nl}${first}${comment}${nl}${first}${call}`;
    // A blank line before the statements already there; a line break before a `}` right after the `{`.
    const after = hasStatements ? nl : /^[ \t]*\}/.test(rest) ? nl + found[1] : '';
    out = java.slice(0, at) + lines + after + rest.replace(/^[ \t]*(?=\})/, '');
  } else {
    // No constructor: add one at the top of the class.
    const open = java.indexOf('{', cls.index);
    if (open < 0) return null;
    const member = /\r?\n([ \t]+)\S/.exec(java.slice(open))?.[1] ?? '  ';
    const inner = member + member;
    const block = [`${member}public ${name}() {`, `${inner}${comment}`, `${inner}${call}`, `${member}}`, ''].join(nl);
    out = java.slice(0, open + 1) + nl + block + java.slice(open + 1);
  }
  return addImports(out, [webServer, filesystem]);
}

function addImports(java: string, classes: string[]): string {
  const nl = eol(java);
  const missing = classes.filter((c) => !isImported(java, c));
  if (!missing.length) return java;
  const lines = missing.map((c) => `import ${c};`).join(nl);
  const imports = [...java.matchAll(/^\s*import\s+[^;]+;[ \t]*$/gm)];
  const last = imports.at(-1);
  if (last) {
    const at = last.index + last[0].length;
    return java.slice(0, at) + nl + lines + java.slice(at);
  }
  const pkg = /^\s*package\s+[^;]+;[ \t]*$/m.exec(java);
  if (pkg) {
    const at = pkg.index + pkg[0].length;
    return java.slice(0, at) + nl + nl + lines + java.slice(at);
  }
  return lines + nl + nl + java;
}

// ---- the project ------------------------------------------------------------

/** The project's Java source files, by path. */
async function readJava(fs: ProjectFolders, root: string): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  for (const path of await fs.list(root, JAVA_DIR)) {
    if (!path.endsWith('.java')) continue;
    const java = await fs.readText(root, path);
    if (java !== null) out.set(path, java);
  }
  return out;
}

/** The file with the robot class: Robot.java if more than one file has one. */
function findRobotClass(java: Map<string, string>): { path: string; java: string } | { error: string } {
  const found = [...java].filter(([, text]) => ROBOT_CLASS.test(text)).map(([path, text]) => ({ path, java: text }));
  if (!found.length) return { error: `No class in ${JAVA_DIR} extends a robot class (TimedRobot, OpModeRobot, ...).` };
  return found.find((f) => /(^|\/)Robot\.java$/.test(f.path)) ?? found[0];
}

export async function inspectRobotProject(fs: ProjectFolders, root: string, project: string): Promise<RobotProjectInfo> {
  let team: number | null = null;
  try {
    const prefs = JSON.parse((await fs.readText(root, '.wpilib/wpilib_preferences.json')) ?? '{}') as { teamNumber?: unknown };
    if (typeof prefs.teamNumber === 'number' && prefs.teamNumber > 0) team = prefs.teamNumber;
  } catch {}

  const gradle = await fs.readText(root, 'build.gradle');
  const java = await readJava(fs, root);
  const robot = findRobotClass(java);
  const webServerIn = [...java].find(([, text]) => startsWebServer(text))?.[0];

  const deployed = await readDeployed(fs, root);
  const folder = dashboardFolder(project);
  const own = deployed.folders.get(folder);
  const dashboard = !own ? 'none' : own.marker ? 'ours' : 'other';
  return {
    team,
    websockets: gradle === null ? null : websocketsState(gradle),
    robot: 'path' in robot ? { path: robot.path, webServer: startsWebServer(robot.java) } : robot,
    webServerIn,
    dashboardFolder: folder,
    dashboard,
    blockedBy: dashboard === 'other' ? `${DASHBOARD_DIR}/${folder}/` : deployed.landing === 'other' ? `${DASHBOARD_DIR}/${LANDING}` : undefined,
    dashboards: deployed.dashboards,
    deleteOldFiles: gradle === null ? null : deleteOldFilesState(gradle),
  };
}

/** Turns on the simulator's WebSocket server in build.gradle. */
export async function setUpWebsockets(fs: ProjectFolders, root: string) {
  const gradle = await fs.readText(root, 'build.gradle');
  if (gradle === null) throw new Error('The project has no build.gradle.');
  const next = enableWebsockets(gradle);
  if (next !== gradle) await fs.write(root, 'build.gradle', next);
}

/** Makes deploying delete files on the robot that aren't in src/main/deploy any more. */
export async function setUpDeleteOldFiles(fs: ProjectFolders, root: string) {
  const gradle = await fs.readText(root, 'build.gradle');
  if (gradle === null) throw new Error('The project has no build.gradle.');
  const next = enableDeleteOldFiles(gradle);
  if (next === null) throw new Error("build.gradle doesn't deploy src/main/deploy.");
  if (next !== gradle) await fs.write(root, 'build.gradle', next);
}

/** Starts the web server in the robot class's constructor. Returns the file it changed. */
export async function setUpWebServer(fs: ProjectFolders, root: string): Promise<string> {
  const robot = findRobotClass(await readJava(fs, root));
  if ('error' in robot) throw new Error(robot.error);
  if (startsWebServer(robot.java)) return robot.path;
  const next = addWebServer(robot.java, await fs.readText(root, 'build.gradle'));
  if (next === null) throw new Error(`Couldn't find where to start the web server in ${robot.path}.`);
  await fs.write(root, robot.path, next);
  return robot.path;
}

// ---- the dashboards in the deploy folder -------------------------------------

/**
 * The folder in DASHBOARD_DIR for a project's dashboard: its name, with what file
 * systems and the robot's web server (which refuses paths with "..") don't allow taken out.
 */
export function dashboardFolder(project: string): string {
  const name = project
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '-')
    .replace(/\.{2,}/g, '.')
    .replace(/^[. ]+|[. ]+$/g, '')
    .trim();
  if (!name) return 'Dashboard';
  return name.toLowerCase() === LANDING ? `${name}-` : name;
}

/** The marker in a dashboard's folder. */
interface Marker {
  project?: unknown;
  copiedAt?: unknown;
}

async function readMarker(fs: ProjectFolders, root: string, path: string): Promise<Marker | null> {
  const text = await fs.readText(root, path);
  if (text === null) return null;
  try {
    const marker = JSON.parse(text) as unknown;
    return marker && typeof marker === 'object' ? (marker as Marker) : {};
  } catch {
    return {}; // still the editor's file, if one it can't read
  }
}

interface Deployed {
  /** Each folder in DASHBOARD_DIR, with its files and marker (null without one). */
  folders: Map<string, { files: string[]; marker: Marker | null }>;
  /** The files directly in DASHBOARD_DIR. */
  loose: string[];
  landing: 'none' | 'ours' | 'other';
  /** The marker an earlier version of the editor put directly in DASHBOARD_DIR, with the one dashboard it copied there. */
  legacy: Marker | null;
  dashboards: DeployedDashboard[];
}

async function readDeployed(fs: ProjectFolders, root: string): Promise<Deployed> {
  const prefix = `${DASHBOARD_DIR}/`;
  const folders: Deployed['folders'] = new Map();
  const loose: string[] = [];
  for (const path of await fs.list(root, DASHBOARD_DIR)) {
    const rel = path.slice(prefix.length);
    const slash = rel.indexOf('/');
    if (slash < 0) loose.push(rel);
    else {
      const name = rel.slice(0, slash);
      if (!folders.has(name)) folders.set(name, { files: [], marker: null });
      folders.get(name)!.files.push(path);
    }
  }
  for (const [name, folder] of folders) {
    if (folder.files.includes(`${prefix}${name}/${DASHBOARD_MARKER}`)) folder.marker = await readMarker(fs, root, `${prefix}${name}/${DASHBOARD_MARKER}`);
  }
  const legacy = loose.includes(DASHBOARD_MARKER) ? await readMarker(fs, root, prefix + DASHBOARD_MARKER) : null;
  let landing: Deployed['landing'] = 'none';
  if (loose.includes(LANDING)) landing = legacy || (await fs.readText(root, prefix + LANDING))?.includes(LANDING_GENERATOR) ? 'ours' : 'other';

  const dashboards: DeployedDashboard[] = [];
  for (const [folder, { marker }] of folders) {
    if (marker) dashboards.push({ folder, project: typeof marker.project === 'string' ? marker.project : folder, copiedAt: str(marker.copiedAt) });
  }
  if (legacy) {
    const project = typeof legacy.project === 'string' ? legacy.project : 'Dashboard';
    const folder = dashboardFolder(project);
    if (!folders.has(folder)) dashboards.push({ folder, project, copiedAt: str(legacy.copiedAt), legacy: true });
  }
  dashboards.sort((a, b) => a.project.localeCompare(b.project, undefined, { sensitivity: 'base', numeric: true }));
  return { folders, loose, landing, legacy, dashboards };
}

const str = (v: unknown) => (typeof v === 'string' ? v : undefined);

/**
 * Moves the dashboard an earlier version of the editor copied into DASHBOARD_DIR
 * itself into a folder of its own, as the editor keeps them now. Drops it when that
 * folder is already taken, or with `drop`.
 */
async function moveLegacy(fs: ProjectFolders, root: string, deployed: Deployed, drop = false) {
  if (!deployed.legacy) return;
  const prefix = `${DASHBOARD_DIR}/`;
  // Its files: the loose ones, and those in folders without a marker of their own (assets/, ...).
  const files = [...deployed.loose.map((f) => prefix + f), ...[...deployed.folders.values()].filter((f) => !f.marker).flatMap((f) => f.files)];
  const moved = drop ? undefined : deployed.dashboards.find((d) => d.legacy);
  if (moved) {
    for (const path of files) {
      const data = await fs.read(root, path);
      if (data) await fs.write(root, `${prefix}${moved.folder}/${path.slice(prefix.length)}`, data);
    }
  }
  // By top-level entry, with removeDir: remove() would prune the folders it empties, up to src/main/deploy.
  const entries = [...deployed.loose, ...[...deployed.folders].filter(([, f]) => !f.marker).map(([name]) => name)];
  for (const entry of entries) await fs.removeDir(root, prefix + entry);
}

/** Writes the landing page that links to each dashboard, or removes it when there are none. */
async function writeLanding(fs: ProjectFolders, root: string) {
  const { dashboards, landing } = await readDeployed(fs, root);
  if (landing === 'other') return;
  const path = `${DASHBOARD_DIR}/${LANDING}`;
  if (!dashboards.length) {
    // removeDir, unlike remove, leaves the folders around it, even empty: the deploy folder stays.
    if (landing === 'ours') await fs.removeDir(root, path);
    return;
  }
  await fs.write(root, path, landingPage(dashboards));
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The landing page: a link to each dashboard. Self-contained, as the robot has no internet. */
export function landingPage(dashboards: DeployedDashboard[]): string {
  const items = dashboards
    .map((d) => {
      const when = d.copiedAt && !Number.isNaN(Date.parse(d.copiedAt)) ? new Date(d.copiedAt).toLocaleString() : '';
      return [
        `      <li>`,
        `        <a href="./${encodeURIComponent(d.folder)}/">`,
        `          <span class="name">${escapeHtml(d.project)}</span>`,
        when ? `          <span class="when">Copied ${escapeHtml(when)}</span>` : '',
        `        </a>`,
        `      </li>`,
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');
  return `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    ${LANDING_GENERATOR}
    <title>Dashboards</title>
    <style>
      :root { color-scheme: dark; }
      body { margin: 0; font-family: system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; background: #1e1e1e; color: #ccc; }
      main { max-width: 640px; margin: 0 auto; padding: 48px 24px; }
      h1 { font-size: 22px; font-weight: 600; color: #e8e8e8; margin: 0 0 4px; }
      p { margin: 0 0 24px; color: #8b8b8b; font-size: 14px; }
      ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
      a { display: flex; flex-direction: column; gap: 2px; padding: 14px 16px; border: 1px solid #3c3c3c; border-radius: 6px; background: #252526; color: inherit; text-decoration: none; }
      a:hover, a:focus-visible { border-color: #0e639c; background: #2a2d2e; outline: none; }
      .name { font-size: 16px; color: #4fc1ff; }
      .when { font-size: 12px; color: #8b8b8b; }
    </style>
  </head>
  <body>
    <main>
      <h1>Dashboards</h1>
      <p>Served by the robot code. Pick one to open it.</p>
      <ul>
${items}
      </ul>
    </main>
  </body>
</html>
`;
}

/**
 * Replaces the project's folder in DASHBOARD_DIR with the dashboard's build, and
 * updates the landing page. Refuses to replace files the editor didn't put there.
 * Returns the folder, relative to the robot project.
 */
export async function copyDashboard(fs: ProjectFolders, root: string, files: Record<string, Uint8Array>, about: { project: string; version: string }): Promise<string> {
  const folder = dashboardFolder(about.project);
  const dir = `${DASHBOARD_DIR}/${folder}`;
  const deployed = await readDeployed(fs, root);
  const own = deployed.folders.get(folder);
  if (own && !own.marker && !deployed.legacy) throw new Error(`${dir} already has files the editor didn't put there. Move them first.`);
  if (deployed.landing === 'other') throw new Error(`${DASHBOARD_DIR}/${LANDING} is a file the editor didn't put there. Move it first.`);
  await moveLegacy(fs, root, deployed);
  await fs.removeDir(root, dir);
  for (const [path, data] of Object.entries(files)) await fs.write(root, `${dir}/${path}`, data);
  const marker = { $comment: 'Copied here by the FWC editor, which replaces this folder each time.', ...about, copiedAt: new Date().toISOString() };
  await fs.write(root, `${dir}/${DASHBOARD_MARKER}`, JSON.stringify(marker, null, 2) + '\n');
  await writeLanding(fs, root);
  return dir;
}

/** Removes a dashboard the editor copied into DASHBOARD_DIR, and updates the landing page. */
export async function removeDashboard(fs: ProjectFolders, root: string, folder: string) {
  const deployed = await readDeployed(fs, root);
  const found = deployed.dashboards.find((d) => d.folder === folder);
  if (!found) throw new Error(`${DASHBOARD_DIR}/${folder} isn't a dashboard the editor copied.`);
  if (found.legacy) await moveLegacy(fs, root, deployed, true);
  else await fs.removeDir(root, `${DASHBOARD_DIR}/${folder}`);
  await writeLanding(fs, root);
}
