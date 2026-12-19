// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { build, type Rollup } from 'vite';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_IPFS_GATEWAY_URL, DEFAULT_RPC_URL, resolveSettings } from '../src/settings';

const RPC = 'https://ethereum-sepolia-rpc.publicnode.com';
const GATEWAY = 'https://gateway.pinata.cloud/ipfs/';
const VITE_KEYS = [
  'VITE_RPC_URL', 'VITE_IPFS_GATEWAY_URL', 'VITE_ARWEAVE_GATEWAY_URL', 'VITE_MODEL_REGISTRY_ADDRESS',
  'VITE_AGENT_REPUTATION_ADAPTER_ADDRESS', 'VITE_SECURITY_STAKING_ADDRESS',
];

type Chunk = Rollup.OutputChunk;

/**
 * Runs the production build in memory (nothing is written) with the project's
 * vite.config.ts. Env files are read from an otherwise empty temporary
 * directory, so the result depends only on `env`.
 */
async function bundle(env: Record<string, string>): Promise<Chunk[]> {
  const envDir = mkdtempSync(join(tmpdir(), 'modelhub-env-'));
  try {
    const lines = Object.entries(env).map(([key, value]) => `${key}=${value}`);
    if (lines.length) writeFileSync(join(envDir, '.env.production'), `${lines.join('\n')}\n`);
    const result = await build({ root: process.cwd(), envDir, logLevel: 'silent', build: { write: false } });
    const output = (Array.isArray(result) ? result[0] : (result as Rollup.RollupOutput)).output;
    return output.filter((item): item is Chunk => item.type === 'chunk');
  } finally {
    rmSync(envDir, { recursive: true, force: true });
  }
}

const code = (chunks: Chunk[]) => chunks.map((chunk) => chunk.code).join('\n');

describe('settings defaults', () => {
  it('uses the PublicNode RPC and the Pinata gateway when nothing is overridden', () => {
    expect(DEFAULT_RPC_URL).toBe(RPC);
    expect(DEFAULT_IPFS_GATEWAY_URL).toBe(GATEWAY);
    const resolved = resolveSettings();
    expect(resolved.rpcUrl).toBe(`${RPC}/`);
    expect(resolved.ipfsGatewayUrl).toBe(GATEWAY);
    expect(resolved.chainId).toBe(11155111);
  });

  it('treats an empty value as unset, as `VITE_RPC_URL=` in an env file produces', () => {
    const resolved = resolveSettings({ rpcUrl: '', ipfsGatewayUrl: '  ' });
    expect(resolved.rpcUrl).toBe(`${RPC}/`);
    expect(resolved.ipfsGatewayUrl).toBe(GATEWAY);
  });

  it('keeps both overridable and still refuses unsafe overrides', () => {
    const custom = resolveSettings({ rpcUrl: 'https://rpc.example.test/v1', ipfsGatewayUrl: 'https://ipfs.example.test/ipfs/' });
    expect(custom.rpcUrl).toBe('https://rpc.example.test/v1');
    expect(custom.ipfsGatewayUrl).toBe('https://ipfs.example.test/ipfs/');
    expect(() => resolveSettings({ rpcUrl: 'http://rpc.example.test' })).toThrow(/HTTPS/);
    expect(() => resolveSettings({ ipfsGatewayUrl: 'https://user:secret@ipfs.example.test/ipfs/' })).toThrow(/credentials/);
    expect(() => resolveSettings({ ipfsGatewayUrl: 'not a url' })).toThrow(/HTTPS/);
  });
});

describe('production build', () => {
  const saved = new Map<string, string | undefined>();
  let unset: Chunk[];
  let overridden: Chunk[];

  beforeAll(async () => {
    // Vite also reads VITE_* from the process environment; take them out for the build.
    for (const key of VITE_KEYS) {
      saved.set(key, process.env[key]);
      delete process.env[key];
    }
    unset = await bundle({});
    overridden = await bundle({
      VITE_RPC_URL: 'https://rpc.override.test/sepolia',
      VITE_IPFS_GATEWAY_URL: 'https://gateway.override.test/ipfs/',
    });
  }, 240_000);

  afterAll(() => {
    for (const [key, value] of saved) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });

  it('embeds the new defaults when the env vars are unset', () => {
    const js = code(unset);
    expect(js).toContain(RPC);
    expect(js).toContain(GATEWAY);
    // The previous default is gone: ipfs.io redirected CAR requests and was rate-limited.
    expect(js).not.toContain('https://ipfs.io/ipfs/');
  });

  it('uses the overrides when the env vars are set', () => {
    const js = code(overridden);
    expect(js).toContain('https://rpc.override.test/sepolia');
    expect(js).toContain('https://gateway.override.test/ipfs/');
    // The defaults remain in the bundle as fallbacks; resolveSettings prefers the override (tested above).
  });

  it('keeps every chunk under 500 kB and loads markdown and verification on demand', () => {
    for (const chunk of unset) expect(chunk.code.length, chunk.fileName).toBeLessThan(500_000);

    const byName = new Map(unset.map((chunk) => [chunk.fileName, chunk]));
    const entry = unset.find((chunk) => chunk.isEntry);
    expect(entry).toBeDefined();
    const initial = new Set<string>();
    const visit = (name: string) => {
      if (initial.has(name)) return;
      initial.add(name);
      for (const next of byName.get(name)?.imports ?? []) visit(next);
    };
    visit(entry?.fileName ?? '');

    const holding = (suffix: string) =>
      unset.filter((chunk) => Object.keys(chunk.modules).some((id) => id.endsWith(suffix)));
    for (const suffix of [
      '/src/ui/Markdown.tsx', '/src/content/index.ts', '/src/ipfs/proof.ts', '/src/arweave/index.ts',
      '/src/manifest/validate.ts',
    ]) {
      const chunks = holding(suffix);
      expect(chunks.length, suffix).toBe(1);
      expect(initial.has(chunks[0].fileName), `${suffix} must not be in the initial load`).toBe(false);
    }
    for (const lazy of ['/src/ui/Markdown.tsx', '/src/content/index.ts']) {
      expect(holding(lazy)[0].isDynamicEntry, lazy).toBe(true);
    }
  });
});
