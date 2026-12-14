// Takes the docs' screenshots and recordings from the real editor.
//
//   npm run capture                      every scene
//   npm run capture -- web:menus         some scenes (web:<name>, desktop:<name> or templates:<name>)
//   npm run capture -- --list            the scenes' names
//
// See README.md for what it needs running first.
import path from 'node:path';
import { chromium } from 'playwright';
import { REPO, WORK, isListening, log, serveFolder } from './lib.mts';
import { scenes as desktopScenes } from './desktop.mts';
import { scenes as templateScenes } from './templates.mts';
import { scenes as webScenes } from './web.mts';

const groups: Record<string, Record<string, (browser: import('playwright').Browser) => Promise<void>>> = {
  web: webScenes,
  templates: templateScenes,
  desktop: desktopScenes,
};

const args = process.argv.slice(2);
const all = Object.entries(groups).flatMap(([group, scenes]) => Object.keys(scenes).map((name) => `${group}:${name}`));
if (args.includes('--list')) {
  console.log(all.join('\n'));
  process.exit(0);
}
const wanted = args.length ? all.filter((id) => args.some((a) => id === a || id.startsWith(a + ':') || id.split(':')[0] === a)) : all;
if (!wanted.length) throw new Error(`No scene matches ${args.join(' ')}. Run with --list to see them.`);

if (!(await isListening(5810))) {
  log('warning: nothing is listening on port 5810, so the editor has no NetworkTables data. See README.md.');
}

const server = await serveFolder(path.join(REPO, 'apps', 'web', 'dist'), 4173);
const browser = await chromium.launch();
let failed = 0;
try {
  for (const id of wanted) {
    const [group, name] = id.split(':');
    log(`scene ${id}`);
    try {
      await groups[group][name](browser);
    } catch (e) {
      failed++;
      log(`scene ${id} failed:`, e);
      // What the pages showed when it failed.
      const pages = browser.contexts().flatMap((c) => c.pages());
      for (const [i, page] of pages.entries()) {
        await page.screenshot({ path: path.join(WORK, `failed-${group}-${name}-${i}.png`) }).catch(() => {});
        await page.context().close().catch(() => {});
      }
    }
  }
} finally {
  await browser.close();
  server.close();
}
if (failed) {
  log(`${failed} scene(s) failed`);
  process.exit(1);
}
