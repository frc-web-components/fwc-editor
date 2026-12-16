// Bundles the sandbox that live examples run in, with @frc-web-components/react from its
// source in this repository, so the examples always run the version the docs describe. It
// runs when the docs start and build, and again when the sandbox or the package changes.

import { copyFile, mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import type { LoadContext, Plugin } from '@docusaurus/types';
import { build } from 'esbuild';

/** A folder of static files, next to static/. It's in .gitignore. */
export const LIVE_STATIC_DIR = '.live';

export default function liveExamples({ siteDir }: LoadContext): Plugin {
  const repo = path.dirname(siteDir);
  const sandbox = path.join(siteDir, 'live/sandbox');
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
    },

    getPathsToWatch() {
      const glob = (folder: string) => `${folder.replaceAll('\\', '/')}/**/*`;
      return [glob(sandbox), glob(path.join(packages, 'react/src')), glob(path.join(packages, 'wpilib-ws/src'))];
    },
  };
}
