// The Vite settings every app that embeds the editor needs (apps/web, apps/electron).
// An app's vite.config.ts adds `fwcEditor()` after `react()`:
//
//   plugins: [react(), fwcEditor()]
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Plugin } from 'vite';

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

const editorModules = fileURLToPath(new URL('./node_modules/', import.meta.url)).replaceAll('\\', '/');

export function fwcEditor(): Plugin {
  return {
    name: 'fwc-editor',
    config(config) {
      const commit = gitCommit();
      // package.json's "homepage" is the GitHub repository, e.g. https://github.com/owner/repo.
      const repoUrl = homepage?.replace(/#.*$/, '').replace(/\.git$/, '').replace(/\/+$/, '');
      const commitUrl = repoUrl && commit.hash ? `${repoUrl}/commit/${commit.hash}` : '';
      return {
        // Everything is bundled locally: the built site must work from any static
        // HTTP server, under any sub-path, with no internet access.
        base: config.base ?? './',
        // The offline registry (npm run registry) is served from the editor's public/.
        publicDir: config.publicDir ?? fileURLToPath(new URL('./public', import.meta.url)),
        // Shown in the toolbar (see src/version.ts). FWC_EDITOR_VERSION overrides the
        // version, as the desktop release workflow does with the release's tag.
        define: {
          __APP_VERSION__: JSON.stringify(process.env.FWC_EDITOR_VERSION || version),
          __APP_COMMIT__: JSON.stringify(commit.label),
          __APP_COMMIT_URL__: JSON.stringify(commitUrl),
          __APP_BUILD_DATE__: JSON.stringify(new Date().toISOString()),
        },
        resolve: {
          // React comes from the editor's own node_modules (React 19). Vite's dev
          // server pre-bundles react/jsx-runtime from the app's folder, which would find
          // the templates' React 18 at the repository root: two Reacts.
          alias: [{ find: /^(react|react-dom)(\/.*)?$/, replacement: `${editorModules}$1$2` }],
        },
        worker: { format: 'es' },
        build: {
          target: 'es2022',
          chunkSizeWarningLimit: 16000,
          // esbuild.wasm and other binaries must stay separate files, never inlined.
          assetsInlineLimit: 0,
        },
        // The editor's source and the starter templates (in the repository's
        // templates/) are outside the app's folder.
        server: { fs: { allow: [fileURLToPath(new URL('../..', import.meta.url))] } },
      };
    },
  };
}
