// A screenshot of each starter template, made in the editor and shown in its own tab
// with the preview's ↗ (pop-out) button.
import type { Browser, Page } from 'playwright';
import { VIEWPORT, log, shot } from './lib.mts';
import { newProject, openEditor } from './web.mts';

/** The templates, by the name the New project dialog shows. */
const TEMPLATES: Record<string, string> = {
  dashboard: 'FRC Dashboard',
  charts: 'Charts',
  commands: 'Commands',
  'custom-components': 'Custom Components',
  'field-basics': 'Field Basics',
  field: 'Field Planner',
  'sim-basics': 'Simulation Basics',
  sim: 'Simulator Dashboard',
  swerve: 'Swerve Drive',
};

/** Templates that talk to the simulator's WebSocket, which takes one page at a time. */
const SIMULATOR = new Set(['sim', 'sim-basics']);

/** What to do in a template's page before the screenshot, so it shows something happening. */
const ACT: Record<string, (app: Page) => Promise<void>> = {
  async charts(app) {
    // Spin the practice flywheel up to a target speed, then take a few shots.
    const track = app.locator('.MuiSlider-root').first();
    const box = (await track.boundingBox())!;
    await track.click({ position: { x: box.width * 0.7, y: box.height / 2 } });
    await app.waitForTimeout(3500);
    const shoot = app.getByRole('button', { name: /shoot/i }).first();
    for (let i = 0; i < 3; i++) {
      await shoot.click().catch(() => {});
      await app.waitForTimeout(1800);
    }
  },
  async commands(app) {
    const buttons = app.getByRole('button');
    // Run a few of the practice commands.
    for (const name of [/intake/i, /shoot/i, /score/i]) {
      const b = buttons.filter({ hasText: name }).first();
      if (await b.count()) await b.click().catch(() => {});
      await app.waitForTimeout(700);
    }
    await app.waitForTimeout(1500);
  },
  async 'custom-components'(app) {
    await app.setViewportSize({ width: VIEWPORT.width, height: 960 });
    await app.getByRole('button', { name: 'Two Piece' }).click();
    // Caught while the arm is on its way up.
    await app.getByRole('button', { name: 'Raise Arm' }).click();
    await app.waitForTimeout(900);
  },
  async swerve(app) {
    await app.locator('body').click({ position: { x: 5, y: 5 } });
    await app.keyboard.down('w');
    await app.keyboard.down('d');
    await app.waitForTimeout(1500);
  },
  async sim(app) {
    const enable = app.getByRole('button', { name: /^enable$/i }).first();
    await enable.waitFor({ timeout: 15_000 }).catch(() => {});
    if (await enable.count()) await enable.click().catch(() => {});
    await app.waitForTimeout(2500);
  },
  async 'sim-basics'(app) {
    const enable = app.getByRole('button', { name: /enable/i }).first();
    await enable.waitFor({ timeout: 15_000 }).catch(() => {});
    if (await enable.count()) await enable.click().catch(() => {});
    await app.waitForTimeout(2000);
  },
};

async function capture(browser: Browser, id: string, variant?: { name: string; act: (app: Page) => Promise<void> }) {
  const page = await openEditor(browser);
  await newProject(page, TEMPLATES[id], TEMPLATES[id]);
  const [app] = await Promise.all([page.waitForEvent('popup'), page.locator('.preview button[title="Open in a new tab"]').click()]);
  await app.setViewportSize(VIEWPORT);
  // The simulator serves one page at a time: close the project, so only the pop-out talks to it.
  if (SIMULATOR.has(id)) {
    await page.getByRole('menuitem', { name: 'File' }).click();
    await page.getByRole('menuitem', { name: 'Close Project' }).click();
  }
  await app.waitForTimeout(3000);
  await (variant?.act ?? ACT[id])?.(app).catch((e) => log('  could not act on', id, e));
  await shot(app, variant ? `template-${id}-${variant.name}` : `template-${id}`);
  await page.context().close();
}

export const scenes: Record<string, (browser: Browser) => Promise<void>> = {
  ...Object.fromEntries(Object.keys(TEMPLATES).map((id) => [id, (browser: Browser) => capture(browser, id)])),
  /** The Commands template reading the simulated robot's own scheduler. */
  'commands-your-robot': (browser) =>
    capture(browser, 'commands', {
      name: 'your-robot',
      async act(app) {
        await app.getByRole('radio', { name: /your robot/i }).check();
        await app.waitForTimeout(5000);
      },
    }),
};
