# ModelHub Web

A static, read-only React application for the ModelHub registry on Ethereum Sepolia. Vite emits relative asset URLs and every route is a hash route, so `dist/` can be served from an IPFS gateway or a subpath. The app makes view calls (`eth_call`) and gateway retrievals only: no logs, wallet, write or backend requests.

## Requirements and commands

Use Node.js 20.19+ or 22.12+ and npm 10+.

- `npm run dev` starts the local Vite server.
- `npm run typecheck` runs strict TypeScript checking.
- `npm test` runs Vitest once. Tests under `src/` and `test/` matching `*.test.ts` or `*.test.tsx` are discovered.
- `npm run build` typechecks and builds the production site into `dist/`.
- `npm run preview` serves the built site locally.
- `node scripts/restore.mjs` validates the lockfile's versioned HTTPS resolutions and integrity metadata, then performs a clean npm install. Use `node scripts/restore.mjs --offline` when the exact locked packages are already available in npm's local cache.
- `forge build`, `forge test` and `forge fmt --check` compile and test the Solidity reference in `src/FrontMatter.sol` (see [Foundry checks](#foundry-checks)). They need no install and no network.

The lockfile pins every package version and npm verifies downloaded package integrity during installation. `node_modules/` is never committed. `dist/` **is** committed: it is the release build described in [release/README.md](release/README.md), and it must be rebuilt and re-recorded whenever `src/` changes.

## Build-time settings

All overrides are public values embedded at build time. Set any of these `VITE_` variables in the build shell, or in an env file Vite reads (`.env.local`, `.env.production.local`), before running the build. Unset or empty means the default.

| Variable | Default |
| --- | --- |
| `VITE_RPC_URL` | `https://ethereum-sepolia-rpc.publicnode.com` |
| `VITE_IPFS_GATEWAY_URL` | `https://gateway.pinata.cloud/ipfs/` |
| `VITE_ARWEAVE_GATEWAY_URL` | `https://arweave.net/` |
| `VITE_MODEL_REGISTRY_ADDRESS` | `0x733e096be00cd6c20ef0ee06258f4bf48ff3324b` |
| `VITE_AGENT_REPUTATION_ADAPTER_ADDRESS` | `0xfd79f7f9e45f8cdafa5950c000f3a83a83fac026` |
| `VITE_SECURITY_STAKING_ADDRESS` | `0xbdff2623234cc113f38011cffd5b0eb2c42a5ad5` |

URLs must be absolute HTTPS URLs without embedded credentials, and contract values must be valid Ethereum addresses. The settings module exports `Settings`, `SettingsOverrides`, `resolveSettings(overrides)`, `DEFAULT_RPC_URL`, `DEFAULT_IPFS_GATEWAY_URL` and the validated singleton `settings`. `settings.chain` is viem's public Sepolia chain definition and `settings.chainId` is `11155111`.

Why these two defaults:

- **RPC.** viem's built-in Sepolia endpoint was rate-limited on the live site. PublicNode's endpoint answers browser `POST` requests with `Access-Control-Allow-Origin: *`.
- **IPFS gateway.** Manifest verification asks the gateway for `<cid>?format=car` and requires a direct HTTP 200 with `Content-Type: application/vnd.ipld.car` and CORS headers. The reader refuses redirects. `ipfs.io` redirected these requests and returned 429; `gateway.pinata.cloud` serves the CAR directly. A gateway that serves web pages but not CAR responses shows every manifest as unverified.

Both are third-party public services with no uptime promise to this project; see [Operational responsibilities](#operational-responsibilities).

### Example env file

[docs/env.example](docs/env.example) lists every variable with its default. Copy it and edit the copy:

```sh
cp docs/env.example .env.local     # read by `npm run dev` and `npm run build`; never commit it
```

The example lives under `docs/` and not at the repository root as `.env.example` because this repository's contribution rules refuse any change to `.env*` paths. Its content is exactly what a root `.env.example` would hold.

## Entry points and dependencies

`src/main.tsx` mounts `src/App.tsx`; global responsive styles live in `src/base.css`. `vite.config.ts` sets `base: './'`, configures React and Vitest, and puts the React runtime in its own chunk. Runtime packages are pinned by `package-lock.json`, including React, viem, IDB, Zod, IPLD/IPFS, Arweave, Noble hashes, and Markdown rendering support.

### Bundle layout

No chunk is larger than 500 kB. The page starts with `index-*.js` (399 kB, 124 kB gzipped) and `react-*.js` (222 kB, 69 kB gzipped). Two parts load on demand:

- `Markdown-*.js` (170 kB): react-markdown and remark-gfm, fetched when a verified README is first shown (`src/ui/LazyMarkdown.tsx`). If the chunk cannot be fetched the card says so instead of unmounting.
- `content-*.js` (93 kB): CAR and DAG-PB proof checking, Arweave verification and manifest parsing, fetched on the first manifest load (`src/data/index.ts`). Until it has run nothing is treated as verified; a failed chunk load is reported as an unverified manifest and retried on the next load.

## Routes

Every link is a relative hash link (`#/...`), so the app works beneath an IPFS subpath. Unknown paths and malformed ids render the not-found page.

| Hash | View |
| --- | --- |
| `#/` (or empty) | Explorer. Query keys: `q` (exact slug), `relation` (`BASE`, `FINETUNE`, `QUANTIZED`, `ADAPTER`, `MERGE`), `format`, `quant`, `vram` (decimal minVramGb). |
| `#/model/<repoId>` | Model card: README, owner and roles, commit history, lineage. |
| `#/model/<repoId>/files` | Per-build files, sizes, sha256, magnet links, sources, CLI verify command. |
| `#/model/<repoId>/reputation` | Attestations and benchmarks grouped by identity registry. |
| `#/model/<repoId>?commit=<hash>` | Any model tab with a selected commit (`/files` and `/reputation` accept it too). |
| `#/commit/<commitHash>` | Resolves the commit to its repository and shows its card. |
| `#/staking` | Read-only security staking snapshot with the frozen-features banner. |

`src/App.tsx` exports `App(options?)`, where `AppOptions` is `{ transport?, fetch?, cache?, settings? }`. The first three are test seams; production renders `<App />`.

## Presentation rules worth knowing

- **Model header.** `SlugWithOwner` renders three stacked lines: the slug (the page's `h1` on a model card; it wraps anywhere), the full owner address in monospace with normal letter spacing, and the warning "slugs are first-come and prove nothing" on a line of its own. Kit components reset `letter-spacing`, so the page heading's tight tracking can no longer squash them.
- **Model tabs.** Model card / Files / Reputation are links in a `nav`, styled as `ui-tab`s inside a `ui-tablist`. The current route carries `aria-current="page"` and the same lime marking as a selected `Tabs` tab. Keyboard focus draws a 2px lime ring that fits inside the list's padding.
- **README front matter.** A YAML block at the very top of a README (`---`, lines, `---`) is metadata and is not rendered. The README's SHA-256 is checked on the original text, front matter included, before anything is stripped; a manifest whose digest matches only the stripped body is refused. The rule is in `src/ui/frontMatter.ts`: the opening `---` must be the first line (after an optional byte-order mark), the closing `---` must be a line of its own, spaces and tabs may follow either, and lines may end in LF or CRLF. Without a closing line nothing is hidden. When a block was hidden the card says so.
- **Chain badge.** Up to 480px wide the brand and the "Sepolia 11155111" badge share the first row of the top bar and the navigation moves to a second row, so the badge is never clipped.

## Modules

- `src/App.tsx`: opens the IndexedDB cache, builds the hub with `createHub`, wraps the routes in `HubProvider`, and routes with `useRoute`.
- `src/settings.ts`: `resolveSettings`, `settings`, the two default endpoint constants. `src/storage` and `src/cache.ts`: `openCache` and the IndexedDB cache.
- `src/data`: the hub (`createHub`, `Hub`, `HubResult`), `HubProvider`, `useHub`, `useLoad`.
- `src/chain/registry`, `src/chain/reputation`, `src/chain/staking`: view-only contract readers and their ABIs.
- `src/content`, `src/ipfs`, `src/arweave`: verified manifest retrieval. Each checks the CID or data root before any bytes are used.
- `src/manifest`: `modelhub.manifest/1` types, validator (1 MiB limit) and immutable-ID parsing.
- `src/files`: builds, magnet links, source descriptions, browser hashing under 2 GB, CLI command text.
- `src/ui`: presentation kit (`Identity`, `Feedback`, `Tabs`, `Markdown`, `CopyButton`, `frontMatter`) and the hash router (`parseHash`, `formatRoute`, `navigate`, `useRoute`). The kit's `Markdown` export is the lazy wrapper; `src/ui/Markdown.tsx` is the renderer.
- `src/views/explorer`, `src/views/card`, `src/views/files`, `src/views/reputation`, `src/views/staking`: the five views.
- `src/FrontMatter.sol`, `test/FrontMatter.t.sol`: the Solidity reference and its tests (below).
- `docs/IPFS_DEPLOY.md`: how to pin `dist/` and set the ENS contenthash. `release/`: the recorded build, its verifier and the CID tool.

## Tests

- `npm test` runs every `*.test.ts(x)` under `src/` and `test/`. No test contacts the network.
- `test/e2e/app.e2e.test.tsx` renders `App` over a mocked RPC transport (calldata decoded from the real ABIs, results ABI-encoded) and a mocked gateway that serves real CAR files. It walks the five views, deep links, and the RPC and gateway failure states, and checks that only view reads reach the RPC. Fixtures are in `test/e2e/fixtures.ts`; the alpha README fixture carries YAML front matter.
- `test/model-header.test.tsx`: the header's three-line markup and the style rules behind it. `test/model-tabs.test.tsx`: the route tabs (classes, active marking, focus, style rules) and the README rendered through the whole app. `src/ui/readme.render.test.tsx`: front matter is not rendered, an unterminated block still is, and the SHA-256 check accepts only the digest of the original text.
- `src/ui/frontMatter.test.ts`: the stripping rule, and parity with the Solidity reference: it reads every vector line from `test/FrontMatter.t.sol` and runs the TypeScript implementation on it.
- `test/build-defaults.test.ts`: runs the production build in memory with no `VITE_*` variables and checks the bundle contains the PublicNode RPC and the Pinata gateway and no longer `ipfs.io`; builds again with overrides and checks they are used; checks every chunk is under 500 kB and that Markdown and verification are outside the initial load.
- `test/bootstrap.test.tsx` covers settings and hash navigation through the app shell.
- `test/patience.ts` gives UI tests a longer wait budget, so a loaded machine does not fail them. Import it in any test that uses `findBy*` or `waitFor`.
- `test/node-shim.d.ts` declares the few Node built-ins the tests use, because the project does not depend on `@types/node`.

### Screenshots and layout checks (Playwright)

jsdom applies no stylesheet, so layout is measured in Chromium:

```sh
npm install --no-save playwright@1 && npx playwright install chromium
node test/visual/screenshots.mjs            # checks, then writes docs/screenshots/*.png
node test/visual/screenshots.mjs --check    # checks only
```

The script builds `test/visual/index.html` (the production `App` over the end-to-end fixtures), serves it to the browser from memory under a nested `/ipfs/preview/` path, and aborts any other request. At 1280px and 390px it opens the explorer, the model card and the files view, and fails if: the page or the chain badge is wider than the viewport; the slug, owner address and warning overlap, leave the viewport or have non-normal letter spacing; the address is not monospace; the three tabs are unstyled, touch each other or mark the wrong one; the keyboard focus ring is missing or clipped; or front matter text is visible. Playwright is installed on demand and is not in `package.json`.

Committed results: [explorer 1280](docs/screenshots/explorer-1280.png), [explorer 390](docs/screenshots/explorer-390.png), [model card 1280](docs/screenshots/model-card-1280.png), [model card 390](docs/screenshots/model-card-390.png), [files 1280](docs/screenshots/files-1280.png), [files 390](docs/screenshots/files-390.png).

### Foundry checks

This project's automated verification runs `forge build`, `forge test` and `forge fmt --check` at the repository root. The site has no contracts of its own, so the Solidity here is a reference, not something to deploy:

- `src/FrontMatter.sol` is a library with the byte-level front matter rule (`bodyOffset`, `strip`) and `verifiedBody`, which checks a SHA-256 on the original bytes and reverts with `ReadmeDigestMismatch` before returning the displayable body.
- `test/FrontMatter.t.sol` has 21 shared vectors, digest success and failure cases (digest of the stripped body, altered front matter, zero digest) and four fuzz properties. It uses no forge-std; the one cheatcode it needs is declared inline.

There is no `foundry.toml`: forge's defaults (`src/`, `test/`) apply and both files pin `pragma solidity 0.8.26`. The library is never deployed, holds no funds and has no owner. `forge test` covers only this reference; the interface itself is covered by `npm test` and the Playwright script, which the Foundry run does not execute.

## Release

`dist/` is the committed production build, made with the default settings above. `release/manifest.json` records each file's size and sha256, the settings, and the IPFS CIDv1 of the directory.

```sh
node scripts/restore.mjs && npm run build   # no VITE_* variables set
node release/record.mjs --commit <source commit>   # only when dist/ changed on purpose
node release/verify.mjs                     # must print OK before anything is pinned
node release/cid.mjs --car site.car         # prints the CIDv1; the CAR pins to exactly that CID
```

Current release: `bafybeih2up7nbko4fpad6ffaixzua76mvivjk34fjskaa5blwgcoxcfckq` (7 files, 905,043 bytes). See [release/README.md](release/README.md) for what was and was not done, and [docs/IPFS_DEPLOY.md](docs/IPFS_DEPLOY.md) for pinning and ENS.

## Assumptions

- The three contract addresses and chain 11155111 are the ones the project was commissioned with; they are unchanged here and remain overridable.
- The two new default endpoints are the requester's choice. Each answered a probe during this work (PublicNode: `eth_chainId` = `0xaa36a7` with CORS; Pinata: HTTP 200 `application/vnd.ipld.car` with CORS for a live head manifest). That is a point-in-time observation.
- A README's front matter follows the model-card convention: first line `---`. A README that opens with a `---` thematic break and contains a second `---` line would lose the text between them from the display (never from the digest). Such READMEs were judged rarer than model cards with front matter.
- Front matter is hidden, not parsed: its `license` or `tags` are not shown anywhere. The manifest's own fields remain the displayed metadata.

## Operational responsibilities

- **Publishing.** Pinning `dist/` and updating ENS are done by whoever holds the pinning-service account and the ENS name. Nothing in this repository holds credentials. Run `node release/verify.mjs` first and pin the CID above; keep the previous pin until the new one is checked.
- **Endpoints.** Watch the public RPC and gateway. If either starts rate-limiting, redirecting CAR requests or dropping CORS, rebuild with `VITE_RPC_URL` / `VITE_IPFS_GATEWAY_URL` set, record, verify and pin the new directory. A rebuilt site has a different CID.
- **Rebuilds.** Any change under `src/` or to the lockfile changes the bundle: rebuild, run `release/record.mjs`, commit `dist/` and `release/manifest.json` together, and re-run the Playwright script if styles changed.
- **Secrets.** Every `VITE_*` value is shipped to every browser. Never put an API key in one.
