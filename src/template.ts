// Starter project for new workspaces. The layout matches a Vite React-TS app, so an
// exported project also builds with `npm install && npx vite build`.
import { DEFAULT_HTML } from './bundler/html';

export function starterFiles(name: string, versions: Record<string, string>): Record<string, string> {
  const v = (pkg: string, fallback: string) => (versions[pkg] ? `^${versions[pkg]}` : fallback);
  const pkg = {
    name: name.toLowerCase().replace(/[^a-z0-9-_.]+/g, '-').replace(/^[-.]+|-+$/g, '') || 'app',
    private: true,
    version: '0.0.0',
    type: 'module',
    dependencies: {
      react: v('react', '^19.0.0'),
      'react-dom': v('react-dom', '^19.0.0'),
    },
    devDependencies: {
      '@types/react': v('@types/react', '^19.0.0'),
      '@types/react-dom': v('@types/react-dom', '^19.0.0'),
    },
  };

  return {
    '/package.json': JSON.stringify(pkg, null, 2) + '\n',
    '/index.html': DEFAULT_HTML.replace('<title>App</title>', `<title>${name}</title>`).replace(
      '</body>',
      '  <script type="module" src="/src/main.tsx"></script>\n  </body>',
    ),
    '/tsconfig.json':
      JSON.stringify(
        {
          compilerOptions: {
            target: 'ES2022',
            lib: ['ES2022', 'DOM', 'DOM.Iterable'],
            module: 'ESNext',
            moduleResolution: 'Bundler',
            jsx: 'react-jsx',
            strict: true,
            noEmit: true,
            isolatedModules: true,
            skipLibCheck: true,
            allowImportingTsExtensions: true,
          },
          include: ['src'],
        },
        null,
        2,
      ) + '\n',
    '/src/env.d.ts': `// Lets TypeScript understand non-code imports (handled by the bundler).
declare module '*.module.css' {
  const classes: Record<string, string>;
  export default classes;
}
declare module '*.css';
declare module '*.svg' {
  const src: string;
  export default src;
}
declare module '*.png' {
  const src: string;
  export default src;
}
declare module '*.jpg' {
  const src: string;
  export default src;
}
declare module '*.webp' {
  const src: string;
  export default src;
}
`,
    '/src/main.tsx': `import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
`,
    '/src/App.tsx': `import { useState } from 'react';
import { Counter } from './Counter';

export default function App() {
  const [name, setName] = useState('world');

  return (
    <main className="app">
      <h1>Hello, {name}!</h1>
      <label>
        Name <input value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <Counter initial={0} />
      <p className="hint">Edit <code>src/App.tsx</code> and press Ctrl+S to rebuild.</p>
    </main>
  );
}
`,
    '/src/Counter.tsx': `import { useState } from 'react';

interface CounterProps {
  initial: number;
  step?: number;
}

export function Counter({ initial, step = 1 }: CounterProps) {
  const [count, setCount] = useState(initial);
  return (
    <div className="counter">
      <button onClick={() => setCount((c) => c - step)}>-</button>
      <span>{count}</span>
      <button onClick={() => setCount((c) => c + step)}>+</button>
    </div>
  );
}
`,
    '/src/styles.css': `:root {
  font-family: system-ui, sans-serif;
  color: #1f2328;
  background: #f6f8fa;
}

.app {
  max-width: 40rem;
  margin: 3rem auto;
  padding: 0 1rem;
  display: grid;
  gap: 1rem;
}

.counter {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-size: 1.25rem;
}

.counter button {
  width: 2.5rem;
  height: 2.5rem;
  font-size: 1.25rem;
}

.hint {
  color: #59636e;
}
`,
  };
}
