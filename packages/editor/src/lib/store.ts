import { useSyncExternalStore } from 'react';

/** A tiny observable store; components subscribe through `useStore`. */
export class Store<T extends object> {
  private listeners = new Set<() => void>();
  constructor(private state: T) {}

  get = () => this.state;

  set(patch: Partial<T> | ((s: T) => Partial<T>)) {
    const next = typeof patch === 'function' ? patch(this.state) : patch;
    this.state = { ...this.state, ...next };
    for (const l of this.listeners) l();
  }

  subscribe = (l: () => void) => {
    this.listeners.add(l);
    return () => void this.listeners.delete(l);
  };
}

export function useStore<T extends object, U>(store: Store<T>, select: (s: T) => U): U {
  return useSyncExternalStore(store.subscribe, () => select(store.get()));
}

export const encoder = new TextEncoder();
export const decoder = new TextDecoder();

/** Random id. `crypto.randomUUID` needs a secure context, which plain HTTP is not. */
export function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export function errorMessage(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}
