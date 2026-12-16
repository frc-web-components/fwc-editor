/** The NetworkTables type to publish a value as when nothing says which. */
export function inferType(value: unknown): string {
  if (Array.isArray(value)) return value.length > 0 ? `${inferType(value[0])}[]` : 'double[]';
  switch (typeof value) {
    case 'boolean':
      return 'boolean';
    case 'number':
      return 'double';
    case 'object':
      return 'json';
    default:
      return 'string';
  }
}
