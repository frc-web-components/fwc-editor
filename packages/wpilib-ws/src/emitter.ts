// A small typed event emitter, so the package needs no Node `events` polyfill.

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Listener = (...args: any[]) => void;

/** `Events` maps each event name to its listener's signature. */
export type EventMap<Events> = { [K in keyof Events]: Listener };

export class TypedEventEmitter<Events extends EventMap<Events>> {
  #listeners = new Map<keyof Events, Listener[]>();

  /** Adds a listener. Returns a function that removes it. */
  on<K extends keyof Events>(event: K, listener: Events[K]): () => void {
    const list = this.#listeners.get(event);
    if (list) list.push(listener);
    else this.#listeners.set(event, [listener]);
    return () => this.off(event, listener);
  }

  /** Adds a listener that is removed after it runs once. Returns a function that removes it. */
  once<K extends keyof Events>(event: K, listener: Events[K]): () => void {
    const wrapper = ((...args: Parameters<Events[K]>) => {
      this.off(event, wrapper);
      listener(...args);
    }) as Events[K];
    return this.on(event, wrapper);
  }

  off<K extends keyof Events>(event: K, listener: Events[K]): void {
    const list = this.#listeners.get(event);
    if (!list) return;
    const i = list.indexOf(listener);
    if (i >= 0) list.splice(i, 1);
    if (list.length === 0) this.#listeners.delete(event);
  }

  removeAllListeners(event?: keyof Events): void {
    if (event === undefined) this.#listeners.clear();
    else this.#listeners.delete(event);
  }

  listenerCount(event: keyof Events): number {
    return this.#listeners.get(event)?.length ?? 0;
  }

  /**
   * Calls each listener of the event. A listener that throws is reported to the
   * console and doesn't stop the others, nor the client's message handling.
   * Returns whether the event had listeners.
   */
  emit<K extends keyof Events>(event: K, ...args: Parameters<Events[K]>): boolean {
    const list = this.#listeners.get(event);
    if (!list) return false;
    for (const listener of [...list]) {
      try {
        listener(...args);
      } catch (err) {
        console.error(`Error in "${String(event)}" listener:`, err);
      }
    }
    return true;
  }
}
