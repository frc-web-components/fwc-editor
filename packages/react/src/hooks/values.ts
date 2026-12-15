// Reading topic values, which can be anything, as the type a hook expects.

/** A number that may arrive as something else from NetworkTables. */
export function num(value: unknown, fallback = 0): number {
  return typeof value === 'number' && !Number.isNaN(value) ? value : fallback;
}

/** A number, or undefined when the topic has none yet. */
export function optionalNum(value: unknown): number | undefined {
  return typeof value === 'number' && !Number.isNaN(value) ? value : undefined;
}

export function str(value: unknown, fallback = ''): string {
  return typeof value === 'string' ? value : fallback;
}

export function bool(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

const NO_STRINGS: readonly string[] = Object.freeze([]);

/** A list of strings. Always the same empty list when there isn't one. */
export function strings(value: unknown): readonly string[] {
  return Array.isArray(value) && value.every((v) => typeof v === 'string') ? value : NO_STRINGS;
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
