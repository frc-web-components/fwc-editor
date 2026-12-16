// What a live example on a page and the sandbox it runs in (an iframe) tell each other.

/** A topic: its key, its NetworkTables type and its value. */
export type Topic = [key: string, type: string, value: unknown];

export type ToSandbox =
  /** Runs the code. `topics` also starts the mock data again, from these (see useNt4Store.mock). */
  | { type: 'run'; code: string; topics?: Record<string, unknown> }
  /** Changes a topic's value, or adds one. */
  | { type: 'set'; topic: Topic }
  | { type: 'remove'; key: string };

export type FromSandbox =
  /** The sandbox has loaded, and is waiting for code to run. */
  | { type: 'ready' }
  /** Every topic there is now. */
  | { type: 'topics'; topics: Topic[] }
  /** How tall the example is, in pixels. */
  | { type: 'height'; height: number };
