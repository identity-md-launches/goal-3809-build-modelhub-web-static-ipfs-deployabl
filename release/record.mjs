#!/usr/bin/env node
// Rewrites release/manifest.json from the dist/ on disk: every file's path, size
// and sha256, the settings the bundle was built with, and the IPFS CIDv1 of the
// directory. Run it after `npm run build`, then `node release/verify.mjs`.
//
//   node release/record.mjs --commit <source commit>
//
// Refuses to record a build that was made with VITE_* overrides in the
// environment, or whose bundle does not contain the default endpoints.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { directoryDag } from './cid.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const distDir = join(root, 'dist');
const manifestPath = join(root, 'release', 'manifest.json');
const DEFAULTS = {
  VITE_RPC_URL: 'https://ethereum-sepolia-rpc.publicnode.com',
  VITE_IPFS_GATEWAY_URL: 'https://gateway.pinata.cloud/ipfs/',
};

const overrides = Object.keys(process.env).filter((key) => key.startsWith('VITE_'));
if (overrides.length) {
  console.error(`refusing to record: ${overrides.join(', ')} set in the environment. The release is built with the defaults.`);
  process.exit(1);
}

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    return entry.isDirectory() ? walk(full) : [full];
  });
}

const paths = walk(distDir).sort();
const files = paths.map((full) => {
  const bytes = readFileSync(full);
  return {
    path: relative(root, full).split(sep).join('/'),
    size: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
});

const javascript = paths.filter((full) => full.endsWith('.js')).map((full) => readFileSync(full, 'utf8')).join('\n');
for (const [name, value] of Object.entries(DEFAULTS)) {
  if (!javascript.includes(value)) {
    console.error(`refusing to record: dist/ does not contain the default ${name} (${value}). Rebuild without overrides.`);
    process.exit(1);
  }
}

let previous = {};
try {
  previous = JSON.parse(readFileSync(manifestPath, 'utf8'));
} catch {
  // First record.
}
const at = process.argv.indexOf('--commit');
const commit = at !== -1 ? process.argv[at + 1] : previous.commit;
if (!commit || !/^[0-9a-f]{40}$/.test(commit)) {
  console.error('usage: node release/record.mjs --commit <40-hex source commit>');
  process.exit(2);
}

const manifest = {
  name: 'modelhub-web',
  commit,
  buildCommand: 'node scripts/restore.mjs && npm run build',
  node: process.version,
  settings: DEFAULTS,
  ipfs: { cid: directoryDag(distDir).cid.toString(), layout: 'unixfs directory, cid v1, raw leaves, 262144-byte chunks, sha2-256' },
  totalBytes: files.reduce((sum, file) => sum + file.size, 0),
  files,
};
writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`recorded ${files.length} files, ${manifest.totalBytes} bytes, ipfs://${manifest.ipfs.cid}`);
