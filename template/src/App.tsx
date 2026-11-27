import { useState } from 'react';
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
