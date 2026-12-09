/// <reference lib="webworker" />
// Runs esbuild-wasm against an in-memory copy of the project's files. The main thread
// sends file changes incrementally, so node_modules is copied over only once per install.
import * as esbuild from 'esbuild-wasm';
import { dirname, extname } from '../lib/path';
import { Resolver, type FileMap } from './resolve';
import type { BuildMessage, BuildMode, BuildResult, WorkerRequest, WorkerResponse } from './protocol';

const files: FileMap = new Map();
const resolvers: Record<BuildMode, Resolver> = {
  development: new Resolver(files, 'development'),
  production: new Resolver(files, 'production'),
};
let ready: Promise<void> | undefined;

const ASSET_EXT = new Set([
  '.png', '.jpg', '.jpeg', '.gif', '.webp', '.avif', '.ico', '.bmp', '.svg',
  '.woff', '.woff2', '.ttf', '.otf', '.eot', '.mp3', '.wav', '.ogg', '.mp4', '.webm', '.wasm', '.glb', '.gltf',
]);

function loaderFor(path: string, mode: BuildMode): esbuild.Loader {
  const ext = extname(path).toLowerCase();
  if (path.endsWith('.module.css')) return 'local-css';
  switch (ext) {
    case '.ts': case '.mts': case '.cts': return 'ts';
    case '.tsx': return 'tsx';
    case '.jsx': return 'jsx';
    // Allow JSX in the project's own .js files; dependencies stay plain JS.
    case '.js': case '.mjs': case '.cjs': return path.startsWith('/node_modules/') ? 'js' : 'jsx';
    case '.json': return 'json';
    case '.css': return 'css';
    case '.txt': case '.md': case '.html': case '.csv': return 'text';
  }
  if (ASSET_EXT.has(ext)) return mode === 'production' ? 'file' : 'dataurl';
  return 'text';
}

const SOURCE_MAP_COMMENT = /\n\/\/# sourceMappingURL=(?!data:)[^\n]*\s*$/;
const textDecoder = new TextDecoder();

/**
 * With sourcemaps on, esbuild follows a dependency's `//# sourceMappingURL=x.js.map`
 * by reading the file itself, which esbuild-wasm can't do in the browser, so every
 * such dependency file produced a "Cannot read file" warning. Inline maps still work.
 */
function dropSourceMapComment(contents: Uint8Array | string): Uint8Array | string {
  const text = typeof contents === 'string' ? contents : textDecoder.decode(contents);
  return SOURCE_MAP_COMMENT.test(text) ? text.replace(SOURCE_MAP_COMMENT, '\n') : contents;
}

const vfsPlugin = (mode: BuildMode): esbuild.Plugin => ({
  name: 'fwc-vfs',
  setup(build) {
    const resolver = resolvers[mode];
    build.onResolve({ filter: /.*/ }, (args) => {
      if (args.kind === 'entry-point') return { path: args.path, namespace: 'vfs' };
      if (/^(https?:|data:|blob:)/.test(args.path) || args.path.startsWith('//')) return { external: true };
      // CSS url(#id) and similar are not files.
      if (args.kind === 'url-token' && args.path.startsWith('#')) return { external: true };
      const r = resolver.resolve(args.path, args.importer, args.kind);
      if (!r) {
        const bare = !/^[./]/.test(args.path) && !args.path.startsWith('#');
        return {
          errors: [{
            text: `Could not resolve "${args.path}"`,
            notes: bare ? [{ text: `Install "${args.path.split('/').slice(0, args.path.startsWith('@') ? 2 : 1).join('/')}" in the Packages panel.` }] : [],
          }],
        };
      }
      if ('empty' in r) return { path: args.path, namespace: 'empty', warnings: [{ text: r.reason }] };
      return { path: r.path, namespace: 'vfs' };
    });

    build.onLoad({ filter: /.*/, namespace: 'vfs' }, (args) => {
      let contents = files.get(args.path);
      if (contents === undefined) return { errors: [{ text: `File not found: ${args.path}` }] };
      const loader = loaderFor(args.path, mode);
      if (mode === 'development' && args.path.startsWith('/node_modules/') && loader === 'js') contents = dropSourceMapComment(contents);
      return { contents, loader, resolveDir: dirname(args.path) };
    });

    build.onLoad({ filter: /.*/, namespace: 'empty' }, () => ({ contents: 'module.exports = {};', loader: 'js' }));
  },
});

function toMessages(list: esbuild.Message[]): BuildMessage[] {
  return list.map((m) => ({
    text: m.text + (m.notes?.length ? '\n' + m.notes.map((n) => '  ' + n.text).join('\n') : ''),
    file: m.location?.file.replace(/^vfs:/, ''),
    line: m.location?.line,
    column: m.location ? m.location.column + 1 : undefined,
    lineText: m.location?.lineText,
  }));
}

async function build(entry: string, mode: BuildMode): Promise<BuildResult> {
  await ready;
  const t0 = performance.now();
  const prod = mode === 'production';
  try {
    const result = await esbuild.build({
      entryPoints: [entry],
      bundle: true,
      write: false,
      outdir: '/out',
      // IIFE output also works when the exported index.html is opened from file://.
      format: 'iife',
      platform: 'browser',
      target: 'es2020',
      jsx: 'automatic',
      jsxDev: !prod,
      minify: prod,
      sourcemap: prod ? false : 'inline',
      // JS and CSS sit next to index.html so asset URLs resolve the same from both.
      entryNames: prod ? '[name]-[hash]' : '[name]',
      assetNames: 'assets/[name]-[hash]',
      define: {
        'process.env.NODE_ENV': JSON.stringify(mode),
        global: 'globalThis',
      },
      logLevel: 'silent',
      metafile: false,
      plugins: [vfsPlugin(mode)],
    });
    const out = result.outputFiles.map((f) => ({ path: f.path.replace(/^.*?[\\/]out[\\/]/, '').replace(/\\/g, '/'), contents: f.contents }));
    return {
      ok: true,
      js: out.find((f) => f.path.endsWith('.js'))?.path,
      css: out.find((f) => f.path.endsWith('.css') && !f.path.startsWith('assets/'))?.path,
      files: out,
      errors: [],
      warnings: toMessages(result.warnings),
      timeMs: performance.now() - t0,
    };
  } catch (e) {
    const failure = e as esbuild.BuildFailure;
    if (!failure.errors) throw e;
    return { ok: false, files: [], errors: toMessages(failure.errors), warnings: toMessages(failure.warnings ?? []), timeMs: performance.now() - t0 };
  }
}

async function init(wasmUrl: string) {
  // Compile the module ourselves: simple HTTP servers often send .wasm with the wrong
  // MIME type, which breaks WebAssembly.instantiateStreaming.
  const bytes = await fetch(wasmUrl).then((r) => {
    if (!r.ok) throw new Error(`Failed to load esbuild.wasm (${r.status})`);
    return r.arrayBuffer();
  });
  const wasmModule = await WebAssembly.compile(bytes);
  await esbuild.initialize({ wasmModule, worker: false });
}

self.onmessage = async (ev: MessageEvent<WorkerRequest & { id: number }>) => {
  const { id, ...req } = ev.data;
  const reply = (r: WorkerResponse) => (self as unknown as DedicatedWorkerGlobalScope).postMessage(r);
  try {
    let result: unknown;
    switch (req.type) {
      case 'init':
        ready ??= init(req.wasmUrl);
        await ready;
        break;
      case 'write':
        if (req.reset) files.clear();
        for (const [path, content] of req.files) {
          if (content === null) files.delete(path);
          else files.set(path, content);
        }
        resolvers.development.invalidate();
        resolvers.production.invalidate();
        break;
      case 'build':
        result = await build(req.entry, req.mode);
        break;
    }
    reply({ id, ok: true, result });
  } catch (e) {
    reply({ id, ok: false, error: e instanceof Error ? e.message : String(e) });
  }
};
