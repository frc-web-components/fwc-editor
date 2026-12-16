// Bundles the sandbox that live examples run in and the editor for their code. Both get
// @frc-web-components/react from its source in this repository, so the examples always run,
// and suggest, the version the docs describe. It runs when the docs start and build, and
// again when one of these changes.

import { copyFile, mkdir, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { LoadContext, Plugin } from '@docusaurus/types';
import { build } from 'esbuild';
import { collectTypes } from './types';

/**
 * A folder of static files, next to static/. It's in .gitignore. Building has its own, as a
 * dev server that's running meanwhile could be writing a file the build copies.
 */
export const LIVE_STATIC_DIR = `.live/${process.env.NODE_ENV === 'production' ? 'build' : 'dev'}`;

export default function liveExamples({ siteDir }: LoadContext): Plugin {
  const repo = path.dirname(siteDir);
  const sandbox = path.join(siteDir, 'live/sandbox');
  const editor = path.join(siteDir, 'live/editor');
  const out = path.join(siteDir, LIVE_STATIC_DIR, 'live');
  const packages = path.join(repo, 'packages');

  return {
    name: 'live-examples',

    async loadContent() {
      try {
        await stat(path.join(repo, 'node_modules/react-dom'));
      } catch {
        throw new Error(`The live examples need the packages of the whole repository. Run "npm install" in ${repo}.`);
      }
      await mkdir(path.join(out, 'field-images'), { recursive: true });
      await build({
        entryPoints: [path.join(sandbox, 'index.tsx')],
        outfile: path.join(out, 'sandbox.js'),
        bundle: true,
        minify: true,
        // A classic script: the sandbox has no origin, and can't load modules.
        format: 'iife',
        target: 'es2022',
        jsx: 'automatic',
        define: { 'process.env.NODE_ENV': '"production"' },
        alias: {
          '@frc-web-components/react': path.join(packages, 'react/src/index.ts'),
          '@frc-web-components/wpilib-ws': path.join(packages, 'wpilib-ws/src/index.ts'),
          // One React for the sandbox and the package, not this site's own.
          react: path.join(repo, 'node_modules/react'),
          'react-dom': path.join(repo, 'node_modules/react-dom'),
        },
        logLevel: 'warning',
      });
      await copyFile(path.join(sandbox, 'index.html'), path.join(out, 'index.html'));
      await copyFile(path.join(sandbox, 'camera.svg'), path.join(out, 'camera.svg'));
      await copyFile(
        path.join(repo, 'templates/dashboard/public/field-images/2026-field.jpg'),
        path.join(out, 'field-images/2026-field.jpg'),
      );

      // The editor, which the page itself loads, as a module.
      const editorOut = path.join(out, 'editor');
      await build({
        entryPoints: [path.join(editor, 'index.ts')],
        outdir: editorOut,
        bundle: true,
        minify: true,
        format: 'esm',
        target: 'es2022',
        loader: { '.ttf': 'file' },
        logLevel: 'warning',
      });
      await build({
        entryPoints: {
          'editor.worker': 'monaco-editor/editor/editor.worker',
          'ts.worker': 'monaco-editor/language/typescript/ts.worker',
        },
        absWorkingDir: repo,
        outdir: editorOut,
        bundle: true,
        minify: true,
        format: 'iife',
        target: 'es2022',
        logLevel: 'warning',
      });
      await writeFile(path.join(editorOut, 'types.json'), JSON.stringify(collectTypes(repo)));
    },

    getPathsToWatch() {
      const glob = (folder: string) => `${folder.replaceAll('\\', '/')}/**/*`;
      return [glob(sandbox), glob(editor), glob(path.join(packages, 'react/src')), glob(path.join(packages, 'wpilib-ws/src'))];
    },
  };
}
