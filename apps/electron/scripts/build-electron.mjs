// Builds the main process and the preload script into dist-electron/ as CommonJS.
// Each is built on its own, so the sandboxed preload is one file with no chunks to load.
import { rmSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const ENTRIES = { main: 'src/main/main.ts', preload: 'src/preload/preload.ts' };

export async function buildElectron() {
  rmSync(new URL('../dist-electron', import.meta.url), { recursive: true, force: true });
  for (const [name, entry] of Object.entries(ENTRIES)) {
    await build({
      root,
      configFile: false,
      logLevel: 'warn',
      build: {
        ssr: entry,
        outDir: 'dist-electron',
        emptyOutDir: false,
        target: 'node22',
        sourcemap: true,
        minify: false,
        rolldownOptions: { output: { format: 'cjs', entryFileNames: `${name}.cjs` } },
      },
    });
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await buildElectron();
