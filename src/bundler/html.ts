// Turns the project's index.html into the preview document and the exported page.
// Like Vite, index.html may hold `<script type="module" src="/src/main.tsx">`. That
// script names the entry point and is replaced by the bundle.
import { decoder } from '../lib/store';
import { normalize } from '../lib/path';
import type { FileContent } from '../lib/storage';
import { publicFilesRuntime } from '../preview/runtime';

const ENTRY_CANDIDATES = ['/src/main.tsx', '/src/index.tsx', '/src/main.ts', '/src/index.ts', '/src/main.jsx', '/src/index.jsx', '/src/main.js', '/src/index.js'];
const SCRIPT_RE = /<script\b[^>]*\bsrc\s*=\s*["']([^"']+)["'][^>]*>\s*<\/script>/gi;

export const DEFAULT_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>App</title>
  </head>
  <body>
    <div id="root"></div>
  </body>
</html>
`;

const text = (c: FileContent | undefined) => (c === undefined ? undefined : typeof c === 'string' ? c : decoder.decode(c));

/** Entry point: the local <script src> in index.html, else the first conventional src/main.* file. */
export function findEntry(files: Map<string, FileContent>): string | undefined {
  const html = text(files.get('/index.html'));
  if (html) {
    for (const m of html.matchAll(SCRIPT_RE)) {
      const p = normalize(m[1].replace(/^\.\//, '/'));
      if (files.has(p)) return p;
    }
  }
  return ENTRY_CANDIDATES.find((p) => files.has(p));
}

/** index.html without the entry <script> tag(s) that point at project source files. */
function baseHtml(files: Map<string, FileContent>): string {
  const html = text(files.get('/index.html')) ?? DEFAULT_HTML;
  return html.replace(SCRIPT_RE, (tag, src: string) => (files.has(normalize(src.replace(/^\.\//, '/'))) ? '' : tag));
}

// Insertions use replacer functions: with a replacement string, `$&`, `` $` `` and `$'`
// in bundled code (React and stylis have them) would expand into parts of the page.
function inject(html: string, head: string, bodyEnd: string): string {
  html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + head) : head + html;
  return /<\/body>/i.test(html) ? html.replace(/<\/body>/i, (m) => bodyEnd + m) : html + bodyEnd;
}

const escapeScript = (s: string) => s.replace(/<\/(script)/gi, '<\\/$1');
const escapeStyle = (s: string) => s.replace(/<\/(style)/gi, '<\\/$1');

function mimeFor(path: string): string {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  const map: Record<string, string> = {
    png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
    ico: 'image/x-icon', avif: 'image/avif', bmp: 'image/bmp', css: 'text/css', js: 'text/javascript', json: 'application/json',
    txt: 'text/plain', csv: 'text/csv', xml: 'application/xml', woff2: 'font/woff2', woff: 'font/woff', ttf: 'font/ttf', otf: 'font/otf',
    mp3: 'audio/mpeg', wav: 'audio/wav', ogg: 'audio/ogg', mp4: 'video/mp4', webm: 'video/webm', pdf: 'application/pdf',
  };
  return map[ext] ?? 'application/octet-stream';
}

// Binary file contents are replaced, not mutated, when a file changes, so each
// array's data URL can be reused across rebuilds.
const dataUrlCache = new WeakMap<Uint8Array, string>();

function dataUrl(path: string, c: FileContent): string {
  const cached = typeof c === 'string' ? undefined : dataUrlCache.get(c);
  if (cached) return cached;
  const bytes = typeof c === 'string' ? new TextEncoder().encode(c) : c;
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const url = `data:${mimeFor(path)};base64,${btoa(bin)}`;
  if (typeof c !== 'string') dataUrlCache.set(c, url);
  return url;
}

/** Files in public/, keyed by the path they're served at ("/public/a/b.png" -> "/a/b.png"), as data URLs. */
function publicDataUrls(files: Map<string, FileContent>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [path, content] of files) if (path.startsWith('/public/')) out[path.slice('/public'.length)] = dataUrl(path, content);
  return out;
}

export function previewDocument(files: Map<string, FileContent>, runtime: string, js: string, css?: string): string {
  // The srcdoc iframe can't fetch project files, so references from index.html to
  // /public files are inlined as data URLs, and the same files are served to code
  // that loads them at runtime (see publicFilesRuntime).
  const html = baseHtml(files).replace(/\b(src|href)\s*=\s*["']([^"':]+)["']/gi, (m, attr: string, url: string) => {
    const pub = files.get(normalize('/public/' + url.replace(/^\.?\//, '')));
    return pub === undefined ? m : `${attr}="${dataUrl(url, pub)}"`;
  });
  const publicFiles = publicDataUrls(files);
  const publicScript = Object.keys(publicFiles).length ? `<script>${escapeScript(publicFilesRuntime(publicFiles))}</script>` : '';
  return inject(
    html,
    `<script>${escapeScript(runtime)}</script>` + publicScript + (css ? `<style>${escapeStyle(css)}</style>` : ''),
    `<script>${escapeScript(js)}\n//# sourceURL=app.js</script>`,
  );
}

export function exportDocument(files: Map<string, FileContent>, jsPath: string, cssPath?: string): string {
  // `defer` (not type="module") so the page also works when opened from file://.
  const tags = (cssPath ? `  <link rel="stylesheet" href="./${cssPath}" />\n` : '') + `    <script defer src="./${jsPath}"></script>\n  `;
  const html = baseHtml(files);
  return /<\/head>/i.test(html) ? html.replace(/<\/head>/i, (m) => tags + m) : inject(html, tags, '');
}
