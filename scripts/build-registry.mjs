#!/usr/bin/env node
// Builds the offline npm registry shipped inside the static site.
//
//   node scripts/build-registry.mjs
//
// Reads registry.config.json, resolves each requested package plus its full
// dependency closure from the public npm registry, downloads the tarballs to
// public/registry/tarballs/ and writes public/registry/index.json. The browser
// installs packages from these files, so the editor needs no internet at runtime.
// Run it on a machine with internet; it is incremental (existing, verified
// tarballs are kept) and removes tarballs that are no longer needed.

import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import semver from 'semver';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = JSON.parse(await fs.readFile(path.join(root, 'registry.config.json'), 'utf8'));
const REGISTRY = (config.registry ?? 'https://registry.npmjs.org').replace(/\/$/, '');
const outDir = path.join(root, 'public', 'registry');
const tarDir = path.join(outDir, 'tarballs');

/** @type {Map<string, Promise<any>>} */
const packumentCache = new Map();
function getPackument(name) {
  if (!packumentCache.has(name)) {
    const url = `${REGISTRY}/${name.replace('/', '%2f')}`;
    packumentCache.set(
      name,
      fetch(url, { headers: { accept: 'application/vnd.npm.install-v1+json; q=1.0, application/json; q=0.8' } }).then(
        async (res) => {
          if (res.status === 404) return null;
          if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
          return res.json();
        },
      ),
    );
  }
  return packumentCache.get(name);
}

function parseSpec(spec) {
  const at = spec.indexOf('@', 1);
  return at === -1 ? { name: spec, range: 'latest' } : { name: spec.slice(0, at), range: spec.slice(at + 1) || 'latest' };
}

function pickVersion(pack, range) {
  const tags = pack['dist-tags'] ?? {};
  if (tags[range]) return tags[range];
  const versions = Object.keys(pack.versions).filter((v) => semver.valid(v));
  if (tags.latest && semver.satisfies(tags.latest, range)) return tags.latest;
  return semver.maxSatisfying(versions, range);
}

const tarballFile = (name, version) => `tarballs/${name.replace('/', '+')}-${version}.tgz`;

/** name -> Map<version, meta> */
const selected = new Map();
const warnings = [];

async function addPackage(name, range, { optional = false, via = '(config)' } = {}) {
  // "npm:pkg@range" aliases install pkg under another name; the registry only needs pkg.
  if (range.startsWith('npm:')) {
    const target = parseSpec(range.slice(4));
    return addPackage(target.name, target.range, { optional, via });
  }
  const pack = await getPackument(name);
  if (!pack) {
    if (!optional) warnings.push(`${name}@${range} not found (required by ${via})`);
    return null;
  }
  const version = pickVersion(pack, range);
  if (!version) {
    if (!optional) warnings.push(`no version of ${name} satisfies ${range} (required by ${via})`);
    return null;
  }
  const meta = pack.versions[version];
  // Native/platform-specific packages cannot run in a browser.
  if (optional && (meta.os || meta.cpu)) return null;
  if (!selected.has(name)) selected.set(name, new Map());
  const versions = selected.get(name);
  if (versions.has(version)) return meta;
  versions.set(version, meta);

  const deps = [];
  for (const [dep, r] of Object.entries(meta.dependencies ?? {})) deps.push(addPackage(dep, r, { via: `${name}@${version}` }));
  for (const [dep, r] of Object.entries(meta.optionalDependencies ?? {}))
    deps.push(addPackage(dep, r, { optional: true, via: `${name}@${version}` }));
  for (const [dep, r] of Object.entries(meta.peerDependencies ?? {})) {
    if (meta.peerDependenciesMeta?.[dep]?.optional) continue;
    deps.push(addPackage(dep, r, { via: `${name}@${version} (peer)` }));
  }
  await Promise.all(deps);
  return meta;
}

function integrityOk(buf, integrity, shasum) {
  if (integrity) {
    return integrity.split(/\s+/).some((entry) => {
      const [algo, expected] = [entry.slice(0, entry.indexOf('-')), entry.slice(entry.indexOf('-') + 1)];
      if (!['sha512', 'sha384', 'sha256', 'sha1'].includes(algo)) return false;
      return crypto.createHash(algo).update(buf).digest('base64') === expected;
    });
  }
  if (shasum) return crypto.createHash('sha1').update(buf).digest('hex') === shasum;
  return true;
}

/** Iterates the entries of a gzipped tarball as { name, data }. */
function* tarEntries(gz) {
  const tar = zlib.gunzipSync(gz);
  for (let off = 0; off + 512 <= tar.length; ) {
    const header = tar.subarray(off, off + 512);
    if (header.every((b) => b === 0)) break;
    const str = (s, l) => header.subarray(s, s + l).toString('utf8').replace(/\0.*$/s, '');
    const name = str(345, 155) ? `${str(345, 155)}/${str(0, 100)}` : str(0, 100);
    const size = parseInt(str(124, 12).trim() || '0', 8);
    yield { name, data: tar.subarray(off + 512, off + 512 + size) };
    off += 512 + Math.ceil(size / 512) * 512;
  }
}

const tarballHasTypes = (gz) => [...tarEntries(gz)].some((e) => /\.d\.[mc]?ts$/.test(e.name));

function tarballPackageJson(gz) {
  for (const e of tarEntries(gz)) {
    if (/^[^/]+\/package\.json$/.test(e.name)) {
      try {
        return JSON.parse(e.data.toString('utf8'));
      } catch {}
    }
  }
  return {};
}

async function download(name, version, meta) {
  const file = path.join(outDir, tarballFile(name, version));
  try {
    const existing = await fs.readFile(file);
    if (integrityOk(existing, meta.dist.integrity, meta.dist.shasum)) return existing;
  } catch {}
  const res = await fetch(meta.dist.tarball);
  if (!res.ok) throw new Error(`GET ${meta.dist.tarball} -> ${res.status}`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (!integrityOk(buf, meta.dist.integrity, meta.dist.shasum)) throw new Error(`integrity mismatch for ${name}@${version}`);
  await fs.writeFile(file, buf);
  return buf;
}

async function mapLimit(items, limit, fn) {
  const results = [];
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (i < items.length) {
        const idx = i++;
        results[idx] = await fn(items[idx]);
      }
    }),
  );
  return results;
}

// ---- main -------------------------------------------------------------------

await fs.mkdir(tarDir, { recursive: true });
console.log(`Resolving ${config.packages.length} package spec(s) from ${REGISTRY} ...`);
const roots = [];
for (const spec of config.packages) {
  const { name, range } = parseSpec(spec);
  const meta = await addPackage(name, range);
  if (meta) roots.push(meta);
}

const downloadAll = () =>
  mapLimit(
    [...selected].flatMap(([name, versions]) => [...versions].map(([version, meta]) => ({ name, version, meta }))),
    8,
    async (item) => ({ ...item, buf: await download(item.name, item.version, item.meta) }),
  );

let downloaded = await downloadAll();

if (config.autoTypes) {
  const typeAdds = [];
  for (const meta of roots) {
    if (meta.name.startsWith('@types/')) continue;
    const item = downloaded.find((d) => d.name === meta.name && d.version === meta.version);
    if (tarballHasTypes(item.buf)) continue;
    const typesName = `@types/${meta.name.replace(/^@/, '').replace('/', '__')}`;
    if (selected.has(typesName)) continue;
    const typesPack = await getPackument(typesName);
    if (!typesPack) continue;
    const major = semver.major(meta.version);
    const range = pickVersion(typesPack, `^${major}`) ? `^${major}` : 'latest';
    console.log(`  + ${typesName}@${range} (types for ${meta.name})`);
    typeAdds.push(addPackage(typesName, range, { via: meta.name }));
  }
  if (typeAdds.length) {
    await Promise.all(typeAdds);
    downloaded = await downloadAll();
  }
}

// Remove tarballs that are no longer part of the registry.
const keep = new Set(downloaded.map((d) => path.basename(tarballFile(d.name, d.version))));
for (const f of await fs.readdir(tarDir)) if (!keep.has(f)) await fs.rm(path.join(tarDir, f));

const packages = {};
let totalBytes = 0;
for (const { name, version, meta, buf } of downloaded) {
  totalBytes += buf.length;
  const entry = (packages[name] ??= { name, distTags: {}, versions: {} });
  const pj = tarballPackageJson(buf);
  if (pj.description && version === semver.rsort([version, ...Object.keys(entry.versions)])[0]) entry.description = pj.description;
  entry.versions[version] = {
    name,
    version,
    dependencies: meta.dependencies,
    optionalDependencies: meta.optionalDependencies,
    peerDependencies: meta.peerDependencies,
    peerDependenciesMeta: meta.peerDependenciesMeta,
    os: meta.os,
    cpu: meta.cpu,
    integrity: meta.dist.integrity,
    shasum: meta.dist.shasum,
    tarball: meta.dist.tarball,
    file: tarballFile(name, version),
    size: buf.length,
  };
}
for (const entry of Object.values(packages)) {
  entry.distTags.latest = semver.rsort(Object.keys(entry.versions))[0];
}

const index = {
  format: 1,
  generatedAt: new Date().toISOString(),
  source: REGISTRY,
  requested: config.packages,
  packages: Object.fromEntries(Object.entries(packages).sort(([a], [b]) => a.localeCompare(b))),
};
await fs.writeFile(path.join(outDir, 'index.json'), JSON.stringify(index));

console.log(
  `Wrote ${downloaded.length} tarball(s) for ${Object.keys(packages).length} package(s), ` +
    `${(totalBytes / 1024 / 1024).toFixed(2)} MB -> ${path.relative(root, outDir)}`,
);
for (const w of warnings) console.warn(`warning: ${w}`);
