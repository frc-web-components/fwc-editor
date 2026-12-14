// `npm run dev`: builds the main process and the preload script, starts Vite's dev
// server for the page, and opens Electron on it. Restart it after changing src/main
// or src/preload; the page reloads by itself.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import electron from 'electron';
import { createServer } from 'vite';
import { buildElectron } from './build-electron.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));

await buildElectron();
const server = await createServer({ root });
await server.listen();
server.printUrls();

const env = { ...process.env, FWC_DEV_SERVER_URL: server.resolvedUrls.local[0] };
// Set in some tools' terminals (VS Code's extension host, for one); Electron would start as plain Node.
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(electron, ['.', ...process.argv.slice(2)], { cwd: root, stdio: 'inherit', env });
child.on('exit', async (code) => {
  await server.close();
  process.exit(code ?? 0);
});
