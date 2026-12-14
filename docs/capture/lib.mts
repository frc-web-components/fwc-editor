// Helpers the capture scripts share: a static server for the built editor, a recorder
// that turns a page's screencast into an MP4, a cursor that shows up in recordings,
// numbered callouts for screenshots, and smooth mouse moves.
import { spawnSync } from 'node:child_process';
import { createReadStream, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import { createConnection } from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Locator, Page } from 'playwright';

export const DOCS = fileURLToPath(new URL('..', import.meta.url));
export const REPO = path.resolve(DOCS, '..');
export const WORK = path.join(DOCS, 'capture', '.work');
export const SHOTS = path.join(DOCS, 'static', 'img', 'screenshots');
export const VIDEOS = path.join(DOCS, 'static', 'video');

/** The size of every capture, in CSS pixels. */
export const VIEWPORT = { width: 1440, height: 900 };

export function log(...args: unknown[]) {
  console.log(new Date().toISOString().slice(11, 19), ...args);
}

// ---- servers ---------------------------------------------------------------------------

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.tgz': 'application/gzip',
};

/** Serves a folder over plain HTTP, as a team would serve the built editor. */
export function serveFolder(folder: string, port: number): Promise<Server> {
  const root = path.resolve(folder);
  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost');
    let file = path.join(root, decodeURIComponent(url.pathname));
    if (!file.startsWith(root)) {
      res.writeHead(403).end();
      return;
    }
    if (existsSync(file) && statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!existsSync(file)) {
      res.writeHead(404).end('Not found');
      return;
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(port, () => resolve(server)));
}

/** Whether something is listening on a port of this computer. */
export function isListening(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = createConnection({ port, host: '127.0.0.1' });
    socket.once('connect', () => (socket.destroy(), resolve(true)));
    socket.once('error', () => resolve(false));
  });
}

// ---- recording -------------------------------------------------------------------------

interface Frame {
  data: Buffer;
  /** Seconds. */
  time: number;
}

/**
 * Records what happens on the page while `run` runs, from Chromium's screencast, and
 * writes it as an MP4 to static/video/<name>.mp4. Frames only come when the page
 * changes, so each one is held until the next.
 */
export async function record(page: Page, name: string, run: () => Promise<void>) {
  log(`recording ${name}`);
  const cdp = await page.context().newCDPSession(page);
  const frames: Frame[] = [];
  cdp.on('Page.screencastFrame', (f) => {
    frames.push({ data: Buffer.from(f.data, 'base64'), time: f.metadata.timestamp ?? Date.now() / 1000 });
    void cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 90, everyNthFrame: 1 });
  const started = Date.now() / 1000;
  await page.waitForTimeout(400);
  await run();
  await page.waitForTimeout(800);
  const stopped = Date.now() / 1000;
  await cdp.send('Page.stopScreencast');
  await cdp.detach();
  await encode(name, frames, started, stopped);
}

async function encode(name: string, frames: Frame[], started: number, stopped: number) {
  if (!frames.length) throw new Error(`No frames recorded for ${name}`);
  const dir = path.join(WORK, 'frames', name);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  mkdirSync(VIDEOS, { recursive: true });
  // The concat demuxer shows each frame for its duration: until the next frame, and the
  // last one until recording stopped.
  const lines: string[] = [];
  frames.forEach((f, i) => {
    const file = `f${String(i).padStart(5, '0')}.jpg`;
    writeFileSync(path.join(dir, file), f.data);
    const next = i + 1 < frames.length ? frames[i + 1].time : Math.max(stopped, f.time + 0.5);
    const from = i === 0 ? Math.min(started, f.time) : f.time;
    lines.push(`file '${file}'`, `duration ${Math.max(next - from, 0.001).toFixed(4)}`);
  });
  // The concat demuxer needs the last file repeated for its duration to count.
  lines.push(`file 'f${String(frames.length - 1).padStart(5, '0')}.jpg'`);
  writeFileSync(path.join(dir, 'frames.txt'), lines.join('\n'));
  const out = path.join(VIDEOS, `${name}.mp4`);
  const result = spawnSync(
    'ffmpeg',
    [
      '-y', '-loglevel', 'error',
      '-f', 'concat', '-safe', '0', '-i', 'frames.txt',
      '-vf', 'fps=30,scale=trunc(iw/2)*2:trunc(ih/2)*2,format=yuv420p',
      '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-movflags', '+faststart', '-an',
      out,
    ],
    { cwd: dir, stdio: 'inherit' },
  );
  if (result.status !== 0) throw new Error(`ffmpeg failed for ${name}`);
  log(`  wrote ${path.relative(DOCS, out)} (${frames.length} frames, ${(stopped - started).toFixed(1)} s)`);
}

// ---- screenshots -----------------------------------------------------------------------

type Box = { x: number; y: number; width: number; height: number };

/** Saves a screenshot to static/img/screenshots/<name>.png: the page, a part of it, or around an element. */
export async function shot(page: Page, name: string, options: { clip?: Box; around?: Locator | Locator[]; pad?: number } = {}) {
  mkdirSync(SHOTS, { recursive: true });
  let clip = options.clip;
  if (options.around) {
    const elements = (await Promise.all([options.around].flat().map((l) => l.all()))).flat();
    const boxes = await Promise.all(elements.map((l) => l.boundingBox()));
    clip = union(boxes.filter((b): b is Box => !!b), options.pad ?? 8, page.viewportSize() ?? VIEWPORT);
  }
  const file = path.join(SHOTS, `${name}.png`);
  await page.screenshot({ path: file, clip, animations: 'disabled', caret: 'hide', scale: 'css' });
  log(`  wrote ${path.relative(DOCS, file)}`);
}

function union(boxes: Box[], pad: number, view: { width: number; height: number }): Box {
  if (!boxes.length) throw new Error('Nothing to take a screenshot of');
  const x1 = Math.max(0, Math.min(...boxes.map((b) => b.x)) - pad);
  const y1 = Math.max(0, Math.min(...boxes.map((b) => b.y)) - pad);
  const x2 = Math.min(view.width, Math.max(...boxes.map((b) => b.x + b.width)) + pad);
  const y2 = Math.min(view.height, Math.max(...boxes.map((b) => b.y + b.height)) + pad);
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

/** Numbered outlines around parts of the page, for a labelled screenshot. `clearCallouts` removes them. */
type Place = 'tl' | 'tr' | 'bl' | 'br' | 'c' | { x: number; y: number };

/**
 * Numbered outlines around parts of the page, for a labelled screenshot. A badge goes
 * in a corner of its outline (`place`), or at a point in it. `clearCallouts` removes them.
 */
export async function callouts(page: Page, items: { target: Locator; label: string; place?: Place }[]) {
  const boxes = await Promise.all(items.map(async (i) => ({ box: await i.target.boundingBox(), label: i.label, place: i.place ?? 'tl' })));
  await page.evaluate((list) => {
    for (const { box, label, place } of list) {
      if (!box) continue;
      const outline = document.createElement('div');
      outline.className = 'fwc-docs-callout';
      Object.assign(outline.style, {
        position: 'fixed', left: `${box.x + 2}px`, top: `${box.y + 2}px`, width: `${box.width - 4}px`, height: `${box.height - 4}px`,
        border: '2px solid #ffb300', borderRadius: '6px', boxShadow: '0 0 0 2px rgba(0,0,0,.45)', zIndex: '2147483646', pointerEvents: 'none',
      });
      const badge = document.createElement('div');
      badge.className = 'fwc-docs-callout';
      badge.textContent = label;
      const size = 26;
      const bx = typeof place === 'object' ? box.x + place.x - size / 2 : place === 'c' ? box.x + box.width / 2 - size / 2 : place === 'tr' || place === 'br' ? box.x + box.width - size - 8 : box.x + 8;
      const by = typeof place === 'object' ? box.y + place.y - size / 2 : place === 'c' ? box.y + box.height / 2 - size / 2 : place === 'bl' || place === 'br' ? box.y + box.height - size - 8 : box.y + 8;
      Object.assign(badge.style, {
        position: 'fixed', left: `${bx}px`, top: `${by}px`, width: `${size}px`, height: `${size}px`, borderRadius: '50%',
        background: '#ffb300', color: '#1a1a1a', font: '700 15px/26px system-ui, sans-serif', textAlign: 'center',
        boxShadow: '0 1px 4px rgba(0,0,0,.6)', zIndex: '2147483647', pointerEvents: 'none',
      });
      document.documentElement.append(outline, badge);
    }
  }, boxes);
}

export async function clearCallouts(page: Page) {
  await page.evaluate(() => document.querySelectorAll('.fwc-docs-callout').forEach((e) => e.remove()));
}

// ---- the cursor ------------------------------------------------------------------------

/**
 * A script for every page: draws an arrow where the mouse is, and a ring where it
 * presses, because screencasts don't show the system's cursor. Only the top page has
 * one; inside the preview's iframe it stays where it entered. It's a popover, in the
 * top layer, so it stays above modal <dialog>s, which are there too: it's shown again
 * whenever a modal dialog opens, to come after it.
 */
export const CURSOR_SCRIPT = `(() => {
  if (window.top !== window) return;
  let layer, cursor, modal = null;
  const raise = () => {
    const now = document.querySelector('dialog:modal');
    if (now === modal) return;
    modal = now;
    if (layer.matches(':popover-open')) layer.hidePopover();
    layer.showPopover();
  };
  const add = () => {
    if (layer || !document.body) return;
    layer = document.createElement('div');
    layer.id = 'fwc-docs-layer';
    layer.popover = 'manual';
    Object.assign(layer.style, { position: 'fixed', inset: '0', width: '100vw', height: '100vh', margin: '0', padding: '0', border: '0', background: 'transparent', overflow: 'visible', pointerEvents: 'none' });
    cursor = document.createElement('div');
    cursor.id = 'fwc-docs-cursor';
    cursor.innerHTML = '<svg width="22" height="26" viewBox="0 0 22 26"><path d="M2 2 L2 21 L7 16.5 L10.5 24 L14 22.5 L10.6 15.2 L17 15.2 Z" fill="#fff" stroke="#111" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    Object.assign(cursor.style, { position: 'absolute', left: '-40px', top: '-40px', width: '22px', height: '26px', transform: 'translate(-2px,-2px)', filter: 'drop-shadow(0 1px 2px rgba(0,0,0,.5))' });
    layer.append(cursor);
    document.body.append(layer);
    layer.showPopover();
    new MutationObserver(raise).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['open'], childList: true });
    const move = (e) => { cursor.style.left = e.clientX + 'px'; cursor.style.top = e.clientY + 'px'; };
    for (const type of ['mousemove', 'pointermove', 'dragover', 'drag']) window.addEventListener(type, move, true);
    window.addEventListener('mousedown', (e) => {
      const r = document.createElement('div');
      Object.assign(r.style, { position: 'absolute', left: e.clientX - 14 + 'px', top: e.clientY - 14 + 'px', width: '28px', height: '28px', borderRadius: '50%', border: '3px solid #ffb300', boxSizing: 'border-box', transition: 'transform .35s ease-out, opacity .35s ease-out' });
      layer.insertBefore(r, cursor);
      requestAnimationFrame(() => { r.style.transform = 'scale(1.6)'; r.style.opacity = '0'; });
      setTimeout(() => r.remove(), 400);
    }, true);
  };
  if (document.body) add();
  document.addEventListener('DOMContentLoaded', add);
})();`;

/**
 * A script that shows paths in the page as a reader's own would look: each `from`
 * becomes its `to`, in text and in tooltips, as the page changes. The captures keep
 * their files in capture/.work, a path nobody else has.
 */
export function pathsScript(replace: [from: string, to: string][]) {
  return `(() => {
    if (window.top !== window) return;
    const pairs = ${JSON.stringify(replace)};
    const fix = (text) => { for (const [a, b] of pairs) text = text.split(a).join(b); return text; };
    const walk = (root) => {
      const it = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      for (let n = it.nextNode(); n; n = it.nextNode()) { const t = fix(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; }
      if (root.querySelectorAll) for (const e of root.querySelectorAll('[title]')) { const t = fix(e.title); if (t !== e.title) e.title = t; }
    };
    const start = () => {
      walk(document.body);
      new MutationObserver((records) => {
        for (const r of records) {
          if (r.type === 'characterData') { const t = fix(r.target.nodeValue); if (t !== r.target.nodeValue) r.target.nodeValue = t; }
          for (const n of r.addedNodes) n.nodeType === 3 ? (n.nodeValue = fix(n.nodeValue)) : n.nodeType === 1 && walk(n);
        }
      }).observe(document.body, { subtree: true, childList: true, characterData: true });
    };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  })();`;
}

/** Hides the drawn cursor, for screenshots. */
export async function hideCursor(page: Page, hidden = true) {
  await page.evaluate((h) => {
    const c = document.getElementById('fwc-docs-cursor');
    if (c) c.style.visibility = h ? 'hidden' : 'visible';
  }, hidden);
}

// ---- moving like a person --------------------------------------------------------------

const last = new WeakMap<Page, { x: number; y: number }>();

/** Moves the mouse to the middle of an element (or a point in it), in steps, so recordings show the way there. */
export async function moveTo(page: Page, target: Locator, at?: { x: number; y: number }) {
  await target.scrollIntoViewIfNeeded();
  const box = await target.boundingBox();
  if (!box) throw new Error(`No box for ${target}`);
  const x = box.x + (at ? at.x : box.width / 2);
  const y = box.y + (at ? at.y : box.height / 2);
  const from = last.get(page) ?? { x: VIEWPORT.width / 2, y: VIEWPORT.height / 2 };
  const steps = Math.max(8, Math.min(40, Math.round(Math.hypot(x - from.x, y - from.y) / 18)));
  await page.mouse.move(x, y, { steps });
  last.set(page, { x, y });
}

/** Moves to an element and clicks it. */
export async function click(page: Page, target: Locator, options: { at?: { x: number; y: number }; pause?: number } = {}) {
  await moveTo(page, target, options.at);
  await page.waitForTimeout(150);
  await page.mouse.down();
  await page.mouse.up();
  await page.waitForTimeout(options.pause ?? 300);
}

/** Drags one element onto another, slowly enough to follow, as HTML drag and drop. */
export async function drag(page: Page, from: Locator, to: Locator, options: { toAt?: { x: number; y: number } } = {}) {
  await moveTo(page, from);
  await page.mouse.down();
  await page.waitForTimeout(150);
  const box = await to.boundingBox();
  if (!box) throw new Error(`No box for ${to}`);
  const x = box.x + (options.toAt?.x ?? box.width / 2);
  const y = box.y + (options.toAt?.y ?? box.height / 2);
  await page.mouse.move(x, y, { steps: 40 });
  // A drop only lands where a dragover accepted it, and the last step may fire only a
  // dragenter, so move a little more there.
  await page.waitForTimeout(200);
  await page.mouse.move(x + 1, y);
  await page.waitForTimeout(100);
  await page.mouse.move(x, y);
  last.set(page, { x, y });
  await page.waitForTimeout(400);
  await page.mouse.up();
  await page.waitForTimeout(300);
}

/** Types like a person, so recordings show it. */
export async function type(page: Page, text: string, delay = 45) {
  await page.keyboard.type(text, { delay });
}

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
