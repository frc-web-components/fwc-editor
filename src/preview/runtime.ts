// Runs first inside the preview iframe. It forwards console output and uncaught errors
// to the editor with postMessage. The iframe is sandboxed without allow-same-origin, so
// postMessage is the only channel between the two.
function runtime() {
  const send = (type: string, data: Record<string, unknown>) => {
    try {
      parent.postMessage({ __fwc: 1, type, ...data }, '*');
    } catch {
      /* ignore */
    }
  };

  const fmt = (v: unknown, depth: number, seen: unknown[]): string => {
    if (typeof v === 'string') return depth ? JSON.stringify(v) : v;
    if (typeof v === 'function') return `ƒ ${v.name || 'anonymous'}()`;
    if (typeof v === 'symbol' || typeof v === 'bigint') return v.toString() + (typeof v === 'bigint' ? 'n' : '');
    if (v === null || typeof v !== 'object') return String(v);
    if (v instanceof Error) return v.stack || `${v.name}: ${v.message}`;
    if (typeof Node !== 'undefined' && v instanceof Node) return `<${(v as Element).tagName?.toLowerCase() ?? v.nodeName}>`;
    if (seen.includes(v)) return '[Circular]';
    if (depth > 3) return Array.isArray(v) ? '[Array]' : '[Object]';
    seen = [...seen, v];
    if (Array.isArray(v)) {
      const items = v.slice(0, 100).map((x) => fmt(x, depth + 1, seen));
      return `[${items.join(', ')}${v.length > 100 ? `, … ${v.length - 100} more` : ''}]`;
    }
    if (v instanceof Map) return `Map(${v.size}) {${[...v].slice(0, 50).map(([k, x]) => `${fmt(k, depth + 1, seen)} => ${fmt(x, depth + 1, seen)}`).join(', ')}}`;
    if (v instanceof Set) return `Set(${v.size}) {${[...v].slice(0, 50).map((x) => fmt(x, depth + 1, seen)).join(', ')}}`;
    let keys: string[] = [];
    try {
      keys = Object.keys(v);
    } catch {
      /* ignore */
    }
    const name = (v as object).constructor?.name;
    const body = keys.slice(0, 50).map((k) => `${k}: ${fmt((v as Record<string, unknown>)[k], depth + 1, seen)}`);
    return `${name && name !== 'Object' ? name + ' ' : ''}{${body.join(', ')}${keys.length > 50 ? ', …' : ''}}`;
  };

  // Supports console format strings (%s %d %i %f %o %O %c), which React uses for warnings.
  const format = (args: unknown[]): string => {
    if (typeof args[0] === 'string' && /%[sdifoOc]/.test(args[0])) {
      let i = 1;
      const head = (args[0] as string).replace(/%([sdifoOc%])/g, (m, c: string) => {
        if (c === '%') return '%';
        if (i >= args.length) return m;
        const a = args[i++];
        if (c === 'c') return '';
        if (c === 'd' || c === 'i') return String(parseInt(String(a), 10));
        if (c === 'f') return String(parseFloat(String(a)));
        return fmt(a, c === 's' ? 0 : 1, []);
      });
      return [head, ...args.slice(i).map((a) => fmt(a, 0, []))].join(' ');
    }
    return args.map((a) => fmt(a, 0, [])).join(' ');
  };

  for (const level of ['log', 'info', 'warn', 'error', 'debug'] as const) {
    const orig = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      send('console', { level, text: format(args) });
      orig(...args);
    };
  }
  const origClear = console.clear.bind(console);
  console.clear = () => {
    send('clear', {});
    origClear();
  };

  addEventListener('error', (e) => {
    send('console', { level: 'error', text: e.error?.stack || `${e.message} (line ${e.lineno}:${e.colno})` });
  });
  addEventListener('unhandledrejection', (e) => {
    const r = e.reason;
    send('console', { level: 'error', text: 'Uncaught (in promise) ' + (r?.stack || fmt(r, 0, [])) });
  });
}

export const PREVIEW_RUNTIME = `(${runtime.toString()})();`;
