import { isAddress } from 'viem';
import { sepolia } from 'viem/chains';

export interface Settings {
  readonly chainId: 11155111;
  readonly chain: typeof sepolia;
  readonly rpcUrl: string;
  readonly ipfsGatewayUrl: string;
  readonly arweaveGatewayUrl: string;
  readonly modelRegistryAddress: `0x${string}`;
  readonly agentReputationAdapterAddress: `0x${string}`;
  readonly securityStakingAddress: `0x${string}`;
}

export interface SettingsOverrides {
  rpcUrl?: string;
  ipfsGatewayUrl?: string;
  arweaveGatewayUrl?: string;
  modelRegistryAddress?: string;
  agentReputationAdapterAddress?: string;
  securityStakingAddress?: string;
}

const defaults: Settings = {
  chainId: 11155111,
  chain: sepolia,
  rpcUrl: sepolia.rpcUrls.default.http[0],
  ipfsGatewayUrl: 'https://ipfs.io/ipfs/',
  arweaveGatewayUrl: 'https://arweave.net/',
  modelRegistryAddress: '0x733e096be00cd6c20ef0ee06258f4bf48ff3324b',
  agentReputationAdapterAddress: '0xfd79f7f9e45f8cdafa5950c000f3a83a83fac026',
  securityStakingAddress: '0xbdff2623234cc113f38011cffd5b0eb2c42a5ad5',
};

function validatedHttpsUrl(value: string, name: string): string {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${name} must be an absolute HTTPS URL`);
  }
  if (parsed.protocol !== 'https:' || parsed.username || parsed.password) {
    throw new Error(`${name} must be an absolute HTTPS URL without credentials`);
  }
  return parsed.toString();
}

function validatedAddress(value: string, name: string): `0x${string}` {
  if (!isAddress(value)) throw new Error(`${name} must be a valid Ethereum address`);
  return value as `0x${string}`;
}

export function resolveSettings(overrides: SettingsOverrides = {}): Settings {
  return Object.freeze({
    ...defaults,
    rpcUrl: validatedHttpsUrl(overrides.rpcUrl ?? defaults.rpcUrl, 'RPC URL'),
    ipfsGatewayUrl: validatedHttpsUrl(overrides.ipfsGatewayUrl ?? defaults.ipfsGatewayUrl, 'IPFS gateway URL'),
    arweaveGatewayUrl: validatedHttpsUrl(overrides.arweaveGatewayUrl ?? defaults.arweaveGatewayUrl, 'Arweave gateway URL'),
    modelRegistryAddress: validatedAddress(overrides.modelRegistryAddress ?? defaults.modelRegistryAddress, 'ModelRegistry address'),
    agentReputationAdapterAddress: validatedAddress(overrides.agentReputationAdapterAddress ?? defaults.agentReputationAdapterAddress, 'AgentReputationAdapter address'),
    securityStakingAddress: validatedAddress(overrides.securityStakingAddress ?? defaults.securityStakingAddress, 'SecurityStaking address'),
  });
}

const env = import.meta.env;
export const settings = resolveSettings({
  rpcUrl: env.VITE_RPC_URL,
  ipfsGatewayUrl: env.VITE_IPFS_GATEWAY_URL,
  arweaveGatewayUrl: env.VITE_ARWEAVE_GATEWAY_URL,
  modelRegistryAddress: env.VITE_MODEL_REGISTRY_ADDRESS,
  agentReputationAdapterAddress: env.VITE_AGENT_REPUTATION_ADAPTER_ADDRESS,
  securityStakingAddress: env.VITE_SECURITY_STAKING_ADDRESS,
});
