import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const { version, homepage } = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
  homepage?: string;
};

const git = (args: string) => execSync(`git ${args}`, { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim();

/** The commit the editor is built from; empty outside a git checkout. */
function gitCommit(): { hash: string; label: string } {
  try {
    const hash = git('rev-parse HEAD');
    // "-dirty": the build includes uncommitted changes, so the commit is only its base.
    return { hash, label: hash.slice(0, 7) + (git('status --porcelain') ? '-dirty' : '') };
  } catch {
    return { hash: '', label: '' };
  }
}

const commit = gitCommit();
// package.json's "homepage" is the GitHub repository, e.g. https://github.com/owner/repo.
const repoUrl = homepage?.replace(/#.*$/, '').replace(/\.git$/, '').replace(/\/+$/, '');
const commitUrl = repoUrl && commit.hash ? `${repoUrl}/commit/${commit.hash}` : '';

// Everything is bundled locally: the built `dist/` folder must work from any
// static HTTP server, under any sub-path, with no internet access.
export default defineConfig({
  base: './',
  plugins: [react()],
  // Shown in the toolbar (see src/version.ts).
  define: {
    __APP_VERSION__: JSON.stringify(version),
    __APP_COMMIT__: JSON.stringify(commit.label),
    __APP_COMMIT_URL__: JSON.stringify(commitUrl),
    __APP_BUILD_DATE__: JSON.stringify(new Date().toISOString()),
  },
  worker: { format: 'es' },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 16000,
    // esbuild.wasm and other binaries must stay separate files, never inlined.
    assetsInlineLimit: 0,
  },
  // The starter templates are outside the editor's folder, in the repository's templates/.
  server: { host: true, fs: { allow: [fileURLToPath(new URL('../..', import.meta.url))] } },
});
