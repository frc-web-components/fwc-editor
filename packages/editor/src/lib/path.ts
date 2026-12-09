// Minimal POSIX path helpers for the virtual file system. All VFS paths are
// absolute and start with "/" (e.g. "/src/App.tsx", "/node_modules/react/index.js").

export function normalize(p: string): string {
  const out: string[] = [];
  for (const part of p.split('/')) {
    if (!part || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return '/' + out.join('/');
}

export const join = (...parts: string[]) => normalize(parts.join('/'));

export function dirname(p: string): string {
  const i = p.lastIndexOf('/');
  return i <= 0 ? '/' : p.slice(0, i);
}

export const basename = (p: string) => p.slice(p.lastIndexOf('/') + 1);

export function extname(p: string): string {
  const b = basename(p);
  const i = b.lastIndexOf('.');
  return i <= 0 ? '' : b.slice(i);
}

export const isNodeModules = (p: string) => p.startsWith('/node_modules/');

const textExt = new Set([
  '.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs', '.mts', '.cts', '.json', '.css', '.scss', '.html', '.htm',
  '.md', '.txt', '.svg', '.map', '.xml', '.yml', '.yaml', '.toml', '.csv', '.env', '.gitignore', '.d.ts',
]);

export function isTextPath(p: string): boolean {
  const ext = extname(p).toLowerCase();
  return ext === '' || textExt.has(ext);
}

const langByExt: Record<string, string> = {
  '.ts': 'typescript', '.tsx': 'typescript', '.mts': 'typescript', '.cts': 'typescript',
  '.js': 'javascript', '.jsx': 'javascript', '.mjs': 'javascript', '.cjs': 'javascript',
  '.json': 'json', '.css': 'css', '.scss': 'scss', '.html': 'html', '.htm': 'html', '.md': 'markdown',
  '.svg': 'xml', '.xml': 'xml', '.yml': 'yaml', '.yaml': 'yaml',
};
export const languageFor = (p: string) => langByExt[extname(p).toLowerCase()] ?? 'plaintext';
