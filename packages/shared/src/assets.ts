/**
 * Asset and network registry: which assets exist on which networks, per network mode.
 * Token addresses are from the issuers' docs (Circle, Tether, WBTC, Tempo).
 */

export const CURRENCIES = ["USD", "EUR", "ETH", "BTC", "SOL"] as const;
export type Currency = (typeof CURRENCIES)[number];

export const ASSET_IDS = [
  "usdc",
  "usdt",
  "usdt0",
  "ousd",
  "eurc",
  "eth",
  "wbtc",
  "sol",
] as const;
export type AssetId = (typeof ASSET_IDS)[number];

export interface AssetInfo {
  id: AssetId;
  symbol: string;
  name: string;
  currency: Currency;
  stablecoin: boolean;
}

export const ASSETS: Record<AssetId, AssetInfo> = {
  usdc: {
    id: "usdc",
    symbol: "USDC",
    name: "USD Coin",
    currency: "USD",
    stablecoin: true,
  },
  usdt: {
    id: "usdt",
    symbol: "USDT",
    name: "Tether USD",
    currency: "USD",
    stablecoin: true,
  },
  usdt0: {
    id: "usdt0",
    symbol: "USDT0",
    name: "USDT0",
    currency: "USD",
    stablecoin: true,
  },
  ousd: {
    id: "ousd",
    symbol: "oUSD",
    name: "OpenUSD",
    currency: "USD",
    stablecoin: true,
  },
  eurc: {
    id: "eurc",
    symbol: "EURC",
    name: "Euro Coin",
    currency: "EUR",
    stablecoin: true,
  },
  eth: {
    id: "eth",
    symbol: "ETH",
    name: "Ether",
    currency: "ETH",
    stablecoin: false,
  },
  wbtc: {
    id: "wbtc",
    symbol: "WBTC",
    name: "Wrapped Bitcoin",
    currency: "BTC",
    stablecoin: false,
  },
  sol: {
    id: "sol",
    symbol: "SOL",
    name: "Solana",
    currency: "SOL",
    stablecoin: false,
  },
};

export type NetworkMode = "mainnet" | "testnet";
export const NETWORK_IDS = ["tempo", "ethereum", "base", "solana"] as const;
export type NetworkId = (typeof NETWORK_IDS)[number];
export type WalletFamily = "evm" | "solana";

export interface NetworkInfo {
  id: NetworkId;
  /** Display name, e.g. used in the share message ("Network: BASE"). */
  name: string;
  family: WalletFamily;
  /** Privy chain name for balance queries. */
  privyChain: string;
  /** CAIP-2 chain id, as sent in Privy webhooks. */
  caip2: string;
  /** Explorer transaction URL with `{hash}` placeholder. */
  explorerTx: string;
  rpcUrl?: string;
  testnet: boolean;
}

/** A token deployment: `null` address means the network's native asset. */
export interface TokenDeployment {
  asset: AssetId;
  network: NetworkId;
  address: string | null;
  decimals: number;
}

interface ModeRegistry {
  networks: Record<NetworkId, NetworkInfo>;
  tokens: TokenDeployment[];
}

const MAINNET: ModeRegistry = {
  networks: {
    tempo: {
      id: "tempo",
      name: "Tempo",
      family: "evm",
      privyChain: "tempo",
      caip2: "eip155:4217",
      explorerTx: "https://explore.tempo.xyz/tx/{hash}",
      rpcUrl: "https://rpc.tempo.xyz",
      testnet: false,
    },
    ethereum: {
      id: "ethereum",
      name: "Ethereum",
      family: "evm",
      privyChain: "ethereum",
      caip2: "eip155:1",
      explorerTx: "https://etherscan.io/tx/{hash}",
      testnet: false,
    },
    base: {
      id: "base",
      name: "Base",
      family: "evm",
      privyChain: "base",
      caip2: "eip155:8453",
      explorerTx: "https://basescan.org/tx/{hash}",
      testnet: false,
    },
    solana: {
      id: "solana",
      name: "Solana",
      family: "solana",
      privyChain: "solana",
      caip2: "solana:5eykt4UsFv8P8NJdTREpY1vzqKqZKvdp",
      explorerTx: "https://solscan.io/tx/{hash}",
      testnet: false,
    },
  },
  tokens: [
    {
      asset: "usdc",
      network: "tempo",
      address: "0x20C000000000000000000000b9537d11c60E8b50",
      decimals: 6,
    },
    {
      asset: "ousd",
      network: "tempo",
      address: "0x20c0000000000000000000006a37da5c996874be",
      decimals: 6,
    },
    {
      asset: "eurc",
      network: "tempo",
      address: "0x20c0000000000000000000001621e21F71CF12fb",
      decimals: 6,
    },
    // Tether's omnichain USDT (LayerZero OFT) as a TIP-20. No testnet deployment.
    {
      asset: "usdt0",
      network: "tempo",
      address: "0x20C00000000000000000000014f22CA97301EB73",
      decimals: 6,
    },
    {
      asset: "usdc",
      network: "ethereum",
      address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
      decimals: 6,
    },
    {
      asset: "usdt",
      network: "ethereum",
      address: "0xdAC17F958D2ee523a2206206994597C13D831ec7",
      decimals: 6,
    },
    {
      asset: "eurc",
      network: "ethereum",
      address: "0x1aBaEA1f7C830bD89Acc67eC4af516284b1bC33c",
      decimals: 6,
    },
    {
      asset: "wbtc",
      network: "ethereum",
      address: "0x2260FAC5E5542a773Aa44fBCfeDf7C193bc2C599",
      decimals: 8,
    },
    { asset: "eth", network: "ethereum", address: null, decimals: 18 },
    {
      asset: "usdc",
      network: "base",
      address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913",
      decimals: 6,
    },
    {
      asset: "eurc",
      network: "base",
      address: "0x60a3E35Cc302bFA44Cb288Bc5a4F316Fdb1adb42",
      decimals: 6,
    },
    { asset: "eth", network: "base", address: null, decimals: 18 },
    {
      asset: "usdc",
      network: "solana",
      address: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
      decimals: 6,
    },
    {
      asset: "eurc",
      network: "solana",
      address: "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr",
      decimals: 6,
    },
    {
      asset: "wbtc",
      network: "solana",
      address: "5XZw2LKTyrfvfiskJ78AMpackRjPcyCif1WhUsPDuVqQ",
      decimals: 8,
    },
    { asset: "sol", network: "solana", address: null, decimals: 9 },
  ],
};

const TESTNET: ModeRegistry = {
  networks: {
    tempo: {
      id: "tempo",
      name: "Tempo Moderato",
      family: "evm",
      privyChain: "tempo_testnet",
      caip2: "eip155:42431",
      explorerTx: "https://explore.testnet.tempo.xyz/tx/{hash}",
      rpcUrl: "https://rpc.moderato.tempo.xyz",
      testnet: true,
    },
    ethereum: {
      id: "ethereum",
      name: "Ethereum Sepolia",
      family: "evm",
      privyChain: "sepolia",
      caip2: "eip155:11155111",
      explorerTx: "https://sepolia.etherscan.io/tx/{hash}",
      testnet: true,
    },
    base: {
      id: "base",
      name: "Base Sepolia",
      family: "evm",
      privyChain: "base_sepolia",
      caip2: "eip155:84532",
      explorerTx: "https://base-sepolia.blockscout.com/tx/{hash}",
      testnet: true,
    },
    solana: {
      id: "solana",
      name: "Solana Devnet",
      family: "solana",
      privyChain: "solana_devnet",
      caip2: "solana:EtWTRABZaYq6iMfeYKouRu166VU2xqa1",
      explorerTx: "https://explorer.solana.com/tx/{hash}?cluster=devnet",
      testnet: true,
    },
  },
  tokens: [
    {
      asset: "ousd",
      network: "tempo",
      address: "0x20c0000000000000000000006a37da5c996874be",
      decimals: 6,
    },
    {
      asset: "usdc",
      network: "ethereum",
      address: "0x1c7D4B196Cb0C7B01d743Fbc6116a902379C7238",
      decimals: 6,
    },
    {
      asset: "eurc",
      network: "ethereum",
      address: "0x08210F9170F89Ab7658F0B5E3fF39b0E03C594D4",
      decimals: 6,
    },
    { asset: "eth", network: "ethereum", address: null, decimals: 18 },
    {
      asset: "usdc",
      network: "base",
      address: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
      decimals: 6,
    },
    {
      asset: "eurc",
      network: "base",
      address: "0x808456652fdb597867f38412077A9182bf77359F",
      decimals: 6,
    },
    { asset: "eth", network: "base", address: null, decimals: 18 },
    {
      asset: "usdc",
      network: "solana",
      address: "4zMMC9srt5Ri5X14GAgXhaHii3GnPAEERYPJgZJDncDU",
      decimals: 6,
    },
    {
      asset: "eurc",
      network: "solana",
      address: "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr",
      decimals: 6,
    },
    { asset: "sol", network: "solana", address: null, decimals: 9 },
  ],
};

const REGISTRIES: Record<NetworkMode, ModeRegistry> = {
  mainnet: MAINNET,
  testnet: TESTNET,
};

export function getNetwork(mode: NetworkMode, id: NetworkId): NetworkInfo {
  return REGISTRIES[mode].networks[id];
}

export function getNetworkByCaip2(
  mode: NetworkMode,
  caip2: string,
): NetworkInfo | undefined {
  return Object.values(REGISTRIES[mode].networks).find(
    (n) => n.caip2 === caip2,
  );
}

/** All token deployments for a currency, e.g. every USD stablecoin on every network. */
export function tokensForCurrency(
  mode: NetworkMode,
  currency: Currency,
): TokenDeployment[] {
  return REGISTRIES[mode].tokens.filter(
    (t) => ASSETS[t.asset].currency === currency,
  );
}

/** Looks up a deployment by network and contract address / mint (`null` for native). */
export function findToken(
  mode: NetworkMode,
  network: NetworkId,
  address: string | null,
): TokenDeployment | undefined {
  const needle = address?.toLowerCase() ?? null;
  return REGISTRIES[mode].tokens.find(
    (t) =>
      t.network === network && (t.address?.toLowerCase() ?? null) === needle,
  );
}

/** Wallet families an account of this currency needs. */
export function walletFamiliesForCurrency(
  mode: NetworkMode,
  currency: Currency,
): WalletFamily[] {
  const families = new Set(
    tokensForCurrency(mode, currency).map(
      (t) => REGISTRIES[mode].networks[t.network].family,
    ),
  );
  return [...families];
}

export function explorerTxUrl(
  mode: NetworkMode,
  network: NetworkId,
  hash: string,
): string {
  return getNetwork(mode, network).explorerTx.replace("{hash}", hash);
}
