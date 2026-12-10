// The shape of a value: the fields of an object prop, read from its TypeScript type, or of
// a struct topic, read from its schema. A struct topic can be bound to a prop whose shape
// it fits, so a prop typed `{ value: number }` takes a Rotation2d topic.

export type Shape =
  | { t: 'number' }
  | { t: 'string' }
  | { t: 'boolean' }
  /** A value of any shape, such as an enum field, or the items of an empty array. */
  | { t: 'unknown' }
  | { t: 'array'; of: Shape }
  /** `optional` lists the fields that may be left out. */
  | { t: 'object'; fields: Record<string, Shape>; optional?: string[] };

/**
 * Whether a value of shape `value` can be given to a prop of shape `prop`. An object may
 * have fields the prop doesn't read, but must have every field it needs, and at least
 * one of those it reads.
 */
export function shapeFits(prop: Shape, value: Shape): boolean {
  if (prop.t === 'unknown' || value.t === 'unknown') return true;
  if (prop.t === 'array') return value.t === 'array' && shapeFits(prop.of, value.of);
  if (prop.t === 'object') {
    if (value.t !== 'object') return false;
    const optional = new Set(prop.optional);
    let matched = 0;
    for (const [name, field] of Object.entries(prop.fields)) {
      const given = value.fields[name];
      if (!given) {
        if (!optional.has(name)) return false;
        continue;
      }
      if (!shapeFits(field, given)) return false;
      matched++;
    }
    return matched > 0;
  }
  return prop.t === value.t;
}

/** Whether `value` has the shape `shape`, as a value typed into the props panel must. */
export function valueFits(shape: Shape, value: unknown): boolean {
  switch (shape.t) {
    case 'unknown':
      return true;
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'string':
    case 'boolean':
      return typeof value === shape.t;
    case 'array':
      return Array.isArray(value) && value.every((v) => valueFits(shape.of, v));
    case 'object': {
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
      const record = value as Record<string, unknown>;
      const optional = new Set(shape.optional);
      return Object.entries(shape.fields).every(([name, field]) =>
        record[name] === undefined ? optional.has(name) : valueFits(field, record[name]),
      );
    }
  }
}

/** The plainest value of a shape: zeros, empty text and lists, and objects with their required fields. */
export function emptyOf(shape: Shape): unknown {
  switch (shape.t) {
    case 'number':
      return 0;
    case 'string':
      return '';
    case 'boolean':
      return false;
    case 'array':
      return [];
    case 'object': {
      const optional = new Set(shape.optional);
      const out: Record<string, unknown> = {};
      for (const [name, field] of Object.entries(shape.fields)) if (!optional.has(name)) out[name] = emptyOf(field);
      return out;
    }
    default:
      return undefined;
  }
}

const IDENTIFIER = /^[A-Za-z_$][\w$]*$/;

/** The shape as a TypeScript type, such as `{ angle: { value: number }; speed?: number }[]`. */
export function shapeType(shape: Shape): string {
  switch (shape.t) {
    case 'array': {
      const of = shapeType(shape.of);
      return /^[\w{]/.test(of) && !of.includes('|') ? `${of}[]` : `(${of})[]`;
    }
    case 'object': {
      const optional = new Set(shape.optional);
      const fields = Object.entries(shape.fields).map(
        ([name, field]) => `${IDENTIFIER.test(name) ? name : JSON.stringify(name)}${optional.has(name) ? '?' : ''}: ${shapeType(field)}`,
      );
      return `{ ${fields.join('; ')} }`;
    }
    default:
      return shape.t;
  }
}
