import { tempoModerato } from "viem/chains";

/**
 * The EVM chain Privy embedded wallets use by default, on web and mobile.
 * Pre-launch we stay on Tempo's testnet (Moderato, chain 42431).
 * Switch to `tempo` from "viem/chains" (mainnet, chain 4217) for launch.
 */
export const DEFAULT_EVM_CHAIN = tempoModerato;
