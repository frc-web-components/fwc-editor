// The Electron main process: one window with the editor in it.
//
// The built editor (dist/) is served from fwc://app/. It's a standard scheme, so
// relative URLs, fetch, module workers and IndexedDB work as they do over http, which
// they don't from file://. It isn't marked secure, the same as the web editor on plain
// HTTP: a secure page would block the preview's ws:// connections to the robot as
// mixed content. With `npm run dev` the page comes from Vite's dev server instead.
import { app, BrowserWindow, dialog, ipcMain, net, protocol, shell, type IpcMainInvokeEvent } from 'electron';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { IPC } from '../shared/bridge';
import * as folders from './folders';

const SCHEME = 'fwc';
const DIST = path.join(__dirname, '../dist');
const devServer = process.env.FWC_DEV_SERVER_URL;
/** Where the editor's page is served from; every URL of the app starts with it and "/". */
const appBase = devServer ? new URL(devServer).origin : `${SCHEME}://app`;

protocol.registerSchemesAsPrivileged([
  { scheme: SCHEME, privileges: { standard: true, supportFetchAPI: true, corsEnabled: true, stream: true, codeCache: true } },
]);

function serveDist() {
  protocol.handle(SCHEME, (request) => {
    const file = path.join(DIST, decodeURIComponent(new URL(request.url).pathname));
    const inside = path.relative(DIST, file);
    if (inside.startsWith('..') || path.isAbsolute(inside)) return new Response('Not found', { status: 404 });
    return net.fetch(pathToFileURL(file).href);
  });
}

/**
 * Whether an IPC call comes from the editor's page. The preview is in a sandboxed
 * iframe and its pop-out window is a blob: URL, so neither passes.
 */
const fromEditor = (e: IpcMainInvokeEvent) => !!e.senderFrame?.url.startsWith(appBase + '/');

function handle(channel: string, listener: (e: IpcMainInvokeEvent, ...args: unknown[]) => unknown) {
  ipcMain.handle(channel, (e, ...args) => {
    if (!fromEditor(e)) throw new Error(`${channel} is only for the editor`);
    return listener(e, ...args);
  });
}

handle(IPC.saveFile, async (e, name, data) => {
  if (typeof name !== 'string' || !(data instanceof Uint8Array)) throw new Error('saveFile(name, data) takes a string and a Uint8Array');
  const ext = path.extname(name).slice(1);
  const options = {
    defaultPath: path.join(app.getPath('downloads'), path.basename(name)),
    filters: ext ? [{ name: `${ext.toUpperCase()} file`, extensions: [ext] }] : [],
  };
  const win = BrowserWindow.fromWebContents(e.sender);
  const result = win ? await dialog.showSaveDialog(win, options) : await dialog.showSaveDialog(options);
  if (result.canceled || !result.filePath) return false;
  await writeFile(result.filePath, data);
  return true;
});

handle(IPC.folders.pick, folders.pick);
handle(IPC.folders.list, folders.list);
handle(IPC.folders.readText, folders.readText);
handle(IPC.folders.write, folders.write);
handle(IPC.folders.removeDir, folders.removeDir);

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    title: 'FWC Editor',
    backgroundColor: '#1e1e1e',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });

  win.webContents.setWindowOpenHandler(({ url }) => {
    // The preview's pop-out opens the built page as a blob: URL in a window of its own.
    if (url.startsWith('blob:')) return { action: 'allow' };
    // Links, such as the commit in the version card, open in the browser.
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e, url) => {
    if (!url.startsWith(appBase + '/')) e.preventDefault();
  });
  // The editor asks before unloading with unsaved changes. A browser shows its own
  // question for it; Electron only cancels the close, so ask here.
  win.webContents.on('will-prevent-unload', (e) => {
    const choice = dialog.showMessageBoxSync(win, {
      type: 'question',
      buttons: ['Close without saving', 'Cancel'],
      defaultId: 1,
      cancelId: 1,
      message: 'You have unsaved changes.',
      detail: 'Close anyway? Your changes will be lost.',
    });
    if (choice === 0) e.preventDefault();
  });

  void win.loadURL(devServer ?? `${appBase}/index.html`);
}

// Projects are kept in the window's IndexedDB, so one app at a time.
if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', () => {
    const win = BrowserWindow.getAllWindows()[0];
    if (win?.isMinimized()) win.restore();
    win?.focus();
  });
  void app.whenReady().then(() => {
    if (!devServer) serveDist();
    createWindow();
    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });
  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
