# ModelHub Web

A static, read-only React application foundation for the ModelHub registry on Ethereum Sepolia. Vite emits relative asset URLs so `dist/` can be served from an IPFS gateway or a subpath. The initial shell has hash routes `#/` (Explore) and `#/staking` and does not make network requests.

## Requirements and commands

Use Node.js 20.19+ or 22.12+ and npm 10+.

- `npm run dev` starts the local Vite server.
- `npm run typecheck` runs strict TypeScript checking.
- `npm test` runs Vitest once. Tests under `src/` and `test/` matching `*.test.ts` or `*.test.tsx` are discovered.
- `npm run build` typechecks and builds the production site into `dist/`.
- `npm run preview` serves the built site locally.
- `node scripts/restore.mjs` validates the lockfile's versioned HTTPS resolutions and integrity metadata, then performs a clean npm install. Use `node scripts/restore.mjs --offline` when the exact locked packages are already available in npm's local cache.

The lockfile pins every package version and npm verifies downloaded package integrity during installation. Restore works online from the registry, or offline when npm's cache already contains every locked package. Dependencies and caches are not checked into this static site; do not commit `node_modules/` or generated `dist/`.

## Build-time settings

All overrides are public values embedded at build time. Set any of these `VITE_` variables before running the build:

| Variable | Default |
| --- | --- |
| `VITE_RPC_URL` | Sepolia public RPC URL from viem's chain definition |
| `VITE_IPFS_GATEWAY_URL` | `https://ipfs.io/ipfs/` |
| `VITE_ARWEAVE_GATEWAY_URL` | `https://arweave.net/` |
| `VITE_MODEL_REGISTRY_ADDRESS` | `0x733e096be00cd6c20ef0ee06258f4bf48ff3324b` |
| `VITE_AGENT_REPUTATION_ADAPTER_ADDRESS` | `0xfd79f7f9e45f8cdafa5950c000f3a83a83fac026` |
| `VITE_SECURITY_STAKING_ADDRESS` | `0xbdff2623234cc113f38011cffd5b0eb2c42a5ad5` |

URLs must be absolute HTTPS URLs without embedded credentials, and contract values must be valid Ethereum addresses. The settings module exports `Settings`, `SettingsOverrides`, `resolveSettings(overrides)`, and the validated singleton `settings`. `settings.chain` is viem's public Sepolia chain definition and `settings.chainId` is `11155111`.

## Entry points and dependencies

`src/main.tsx` mounts `src/App.tsx`; global responsive styles live in `src/base.css`. `vite.config.ts` sets `base: './'` and configures React and Vitest. Runtime packages are pinned by `package-lock.json`, including React, viem, IDB, Zod, IPLD/IPFS, Arweave, Noble hashes, and Markdown rendering support.
