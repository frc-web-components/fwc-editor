import { gunzipSync } from 'fflate';
import { decoder } from '../lib/store';

export interface TarFile {
  /** Path inside the package, with npm's top-level folder (usually "package/") removed. */
  path: string;
  data: Uint8Array;
}

const SKIP = /^(readme|changelog|history|license|licence|authors|contributors)(\.[a-z]+)?$/i;

/** Extracts the regular files of an npm .tgz. Handles ustar prefixes, GNU long names and PAX paths. */
export function untgz(tgz: Uint8Array): TarFile[] {
  const tar = gunzipSync(tgz);
  const files: TarFile[] = [];
  let longName: string | undefined;
  let paxPath: string | undefined;

  const str = (off: number, len: number) => {
    const bytes = tar.subarray(off, off + len);
    const end = bytes.indexOf(0);
    return decoder.decode(end === -1 ? bytes : bytes.subarray(0, end));
  };

  for (let header = 0; header + 512 <= tar.length; ) {
    if (tar[header] === 0 && tar.subarray(header, header + 512).every((b) => b === 0)) break;
    const size = parseInt(str(header + 124, 12).trim() || '0', 8);
    const typeByte = tar[header + 156];
    const type = typeByte === 0 ? '0' : String.fromCharCode(typeByte);
    const data = tar.subarray(header + 512, header + 512 + size);
    const prefix = str(header + 345, 155);
    const shortName = str(header, 100);
    header += 512 + Math.ceil(size / 512) * 512;

    if (type === 'L') {
      longName = decoder.decode(data).replace(/\0+$/, '');
      continue;
    }
    if (type === 'x') {
      const m = /\d+ path=([^\n]*)\n/.exec(decoder.decode(data));
      if (m) paxPath = m[1];
      continue;
    }
    if (type === 'g') continue;

    let name = paxPath ?? longName ?? (prefix ? `${prefix}/${shortName}` : shortName);
    longName = paxPath = undefined;
    if (type !== '0' && type !== '7') continue; // dirs, links, etc.

    // npm strips the first path component, whatever it is called.
    name = name.replace(/^\.?\/?[^/]+\//, '');
    if (!name || name.includes('..')) continue;
    if (!name.includes('/') && SKIP.test(name)) continue;
    files.push({ path: name, data: data.slice() });
  }
  return files;
}

/** Reads package.json from a tarball (used when the user imports a .tgz). */
export function readTarballManifest(tgz: Uint8Array): Record<string, unknown> {
  const pkg = untgz(tgz).find((f) => f.path === 'package.json');
  if (!pkg) throw new Error('Not an npm package: no package.json in tarball');
  return JSON.parse(decoder.decode(pkg.data));
}
