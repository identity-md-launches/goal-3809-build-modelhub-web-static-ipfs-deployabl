#!/usr/bin/env node
// Computes the IPFS CIDv1 of dist/ as a UnixFS directory, offline, and can write
// the matching CAR file. The layout is the one `ipfs add -r --cid-version 1 dist/`
// (Kubo defaults) produces: 262144-byte chunks, raw leaves, sha2-256, balanced
// file DAGs, one basic directory node per folder. Importing the CAR into any
// node or pinning service therefore pins exactly the CID printed here.
//
//   node release/cid.mjs                  # prints the root CID
//   node release/cid.mjs --car site.car   # also writes a CARv1 with every block
//
// Uses the site's own locked dependencies (run `node scripts/restore.mjs` first).
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CarWriter } from '@ipld/car/writer';
import * as dagPb from '@ipld/dag-pb';
import { UnixFS } from 'ipfs-unixfs';
import { CID } from 'multiformats/cid';
import * as Digest from 'multiformats/hashes/digest';

const RAW = 0x55;
const SHA2_256 = 0x12;
const CHUNK = 262_144;
const MAX_LINKS = 174;

function cidOf(codec, bytes) {
  return CID.createV1(codec, Digest.create(SHA2_256, createHash('sha256').update(bytes).digest()));
}

/** Adds one file; returns its root CID and the cumulative size of its DAG. */
function addFile(bytes, blocks) {
  const leaves = [];
  for (let offset = 0; offset < bytes.length || offset === 0; offset += CHUNK) {
    const chunk = bytes.subarray(offset, offset + CHUNK);
    const cid = cidOf(RAW, chunk);
    blocks.push({ cid, bytes: chunk });
    leaves.push({ cid, size: chunk.length });
    if (bytes.length === 0) break;
  }
  if (leaves.length === 1) return { cid: leaves[0].cid, tsize: leaves[0].size };
  if (leaves.length > MAX_LINKS) throw new Error(`file needs ${leaves.length} chunks; only single-level DAGs (up to ${MAX_LINKS * CHUNK} bytes) are supported`);
  const data = new UnixFS({ type: 'file', blockSizes: leaves.map((leaf) => BigInt(leaf.size)) });
  const node = dagPb.encode(dagPb.prepare({
    Data: data.marshal(),
    Links: leaves.map((leaf) => ({ Name: '', Tsize: leaf.size, Hash: leaf.cid })),
  }));
  const cid = cidOf(dagPb.code, node);
  blocks.push({ cid, bytes: node });
  return { cid, tsize: node.length + bytes.length };
}

/** Adds one directory depth first; returns its CID and cumulative size. */
function addDirectory(dir, blocks) {
  const links = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    let child;
    if (entry.isDirectory()) child = addDirectory(full, blocks);
    else if (entry.isFile()) child = addFile(readFileSync(full), blocks);
    else throw new Error(`not a regular file or directory: ${full}`);
    links.push({ Name: entry.name, Tsize: child.tsize, Hash: child.cid });
  }
  // dag-pb requires links sorted by the bytes of their names; prepare() does that.
  const node = dagPb.encode(dagPb.prepare({ Data: new UnixFS({ type: 'directory' }).marshal(), Links: links }));
  const cid = cidOf(dagPb.code, node);
  blocks.push({ cid, bytes: node });
  return { cid, tsize: node.length + links.reduce((sum, link) => sum + link.Tsize, 0) };
}

/** The root CID of `dir` and every block under it (children before parents). */
export function directoryDag(dir) {
  const blocks = [];
  const { cid } = addDirectory(dir, blocks);
  return { cid, blocks };
}

async function writeCar(path, { cid, blocks }) {
  const { writer, out } = CarWriter.create([cid]);
  const chunks = [];
  const drained = (async () => {
    for await (const chunk of out) chunks.push(chunk);
  })();
  const seen = new Set();
  // Root first, then the rest once each, as importers expect.
  for (const block of [blocks[blocks.length - 1], ...blocks.slice(0, -1)]) {
    const key = block.cid.toString();
    if (seen.has(key)) continue;
    seen.add(key);
    await writer.put(block);
  }
  await writer.close();
  await drained;
  writeFileSync(path, Buffer.concat(chunks));
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  const dag = directoryDag(join(root, 'dist'));
  const at = process.argv.indexOf('--car');
  if (at !== -1) {
    const target = process.argv[at + 1];
    if (!target) {
      console.error('usage: node release/cid.mjs [--car <file>]');
      process.exit(2);
    }
    await writeCar(resolve(target), dag);
    console.error(`wrote ${target} (${dag.blocks.length} blocks)`);
  }
  console.log(dag.cid.toString());
}
