// Scenes in the desktop app: projects on disk, the View menu, and the Robot tab, which
// sets up a WPILib robot project to serve the dashboard.
//
// They need FWC_DOCS_ROBOT: a WPILib robot project whose simulation is running (see
// README.md). Most scenes run the Robot tab on copies of it in capture/.work, but
// robot-served adds a dashboard to FWC_DOCS_ROBOT itself, since only the project whose
// simulation is running gets served: point it at a copy of your robot project.
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { _electron, type Browser, type ElectronApplication, type Page } from 'playwright';
import { CURSOR_SCRIPT, REPO, VIEWPORT, WORK, click, hideCursor, log, pathsScript, record, shot } from './lib.mts';
import { projectReady } from './web.mts';

const HOME = path.join(WORK, 'desktop');
const ROBOTS = path.join(WORK, 'robots');

/** The robot project to copy, from FWC_DOCS_ROBOT. */
function robotSource(): string {
  const source = process.env.FWC_DOCS_ROBOT;
  if (!source || !existsSync(path.join(source, 'build.gradle'))) {
    throw new Error('Set FWC_DOCS_ROBOT to a WPILib robot project, with its simulation running (see README.md)');
  }
  return source;
}

/** Copies the robot project, leaving out what Gradle and VS Code made. */
function copyRobot(name: string): string {
  const to = path.join(ROBOTS, name);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(ROBOTS, { recursive: true });
  const from = robotSource();
  cpSync(from, to, {
    recursive: true,
    filter: (file) => !['build', 'bin', '.gradle', '.vscode'].includes(path.relative(from, file).split(/[\\/]/)[0]),
  });
  return to;
}

/**
 * A copy of the robot project as WPILib makes it: none of the Robot tab's changes. It
 * takes out the simulator's WebSocket server, the web server and its imports, the
 * dashboards, and deleteOldFiles.
 */
function freshRobot(): string {
  const root = copyRobot('Robot2027');
  const gradle = path.join(root, 'build.gradle');
  writeFileSync(
    gradle,
    readFileSync(gradle, 'utf8')
      .replace(/^.*addWebsocketsServer\(\).*\r?\n/m, '')
      .replace(/deleteOldFiles = true/, 'deleteOldFiles = false'),
  );
  const robot = path.join(root, 'src', 'main', 'java', 'first', 'robot', 'Robot.java');
  if (existsSync(robot)) {
    writeFileSync(
      robot,
      readFileSync(robot, 'utf8')
        .replace(/^.*Serves the deploy folder.*\r?\n/m, '')
        .replace(/^.*WebServer\.start\(.*\r?\n/m, '')
        .replace(/^import .*\.WebServer;\r?\n/m, '')
        .replace(/^import .*\.Filesystem;\r?\n/m, ''),
    );
  }
  rmSync(path.join(root, 'src', 'main', 'deploy', 'dashboard'), { recursive: true, force: true });
  return root;
}

/** Starts the built desktop app with a new settings folder. */
async function launch(): Promise<{ app: ElectronApplication; page: Page }> {
  rmSync(HOME, { recursive: true, force: true });
  mkdirSync(HOME, { recursive: true });
  const electron = createRequire(path.join(REPO, 'apps', 'electron', 'package.json'))('electron') as unknown as string;
  const app = await _electron.launch({
    executablePath: electron,
    args: [path.join(import.meta.dirname, 'electron-main.cjs')],
    env: {
      ...process.env,
      FWC_CAPTURE_HOME: HOME,
      FWC_ELECTRON_MAIN: path.join(REPO, 'apps', 'electron', 'dist-electron', 'main.cjs'),
    },
  });
  const page = await app.firstWindow();
  await app.evaluate(({ BrowserWindow }, size) => {
    const win = BrowserWindow.getAllWindows()[0];
    win.setContentSize(size.width, size.height);
    win.center();
  }, VIEWPORT);
  await page.addInitScript(CURSOR_SCRIPT);
  // Show the capture's folders as a team's would be.
  const you = 'C:\\Users\\you';
  await page.addInitScript(
    pathsScript([
      [path.join(HOME, 'Documents'), `${you}\\Documents`],
      [ROBOTS, `${you}\\Documents`],
      [process.env.FWC_DOCS_ROBOT ? path.resolve(process.env.FWC_DOCS_ROBOT) : '\u0000', `${you}\\Documents\\Robot2027`],
    ]),
  );
  await page.reload();
  await page.waitForLoadState('domcontentloaded');
  page.on('pageerror', (e) => log('page error:', e.message));
  return { app, page };
}

/** Makes the next folder dialog answer with `folder`, as if the user picked it. */
async function nextFolder(app: ElectronApplication, folder: string) {
  await app.evaluate(({ dialog }, picked) => {
    dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [picked] })) as typeof dialog.showOpenDialog;
  }, folder);
}

/** Makes a project in the desktop app's default folder (in capture/.work). */
async function newDesktopProject(page: Page, name: string, template = 'FRC Dashboard') {
  if (!(await page.locator('dialog.new-project[open]').count())) await page.getByRole('button', { name: /New project/ }).first().click();
  await page.locator('dialog.new-project input[type="text"]').fill(name);
  await page.locator('.template-card', { hasText: template }).click();
  await page.locator('dialog.new-project .new-project-path', { hasText: name }).waitFor();
  await page.locator('dialog.new-project').getByRole('button', { name: 'Create' }).click();
  await projectReady(page, name, template);
}

const steps = (page: Page) => page.locator('.robot-step');
const stepButton = (page: Page, i: number) => steps(page).nth(i).locator('.robot-step-action button').first();

export const scenes: Record<string, (browser: Browser) => Promise<void>> = {
  /** The desktop app with no project yet, its New project dialog with a folder, and the View menu. */
  async basics() {
    const { app, page } = await launch();
    try {
      await page.getByText('No project is open').waitFor({ timeout: 30_000 }).catch(() => {});
      if (await page.getByText('No project is open').count()) {
        await page.waitForTimeout(500);
        await hideCursor(page);
        await shot(page, 'desktop-start-page');
      }
      await page.getByRole('button', { name: /New project/ }).first().click();
      await page.locator('dialog.new-project input[type="text"]').fill('Match Dashboard');
      await page.locator('dialog.new-project .new-project-path', { hasText: 'Match Dashboard' }).waitFor();
      await page.waitForTimeout(400);
      await hideCursor(page);
      await shot(page, 'desktop-new-project', { around: page.locator('dialog.new-project h2, dialog.new-project .new-project-name, dialog.new-project .new-project-location'), pad: 20 });
      await newDesktopProject(page, 'Match Dashboard');
      await page.getByRole('menuitem', { name: 'View' }).click();
      await page.waitForTimeout(400);
      await shot(page, 'desktop-view-menu', { around: [page.getByRole('menuitem', { name: 'View' }), page.locator('.MuiPopper-root')], pad: 12 });
      await page.keyboard.press('Escape');
      await page.getByRole('menuitem', { name: 'File' }).click();
      await page.waitForTimeout(400);
      await shot(page, 'desktop-file-menu', { around: [page.getByRole('menuitem', { name: 'File' }), page.locator('.MuiPopper-root')], pad: 12 });
      await page.keyboard.press('Escape');
      await page.getByRole('tab', { name: 'Robot' }).click();
      await page.waitForTimeout(500);
      await shot(page, 'robot-tab-unlinked', { around: page.locator('.sidebar'), pad: 0 });
    } finally {
      await app.close();
    }
  },

  /** Linking a robot project that has none of the changes, and making each one. */
  async 'robot-setup'() {
    const robot = freshRobot();
    const { app, page } = await launch();
    try {
      await newDesktopProject(page, 'Match Dashboard');
      await page.getByRole('tab', { name: 'Robot' }).click();
      await nextFolder(app, robot);
      await record(page, 'robot-tab-setup', async () => {
        await click(page, page.getByRole('button', { name: 'Choose robot project…' }), { pause: 1200 });
        await steps(page).first().waitFor();
        await page.waitForTimeout(800);
        await hideCursor(page);
        await shot(page, 'robot-tab-todo', { around: page.locator('.sidebar'), pad: 0 });
        await hideCursor(page, false);
        for (let i = 0; i < 4; i++) {
          const button = stepButton(page, i);
          if (!(await button.count())) continue;
          await click(page, button, { pause: 300 });
          await steps(page).nth(i).and(page.locator('.done')).waitFor({ timeout: 120_000 });
          await page.waitForTimeout(900);
        }
        await page.locator('.robot-scroll').evaluate((e) => e.scrollTo({ top: e.scrollHeight, behavior: 'smooth' }));
        await page.waitForTimeout(1500);
      });
      await hideCursor(page);
      await page.locator('.robot-scroll').evaluate((e) => e.scrollTo(0, 0));
      await page.waitForTimeout(300);
      await shot(page, 'robot-tab-done', { around: page.locator('.sidebar'), pad: 0 });
      await page.locator('.robot-scroll').evaluate((e) => e.scrollTo(0, e.scrollHeight));
      await page.waitForTimeout(300);
      await shot(page, 'robot-tab-links', { around: page.locator('.sidebar'), pad: 0 });
      log('  the Robot tab changed', robot);
    } finally {
      await app.close();
    }
  },

  /**
   * The dashboard served by the robot program: copies it into the robot project whose
   * simulation is running (a copy of FWC_DOCS_ROBOT would not be served), and opens
   * the landing page and the dashboard from the simulator's web server.
   */
  async 'robot-served'(browser) {
    const robot = robotSource();
    const { app, page } = await launch();
    try {
      await newDesktopProject(page, 'Match Dashboard');
      await page.getByRole('tab', { name: 'Robot' }).click();
      await nextFolder(app, robot);
      await page.getByRole('button', { name: 'Choose robot project…' }).click();
      await steps(page).first().waitFor();
      await stepButton(page, 2).click();
      await steps(page).nth(2).and(page.locator('.done')).waitFor({ timeout: 120_000 });
      await page.waitForTimeout(500);
    } finally {
      await app.close();
    }
    const context = await browser.newContext({ viewport: VIEWPORT });
    const site = await context.newPage();
    await site.goto('http://localhost:5800/dashboard/');
    await site.waitForTimeout(1000);
    await shot(site, 'robot-landing-page');
    await site.getByRole('link', { name: /Match Dashboard/ }).click();
    await site.waitForTimeout(5000);
    await shot(site, 'robot-served-dashboard');
    await context.close();
  },
};
