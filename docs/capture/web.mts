// Scenes in the web editor. Each one starts with a new browser profile, so the editor
// makes "My App" from the FRC Dashboard template the way it does on a first visit.
import type { Browser, Page } from 'playwright';
import { CURSOR_SCRIPT, VIEWPORT, callouts, clearCallouts, click, drag, hideCursor, log, moveTo, record, shot, type } from './lib.mts';

export const EDITOR_URL = 'http://localhost:4173/';

/** Opens the editor in a new profile and waits for My App to build and connect. */
export async function openEditor(browser: Browser, options: { record?: boolean } = {}): Promise<Page> {
  const context = await browser.newContext({ viewport: VIEWPORT, acceptDownloads: true });
  await context.addInitScript(CURSOR_SCRIPT);
  const page = await context.newPage();
  page.on('pageerror', (e) => log('page error:', e.message));
  if (!options.record) {
    await page.goto(EDITOR_URL);
    await ready(page);
  }
  return page;
}

/** Waits for the open project to build, and its preview to connect to the robot. */
export async function ready(page: Page) {
  await page.locator('.statusbar', { hasText: 'Built in' }).waitFor({ timeout: 120_000 });
  await page.waitForTimeout(2500);
  await settle(page);
}

/** Makes a project from a template with the New project dialog, and waits for it to build. */
export async function newProject(page: Page, name: string, template: string) {
  if (!(await page.locator('dialog.new-project[open]').count())) await page.getByRole('button', { name: /New project/ }).first().click();
  await page.locator('dialog.new-project input[type="text"]').fill(name);
  await page.locator('.template-card', { has: page.getByText(template, { exact: true }) }).click();
  await page.locator('dialog.new-project').getByRole('button', { name: 'Create' }).click();
  await projectReady(page, name, template);
}

/**
 * Waits for a project that was just made or opened: its tab is the active one, and the
 * preview shows its page (the template's <title>), built.
 */
export async function projectReady(page: Page, name: string, template: string) {
  await page.getByRole('tab', { name: new RegExp(`^${escape(name)}`), selected: true }).waitFor({ timeout: 60_000 });
  const deadline = Date.now() + 120_000;
  for (;;) {
    const frame = await (await page.locator('.preview iframe').elementHandle().catch(() => null))?.contentFrame();
    // A new project's page is titled with its name; the template's own title is the fallback.
    if ([template, name].includes((await frame?.title().catch(() => '')) ?? '')) break;
    if (Date.now() > deadline) throw new Error(`The preview never showed ${template}`);
    await page.waitForTimeout(250);
  }
  await ready(page);
}

/** Clicks somewhere harmless so no editor text is selected and no menu is open. */
async function settle(page: Page) {
  await page.keyboard.press('Escape');
  await page.locator('.statusbar').click({ position: { x: 700, y: 5 } });
  await page.mouse.move(VIEWPORT.width - 10, VIEWPORT.height / 2);
}

export const preview = (page: Page) => page.frameLocator('.preview iframe');

/** Opens a file from the file tree, opening its folders on the way. */
export async function openFile(page: Page, filePath: string, options: { slow?: boolean } = {}) {
  await page.getByRole('tab', { name: 'Files' }).click();
  const parts = filePath.split('/').filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    const row = page.locator('.file-tree .tree-row', { has: page.locator('.tree-name', { hasText: new RegExp(`^${escape(parts[i])}$`) }) }).first();
    const isDir = i < parts.length - 1;
    if (isDir && (await row.locator('.tree-icon').textContent()) === '▾') continue;
    if (options.slow) await click(page, row.locator('.tree-name'));
    else await row.locator('.tree-name').click();
  }
  await page.locator('.tabs .tab.active', { hasText: parts.at(-1)! }).waitFor();
  await page.waitForTimeout(600);
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** A line of code in the editor that contains `text`. */
export const codeLine = (page: Page, text: string) => page.locator('.monaco-editor .view-line', { hasText: text }).first();

/** Selects `word` in the line of code that contains it, by double-clicking it. */
async function selectWord(page: Page, line: string, word: string, slow = false) {
  const target = codeLine(page, line).locator('span', { hasText: word }).last();
  const box = await target.boundingBox();
  const text = (await target.textContent()) ?? '';
  const at = text.indexOf(word);
  const x = box!.width * ((at + word.length / 2) / text.length);
  if (slow) await moveTo(page, target, { x, y: box!.height / 2 });
  await target.dblclick({ position: { x, y: box!.height / 2 } });
}

// ---- scenes ----------------------------------------------------------------------------

export const scenes: Record<string, (browser: Browser) => Promise<void>> = {
  /** The first visit: the editor makes My App and shows it. The tour screenshots. */
  async 'first-run'(browser) {
    const page = await openEditor(browser, { record: true });
    await record(page, 'first-run', async () => {
      await page.goto(EDITOR_URL);
      await ready(page);
      await page.waitForTimeout(1500);
    });
    // The home page's loop: the loaded workbench, with the match timer running.
    await hideCursor(page);
    await record(page, 'hero', () => page.waitForTimeout(5000));
    await shot(page, 'workbench');
    await callouts(page, [
      { target: page.locator('.titlebar'), label: '1', place: { x: 720, y: 18 } },
      { target: page.locator('.sidebar'), label: '2', place: 'br' },
      { target: page.locator('.editor-pane'), label: '3', place: 'tr' },
      { target: page.locator('.preview'), label: '4', place: { x: 150, y: 14 } },
      { target: page.locator('.console'), label: '5', place: { x: 200, y: 14 } },
      { target: page.locator('.statusbar'), label: '6', place: { x: 720, y: 10 } },
    ]);
    await shot(page, 'workbench-annotated');
    await clearCallouts(page);
    await page.context().close();
  },

  /** The menus in the title bar. */
  async menus(browser) {
    const page = await openEditor(browser);
    await page.getByRole('menuitem', { name: 'File' }).click();
    const menu = page.locator('[role="menu"], .MuiPopper-root').last();
    await menu.waitFor();
    await page.waitForTimeout(300);
    await hideCursor(page);
    await shot(page, 'file-menu', { around: [page.getByRole('menuitem', { name: 'File' }), menu], pad: 12 });
    await page.getByRole('menuitem', { name: 'Open Project' }).hover();
    await page.waitForTimeout(400);
    await shot(page, 'open-project-menu', { around: [page.getByRole('menuitem', { name: 'File' }), page.locator('.MuiPopper-root')], pad: 12 });
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await page.getByRole('menuitem', { name: 'Help' }).click();
    await page.getByRole('menuitem', { name: 'About FWC Editor' }).click();
    await page.getByRole('dialog').waitFor();
    await page.waitForTimeout(400);
    await shot(page, 'about-dialog', { around: page.getByRole('dialog'), pad: 16 });
    await page.context().close();
  },

  /** No project open: the start page, and the New project dialog. Then a project from another template. */
  async 'new-project'(browser) {
    const page = await openEditor(browser);
    await page.getByRole('menuitem', { name: 'File' }).click();
    await page.getByRole('menuitem', { name: 'Close Project' }).click();
    await page.getByText('No project is open').waitFor();
    await page.waitForTimeout(500);
    await hideCursor(page);
    await shot(page, 'start-page');
    await hideCursor(page, false);
    await record(page, 'new-project', async () => {
      await click(page, page.getByRole('button', { name: 'New project…' }), { pause: 600 });
      const name = page.locator('dialog.new-project input[type="text"]');
      await name.selectText();
      await type(page, 'Pit Display');
      await page.waitForTimeout(300);
      await click(page, page.locator('.template-card', { hasText: 'Field Planner' }), { pause: 800 });
      await hideCursor(page);
      await shot(page, 'new-project-dialog', { around: page.locator('dialog.new-project'), pad: 0 });
      await hideCursor(page, false);
      await click(page, page.locator('dialog.new-project').getByRole('button', { name: 'Create' }));
      await projectReady(page, 'Pit Display', 'Field Planner');
      await page.waitForTimeout(1500);
    });
    await page.context().close();
  },

  /** Changing code, the unsaved dot, and Ctrl+S rebuilding the preview. */
  async 'edit-save'(browser) {
    const page = await openEditor(browser);
    await widenPreview(page);
    await record(page, 'edit-save', async () => {
      await openFile(page, 'src/dashboard/ConnectionBar.tsx', { slow: true });
      await selectWord(page, 'FRC Dashboard', 'FRC', true);
      await page.waitForTimeout(300);
      await type(page, 'Team 2423');
      await page.waitForTimeout(600);
      await hideCursor(page);
      await shot(page, 'unsaved-file', { around: [page.locator('.tabs'), page.locator('.file-tree .tree-row', { hasText: 'ConnectionBar.tsx' }), codeLine(page, 'Team 2423')], pad: 6 });
      await hideCursor(page, false);
      await page.keyboard.press('Control+S');
      await ready(page);
      await page.waitForTimeout(800);
    });
    await page.context().close();
  },

  /** TypeScript completions in the code editor. */
  async intellisense(browser) {
    const page = await openEditor(browser);
    await openFile(page, 'src/dashboard/HeadingPanel.tsx');
    const line = codeLine(page, 'useNTValue<number>(TOPICS.heading)');
    await line.click();
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await type(page, 'const [voltage] = useNT');
    await page.waitForTimeout(400);
    await page.keyboard.press('Control+Space');
    await page.locator('.suggest-widget.visible').waitFor();
    await page.waitForTimeout(1200);
    await hideCursor(page);
    await shot(page, 'intellisense', { around: [page.locator('.suggest-widget.visible'), page.locator('.suggest-details').filter({ visible: true }), line], pad: 16 });
    await page.context().close();
  },

  /** A syntax error: the preview lists it, and the code editor underlines it. */
  async 'build-error'(browser) {
    const page = await openEditor(browser);
    await openFile(page, 'src/App.tsx');
    await codeLine(page, '<MatchPanel />').click();
    await page.keyboard.press('End');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Backspace');
    await page.keyboard.press('Control+S');
    await page.locator('.build-errors').waitFor();
    await page.waitForTimeout(1500);
    await settle(page);
    await hideCursor(page);
    await shot(page, 'build-error');
    await page.context().close();
  },

  /** Showing one component on its own, setting its props and binding one to a topic. */
  async 'preview-component'(browser) {
    const page = await openEditor(browser);
    await widenPreview(page);
    await openFile(page, 'src/dashboard/NumberCard.tsx');
    await record(page, 'preview-component', async () => {
      await click(page, page.locator('.codelens-decoration a', { hasText: 'Preview NumberCard' }), { pause: 300 });
      const props = page.locator('.props-panel');
      await props.locator('.props-table').waitFor();
      await page.waitForTimeout(1200);
      await setText(page, 'title', 'Shooter');
      await setText(page, 'unit', 'RPM');
      await setText(page, 'decimals', '0');
      await page.waitForTimeout(500);
      // Bind value to a topic: drag it from the Sources tab.
      await click(page, page.getByRole('tab', { name: 'Sources' }));
      await click(page, page.getByRole('searchbox', { name: 'Filter topics and devices by name' }));
      await type(page, 'shooter');
      await page.waitForTimeout(600);
      const topic = page.locator('.topic-row.is-topic', { has: page.locator('.tree-name', { hasText: /^Speed$/ }) });
      await drag(page, topic, propRow(page, 'value'));
      await page.waitForTimeout(2500);
    });
    await hideCursor(page);
    await shot(page, 'props-panel', { around: [page.locator('.preview'), page.locator('.props-panel')], pad: 0 });
    await shot(page, 'sources-filtered', { around: page.locator('.sidebar'), pad: 0 });
    // The generated code, and saving it as a file.
    await page.locator('.props-code summary').click();
    await page.waitForTimeout(400);
    await page.locator('.props-scroll').evaluate((e) => e.scrollTo(0, e.scrollHeight));
    await shot(page, 'generated-code', { around: page.locator('.props-panel'), pad: 0 });
    await page.getByRole('button', { name: 'Save as file…' }).click();
    const prompt = page.locator('dialog.text-prompt[open]');
    await prompt.waitFor();
    await page.waitForTimeout(400);
    await shot(page, 'save-as-file', { around: prompt, pad: 12 });
    await prompt.locator('input').fill('src/dashboard/ShooterSpeed.tsx');
    await prompt.getByRole('button', { name: 'OK' }).click();
    await page.locator('.tabs .tab.active', { hasText: 'ShooterSpeed.tsx' }).waitFor();
    await widenPreview(page, -260);
    await page.waitForTimeout(1500);
    await settle(page);
    await hideCursor(page);
    await shot(page, 'saved-component');
    await page.context().close();
  },

  /** The Sources tab: the topic tree, a struct opened, filters and the robot picker. */
  async sources(browser) {
    const page = await openEditor(browser);
    await page.getByRole('tab', { name: 'Sources' }).click();
    await page.waitForTimeout(800);
    await folder(page, 'SmartDashboard');
    await page.waitForTimeout(600);
    await hideCursor(page);
    await shot(page, 'sources-tab', { around: page.locator('.sidebar'), pad: 0 });
    await folder(page, 'SmartDashboard');
    for (const name of ['Telemetry', 'Robot', 'swerveDrive', 'getModuleVelocities', '0']) await folder(page, name);
    await page.waitForTimeout(600);
    await shot(page, 'sources-struct', { around: page.locator('.sidebar'), pad: 0 });
    await page.getByRole('combobox', { name: 'Filter topics and devices by type' }).selectOption('struct:Pose2d');
    await page.waitForTimeout(800);
    await shot(page, 'sources-type-filter', { around: page.locator('.sidebar'), pad: 0 });
    await page.context().close();
  },

  /** A template's practice robot, as mock data. It needs no robot simulation. */
  async 'sources-mock'(browser) {
    const page = await openEditor(browser);
    await newProject(page, 'Custom Components', 'Custom Components');
    await page.getByRole('tab', { name: 'Sources' }).click();
    await page.waitForTimeout(800);
    for (const name of ['SmartDashboard', 'Arm PID']) await folder(page, name);
    await page.waitForTimeout(600);
    await hideCursor(page);
    await shot(page, 'sources-mock', { around: page.locator('.sidebar'), pad: 0 });
    await page.context().close();
  },

  /** A previewed component sees the simulator's devices too. */
  async 'sources-sim'(browser) {
    const page = await openEditor(browser);
    await openFile(page, 'src/dashboard/NumberCard.tsx');
    const lens = page.locator('.codelens-decoration a', { hasText: 'Preview NumberCard' });
    await lens.waitFor();
    await lens.click();
    await page.locator('.props-table').waitFor();
    await page.getByRole('tab', { name: 'Sources' }).click();
    await page.locator('.topic-section', { hasText: 'NetworkTables' }).click();
    await page.locator('.topics-panel .nt-status', { hasText: 'devices' }).waitFor({ timeout: 30_000 });
    await page.waitForTimeout(1000);
    for (const name of ['DriverStation']) await folder(page, name);
    await page.waitForTimeout(800);
    await hideCursor(page);
    await shot(page, 'sources-sim', { around: page.locator('.sidebar'), pad: 0 });
    await page.locator('.topic-section', { hasText: 'NetworkTables' }).click();
    await page.context().close();
  },

  /** Dragging a topic into code inserts its name. */
  async 'drag-to-code'(browser) {
    const page = await openEditor(browser);
    await widenPreview(page, 120);
    await openFile(page, 'src/dashboard/topics.ts');
    await page.getByRole('tab', { name: 'Sources' }).click();
    await page.getByRole('searchbox', { name: 'Filter topics and devices by name' }).fill('zone');
    await page.waitForTimeout(800);
    await record(page, 'drag-to-code', async () => {
      await click(page, codeLine(page, "key: '/SmartDashboard/Shooter Ready'"), { at: { x: 30, y: 9 } });
      await page.keyboard.press('End');
      await page.keyboard.press('Enter');
      await type(page, "{ label: 'In Neutral Zone', key: ");
      await page.keyboard.press('Escape');
      await page.waitForTimeout(400);
      // Drop just past the end of the line's text, where the caret is.
      const line = codeLine(page, 'In Neutral Zone');
      const textBox = (await line.locator(':scope > span').boundingBox())!;
      const lineBox = (await line.boundingBox())!;
      const topic = page.locator('.topic-row.is-topic', { has: page.locator('.tree-name', { hasText: 'inNeutralZone' }) });
      await drag(page, topic, line, { toAt: { x: textBox.x + textBox.width - lineBox.x + 4, y: lineBox.height / 2 } });
      await page.waitForTimeout(500);
      await click(page, codeLine(page, 'In Neutral Zone'), { at: { x: 30, y: 9 } });
      await page.keyboard.press('End');
      const text = ((await codeLine(page, 'In Neutral Zone').textContent()) ?? '').replace(/\u00a0/g, ' ').trimEnd();
      await type(page, text.endsWith('}') ? ',' : ' },');
      await page.waitForTimeout(400);
      await page.keyboard.press('Control+S');
      await ready(page);
      await scrollPreviewTo(page, 'Has Game Piece');
      await page.waitForTimeout(1500);
    });
    await page.context().close();
  },

  /** The Packages tab, and previewing a component from a package. */
  async packages(browser) {
    const page = await openEditor(browser);
    await page.getByRole('tab', { name: 'Packages' }).click();
    await page.waitForTimeout(600);
    await hideCursor(page);
    await shot(page, 'packages-tab', { around: page.locator('.sidebar'), pad: 0 });
    await widenPreview(page);
    await record(page, 'package-component', async () => {
      const row = page.locator('.pkg-row', { has: page.locator('.pkg-name', { hasText: /^@frc-web-components\/react$/ }) });
      await click(page, row.locator('.pkg-preview'));
      const filter = page.locator('.menu-filter');
      await filter.waitFor();
      await page.waitForTimeout(800);
      await hideCursor(page);
      await shot(page, 'package-components-menu', { around: [page.locator('.menu').filter({ visible: true }), row], pad: 8 });
      await hideCursor(page, false);
      await type(page, 'Gyro');
      await page.waitForTimeout(400);
      await click(page, page.locator('.menu-items button', { hasText: /^Gyro/ }));
      await page.locator('.props-table').waitFor();
      await page.waitForTimeout(800);
      await click(page, page.getByRole('tab', { name: 'Sources' }));
      await click(page, page.getByRole('searchbox', { name: 'Filter topics and devices by name' }));
      await type(page, 'heading');
      await page.waitForTimeout(500);
      const topic = page.locator('.topic-row.is-topic', { has: page.locator('.tree-name', { hasText: /^Heading$/ }) });
      await drag(page, topic, propRow(page, 'value'));
      await page.waitForTimeout(2500);
    });
    await page.context().close();
  },

  /** Two projects open, one with unsaved changes. */
  async 'project-tabs'(browser) {
    const page = await openEditor(browser);
    await newProject(page, 'Shooter Tuning', 'Charts');
    await page.getByRole('tab', { name: /My App/ }).click();
    await projectReady(page, 'My App', 'FRC Dashboard');
    await openFile(page, 'src/App.tsx');
    await codeLine(page, 'useRobotConnection();').click();
    await page.keyboard.press('End');
    await type(page, ' // TODO');
    await settle(page);
    await page.getByRole('tab', { name: /Shooter Tuning/ }).hover();
    await page.waitForTimeout(800);
    await hideCursor(page);
    await shot(page, 'project-tabs', { clip: { x: 0, y: 0, width: 520, height: 40 } });
    await page.context().close();
  },

  /** Export Site gives a zip of the built dashboard; the pop-out shows it in a tab of its own. */
  async 'export-popout'(browser) {
    const page = await openEditor(browser);
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      (async () => {
        await page.getByRole('menuitem', { name: 'File' }).click();
        await page.getByRole('menuitem', { name: /Export Site/ }).click();
      })(),
    ]);
    log('  Export Site gave', download.suggestedFilename());
    const [popup] = await Promise.all([page.waitForEvent('popup'), page.locator('.preview button[title="Open in a new tab"]').click()]);
    await popup.setViewportSize(VIEWPORT);
    await popup.waitForTimeout(4000);
    await shot(popup, 'dashboard-popout');
    await page.context().close();
  },
  /** The first-dashboard tutorial, start to end: a generated ShooterSpeed component, added to the app. */
  async 'first-dashboard'(browser) {
    const page = await openEditor(browser);
    await openFile(page, 'src/dashboard/NumberCard.tsx');
    const lens = page.locator('.codelens-decoration a', { hasText: 'Preview NumberCard' });
    await lens.waitFor();
    await lens.click();
    await page.locator('.props-table').waitFor();
    await page.waitForTimeout(800);
    for (const [name, text] of [['title', 'Shooter'], ['unit', 'RPM'], ['decimals', '0']]) await setText(page, name, text);
    const value = propRow(page, 'value');
    await value.getByRole('combobox', { name: 'How value is set' }).selectOption('topic');
    await value.locator('.prop-input input').fill('/SmartDashboard/Shooter/Speed');
    await value.locator('.prop-input input').press('Enter');
    await page.waitForTimeout(800);
    await page.getByRole('button', { name: 'Save as file…' }).click();
    const prompt = page.locator('dialog.text-prompt[open]');
    await prompt.locator('input').fill('src/dashboard/ShooterSpeed.tsx');
    await prompt.getByRole('button', { name: 'OK' }).click();
    await page.locator('.tabs .tab.active', { hasText: 'ShooterSpeed.tsx' }).waitFor();
    await page.getByRole('button', { name: 'Show app' }).click();
    // Add it to the app: an import, and a Grid item after the alerts.
    await openFile(page, 'src/App.tsx');
    await codeLine(page, "import { useRobotConnection }").click({ position: { x: 5, y: 8 } });
    await page.keyboard.press('End');
    await page.keyboard.press('Enter');
    await page.keyboard.insertText("import ShooterSpeed from './dashboard/ShooterSpeed';");
    await page.keyboard.press('Escape');
    await codeLine(page, '<AlertsPanel />').click({ position: { x: 5, y: 8 } });
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('End');
    for (const line of ['<Grid size={{ xs: 12, sm: 6, md: 4 }}>', '<ShooterSpeed />', '</Grid>']) {
      await page.keyboard.press('Enter');
      await page.keyboard.insertText(line);
      await page.keyboard.press('Escape');
    }
    await page.keyboard.press('Shift+Alt+F');
    await page.waitForTimeout(800);
    await page.keyboard.press('Control+S');
    await ready(page);
    await codeLine(page, '<ShooterSpeed />').scrollIntoViewIfNeeded();
    await scrollPreviewTo(page, 'RPM');
    await page.waitForTimeout(2500);
    await hideCursor(page);
    await shot(page, 'first-dashboard-result');
    const [popup] = await Promise.all([page.waitForEvent('popup'), page.locator('.preview button[title="Open in a new tab"]').click()]);
    await popup.setViewportSize({ width: VIEWPORT.width, height: 1420 });
    await popup.waitForTimeout(4000);
    await shot(popup, 'first-dashboard-app', { clip: { x: 0, y: 0, width: VIEWPORT.width, height: 1420 } });
    await page.context().close();
  },
};

// ---- helpers for the scenes above ------------------------------------------------------

/** Makes the preview column wider by dragging the separator before it. */
async function widenPreview(page: Page, by = 260) {
  const sep = page.locator('.separator').nth(1);
  const box = (await sep.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x - by, box.y + box.height / 2, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(300);
  await settle(page);
}

const propRow = (page: Page, name: string) => page.locator('.props-table tr', { has: page.locator('.prop-name', { hasText: new RegExp(`^${name}$`) }) });

/** Sets a prop to a typed value. An optional prop starts "Not set", so it picks Value for it first. */
async function setText(page: Page, name: string, text: string) {
  const row = propRow(page, name);
  const input = row.locator('.prop-input input').first();
  if (!(await input.count())) {
    const mode = row.getByRole('combobox', { name: `How ${name} is set` });
    await moveTo(page, mode);
    await mode.selectOption('value');
    await input.waitFor();
  }
  await click(page, input);
  await page.keyboard.press('Control+A');
  await type(page, text, 60);
  await page.waitForTimeout(300);
}

/** Opens (or closes) a folder in the Sources tree by its name. */
async function folder(page: Page, name: string) {
  // The last row of that name: the one just opened, deeper than any earlier one (Telemetry/Robot, not /Robot).
  const row = page.locator('.topics-panel .topic-row', { has: page.locator('.tree-name', { hasText: new RegExp(`^${escape(name)}$`) }) }).last();
  await row.click();
  await page.waitForTimeout(150);
}

/** Scrolls the previewed app so the text is in view. */
async function scrollPreviewTo(page: Page, text: string) {
  await preview(page).getByText(text).first().scrollIntoViewIfNeeded();
}
