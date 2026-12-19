# Release: modelhub-web production build

`dist/` is the production build of modelhub-web, committed exactly as `npm run build` wrote it with
no `VITE_*` variable set. `release/manifest.json` records the source commit the work started from
(`443cab6d99c08192a59baf1bba58792fef0be670`, plus the changes delivered in the same commit as this
file), the build command, the Node version, the two default endpoints, the IPFS CIDv1 of the
directory, and for every file in `dist/` its path, size in bytes and sha256.

| | |
| --- | --- |
| IPFS CID (v1, directory) | `bafybeih2up7nbko4fpad6ffaixzua76mvivjk34fjskaa5blwgcoxcfckq` |
| Files, bytes | 7 files, 905,043 bytes |
| `VITE_RPC_URL` | `https://ethereum-sepolia-rpc.publicnode.com` (default) |
| `VITE_IPFS_GATEWAY_URL` | `https://gateway.pinata.cloud/ipfs/` (default) |
| Built with | Node v24.21.0, the committed `package-lock.json` |

## Publication status

**Not pinned yet.** The CID above is computed, not published: the machine that produced this build
had no pinning-service account and holds no keys, and publication was requested for after the merge.
Until someone pins it, `https://gateway.pinata.cloud/ipfs/bafybeih2up7nbko4fpad6ffaixzua76mvivjk34fjskaa5blwgcoxcfckq/#/`
and every other gateway link for this CID will not load.

What was done here, in order:

1. `npm run build` with the defaults, twice; both builds were byte-identical.
2. `node release/record.mjs --commit 443cab6d…` wrote the manifest.
3. `node release/verify.mjs` printed `OK` (and failed with exit 1 on a copy with one byte appended to `index.html`).
4. `node release/cid.mjs` computed the CID. Kubo 0.32.1 (`ipfs add -r --cid-version 1 --only-hash -Q dist`) printed the same CID.

## Publish

From a checkout of the merged commit, with nothing rebuilt:

```sh
node release/verify.mjs                      # must print OK; stop otherwise
node scripts/restore.mjs                     # only needed for cid.mjs
node release/cid.mjs --car site.car          # must print the CID in release/manifest.json
```

Then pin, either way:

- **Kubo:** `ipfs add -r --cid-version 1 dist/` on an online node. The last line must show the same CID.
- **Pinning service:** upload `site.car` as a CAR file (Pinata, Filebase, Storacha and others accept CAR
  uploads and keep the root CID), or upload the `dist/` folder with CIDv1 selected and compare the CID
  the service reports. If a service reports a different CID it chunked the files differently: use the CAR.

Check `https://gateway.pinata.cloud/ipfs/<CID>/#/` and one more gateway as described in
[docs/IPFS_DEPLOY.md](../docs/IPFS_DEPLOY.md), then update ENS if the site is served by name.

## Check the shipped build

```sh
node release/verify.mjs
```

This uses Node built-ins only and needs no install. It exits 0 only when `dist/` holds exactly the
files in the manifest, no more and no fewer, with the recorded sizes and sha256 digests, and when every `src`/`href` in
`dist/index.html` is a relative URL that points to a file inside `dist/`. Otherwise it prints each
mismatch (missing, unexpected, size, sha256, non-relative URL, dangling reference) and exits 1.

## Rebuild and compare

```sh
node scripts/restore.mjs      # validates the lockfile and runs a clean npm install
rm -rf dist
npm run build                 # tsc --noEmit && vite build, with no VITE_* variable set
node release/verify.mjs
```

A matching rebuild shows the committed files come from the committed source. Different Node or
dependency versions, or any `VITE_*` override, change the file names and digests. To release a build
with other settings, build it, run `node release/record.mjs --commit <commit>` (it refuses while
`VITE_*` variables are set, so record a default build, or edit the manifest's `settings` by hand for
a deliberate override) and commit `dist/` with the manifest.

## Tools in this folder

- `verify.mjs`: the check above. Node built-ins only.
- `record.mjs`: rewrites `manifest.json` from `dist/`. Refuses if `VITE_*` variables are set or the bundle lacks the default endpoints.
- `cid.mjs`: prints the UnixFS directory CIDv1 of `dist/` and, with `--car <file>`, writes a CAR holding every block. Same layout as Kubo's defaults for `--cid-version 1` (raw leaves, 262144-byte chunks, sha2-256). Files above 45.6 MB are not supported.

## Built files

| Path | Bytes | sha256 |
| --- | ---: | --- |
| dist/index.html | 655 | `b8a0b314fc36e7508236dc4614e491c2c04398032bc36ca276ca017f6f162487` |
| dist/assets/index-0iMyJd91.js | 399215 | `86fa7f5a549231845c672088395d1efd558059828efae9af81035c650ac80cac` |
| dist/assets/react-ByobQcLz.js | 221836 | `28241dbe7a227749afd4eb5165d02a73ab6e36cace5557e0609d9ab0a4e896ee` |
| dist/assets/Markdown-CW24ZKHm.js | 169540 | `1f791039034e0f7f1683f0dc33a403eff92ff61ab2a6fdc14f364db3bd323cb9` |
| dist/assets/content-BKaW_VT9.js | 92762 | `e255adbc87b0b5e7ca7f71356b9d8f28cdcb6cde6009ff276ecc9102bf2b1491` |
| dist/assets/index-29J_XPLq.css | 16548 | `f86375740cbce0451a04fcca51246b98d95bc530341d444828d45c7d145f80f7` |
| dist/assets/ccip-9nOnTjK0.js | 4487 | `1ff183c7567851160364d3151a949a806a70d4048d7d4c8c5e7b5600cd797431` |

The previous release (`3b11804`) shipped one 884 kB script. Vite no longer warns about chunk size:
the largest chunk is 399 kB, and `Markdown-*.js` and `content-*.js` load on demand.

## Tests on this build

`npm test` (Vitest 4.1.12): 29 test files and 704 tests passed. `npm run build`, including
`npm run typecheck`, exited 0. `forge test`: 11 tests passed, including four fuzz tests at 256 runs.
`node test/visual/screenshots.mjs`: all layout checks passed at 1280px and 390px.
