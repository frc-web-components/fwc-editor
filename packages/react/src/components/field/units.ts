export const baseUnit = 'm';

/** How many meters one of each unit is. */
export const toBaseConversions: Record<string, number> = {
  km: 1000,
  m: 1,
  cm: 0.01,
  mm: 0.001,
  mi: 1609.34,
  yd: 0.9144,
  ft: 0.3048,
  in: 0.0254,
};

/** Unit names and the units they stand for. */
export const unitAliases: Record<string, string> = {
  km: 'km',
  m: 'm',
  meters: 'm',
  cm: 'cm',
  centimeters: 'cm',
  mm: 'mm',
  mi: 'mi',
  miles: 'mi',
  yd: 'yd',
  yards: 'yd',
  ft: 'ft',
  feet: 'ft',
  foot: 'ft',
  in: 'in',
  inches: 'in',
};

/** Converts a length between units. Unknown units are taken as meters. */
export function convertUnit(value: number, from: string, to: string): number {
  let fromUnit = unitAliases[from];
  let toUnit = unitAliases[to];
  if (toBaseConversions[fromUnit] === undefined) fromUnit = baseUnit;
  if (toBaseConversions[toUnit] === undefined) toUnit = baseUnit;
  return (value * toBaseConversions[fromUnit]) / toBaseConversions[toUnit];
}

function chunk<T extends ArrayLike<number>>(array: T, size: number): number[][] {
  const chunks: number[][] = [];
  for (let i = 0; i < array.length / size; i += 1) {
    chunks.push(Array.from(array).slice(size * i, size * (i + 1)));
  }
  return chunks;
}

/**
 * Splits a flat list of numbers into poses of `size` numbers each, such as
 * [x, y, rotation]. Raw bytes are read as big-endian doubles first.
 */
export function getPoses(data: Uint8Array | readonly number[], size = 3): number[][] {
  if (data instanceof Uint8Array) {
    const view = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const doubles: number[] = [];
    for (let offset = 0; offset + 8 <= data.byteLength; offset += 8) {
      doubles.push(view.getFloat64(offset));
    }
    return chunk(doubles, size);
  }
  return chunk(data, size);
}
