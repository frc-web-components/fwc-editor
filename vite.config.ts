import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const { version } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as { version: string };

/** Short commit hash, with "-dirty" for uncommitted changes; empty outside a git checkout. */
function gitCommit(): string {
  try {
    const hash = execSync('git rev-parse --short HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    const dirty = execSync('git status --porcelain', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();
    return dirty ? `${hash}-dirty` : hash;
  } catch {
    return '';
  }
}

// Everything is bundled locally: the built `dist/` folder must work from any
// static HTTP server, under any sub-path, with no internet access.
export default defineConfig({
  base: './',
  plugins: [react()],
  // Shown in the toolbar (see src/version.ts).
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __APP_COMMIT__: JSON.stringify(gitCommit()),
    __APP_BUILD_DATE__: JSON.stringify(new Date().toISOString()),
  },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 16000,
    // esbuild.wasm and other binaries must stay separate files, never inlined.
    assetsInlineLimit: 0,
  },
  server: { host: true },
});
