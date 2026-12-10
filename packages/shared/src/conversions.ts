import type { AccountSummary } from "./accounts";
import {
  type AssetId,
  CURRENCIES,
  type Currency,
  type NetworkId,
  type NetworkMode,
  type TokenDeployment,
  tokensForCurrency,
} from "./assets";
import { compareDecimals, divDecimals, isDecimal } from "./money";
import type { PaymentSigning } from "./payments";

/**
 * Moving money between your own accounts in different currencies (USD → EUR,
 * USD → ETH, …). It's presented as a transfer between accounts, not as FX:
 * people see one effective rate, after Polaris's fee.
 *
 * The owner's wallet swaps on chain through Privy (non-custodial: the owner
 * signs on their device) and the result lands in the other account's wallet.
 */

/**
 * Polaris's fee on a conversion, in basis points of the amount converted.
 * Only when the currency changes: moving between tokens or chains of one
 * currency (USDC on Base → oUSD on Tempo) is free.
 */
export const CONVERSION_FEE_BPS = 50;

/**
 * Networks where conversions run (Privy swaps), in order of preference:
 * Tempo first, as the default. Privy doesn't swap on Tempo's or Solana's
 * testnets.
 */
export const CONVERSION_NETWORKS: Record<NetworkMode, readonly NetworkId[]> = {
  mainnet: ["tempo", "base", "solana", "ethereum"],
  testnet: ["base", "ethereum"],
};

/** Networks that carry both currencies (and support conversions), best first. */
export function conversionNetworks(
  mode: NetworkMode,
  from: Currency,
  to: Currency,
): NetworkId[] {
  if (from === to) return [];
  const has = (currency: Currency, network: NetworkId) =>
    tokensForCurrency(mode, currency).some((t) => t.network === network);
  return CONVERSION_NETWORKS[mode].filter((n) => has(from, n) && has(to, n));
}

/** Polaris's fee on `raw` (smallest units), rounded half up. */
export const conversionFee = (raw: bigint) =>
  (raw * BigInt(CONVERSION_FEE_BPS) + 5_000n) / 10_000n;

/**
 * The tokens a move into `currency` can land as (e.g. oUSD on Tempo, USDC on
 * Base), best network first.
 */
export function moveDestinations(
  mode: NetworkMode,
  currency: Currency,
): TokenDeployment[] {
  const tokens = tokensForCurrency(mode, currency);
  return CONVERSION_NETWORKS[mode].flatMap((n) =>
    tokens.filter((t) => t.network === n),
  );
}

/** A currency someone can move into from an account, for the picker. */
export interface ConversionTarget {
  currency: Currency;
  /** Their own accounts in that currency (empty: suggest creating one). */
  accounts: AccountSummary[];
  /** Networks a conversion can use (empty: not available for this pair). */
  networks: NetworkId[];
}

/**
 * The account's own currency first (between its tokens and chains, into any
 * of the caller's accounts in it, this one included), then every other
 * currency, with the caller's accounts in it: the ones they have no account
 * for are shown disabled, with a prompt to open one.
 */
export function conversionTargets(
  mode: NetworkMode,
  from: AccountSummary,
  accounts: AccountSummary[],
): ConversionTarget[] {
  const own = moveDestinations(mode, from.currency);
  return [from.currency, ...CURRENCIES.filter((c) => c !== from.currency)].map(
    (currency) => ({
      currency,
      accounts: accounts.filter(
        (a) => a.currency === currency && a.role === "owner",
      ),
      networks:
        currency === from.currency
          ? own.length > 1
            ? [...new Set(own.map((t) => t.network))]
            : []
          : conversionNetworks(mode, from.currency, currency),
    }),
  );
}

/** Body of POST /api/accounts/{id}/convert/quote. */
export interface ConversionQuoteRequest {
  toAccountId: string;
  /** Decimal string in the source account's currency (or `fromAsset`). */
  amount: string;
  /** Omitted: Tempo when it can, else the best network holding funds. */
  network?: NetworkId;
  /**
   * Moves this asset (on `network`, required with it) instead of whatever
   * the account holds in its currency: one of its balances, or one of its
   * `otherBalances` (outside its currency, e.g. ETH in a USD account).
   */
  fromAsset?: AssetId;
  /**
   * The token and network it lands as (both or neither), possibly another
   * chain: e.g. USDC on Base → oUSD on Tempo. Omitted: the destination
   * account's currency on the source's network. Required within one
   * currency, where `toAccountId` may be the same account.
   */
  toAsset?: AssetId;
  toNetwork?: NetworkId;
}

/** Body of POST /api/accounts/{id}/convert. */
export interface ConvertRequest extends ConversionQuoteRequest {
  network: NetworkId;
}

/** A network a conversion can use, with what the source account holds there. */
export interface ConversionNetworkOption {
  network: NetworkId;
  /** The most that can be converted on it (largest single-token balance). */
  available: string;
}

export type ConversionError =
  | "insufficient_funds"
  /** No route between the two tokens on this network right now. */
  | "route_unavailable"
  | "amount_too_small";

/** What converting would do, for the review screen. */
export interface ConversionQuote {
  fromAccountId: string;
  toAccountId: string;
  fromCurrency: Currency;
  toCurrency: Currency;
  /** Where the swap runs (the source's network). */
  network: NetworkId;
  /** Where it lands: another network makes it a cross-chain move. */
  toNetwork: NetworkId;
  networks: ConversionNetworkOption[];
  fromAsset: AssetId;
  toAsset: AssetId;
  /** What leaves the source account, in its currency. */
  amount: string;
  /** Estimated amount arriving in the other account. */
  receive: string;
  /** The least that can arrive (slippage); less and it doesn't happen. */
  minimumReceive: string;
  /** 1 fromCurrency = `rate` toCurrency, after all fees. */
  rate: string;
  error: ConversionError | null;
}

export type ConversionStatus =
  /** Waiting for the owner's signature (see `signing`). */
  "awaiting_signature" | "converting" | "completed" | "failed";

export interface Conversion {
  id: string;
  fromAccountId: string;
  fromAccountName: string;
  toAccountId: string;
  toAccountName: string;
  fromCurrency: Currency;
  toCurrency: Currency;
  fromAsset: AssetId;
  toAsset: AssetId;
  network: NetworkId;
  toNetwork: NetworkId;
  amount: string;
  /** Estimated when it was made. */
  estimatedReceive: string;
  /** What actually arrived, once completed. */
  received: string | null;
  rate: string;
  status: ConversionStatus;
  txHash: string | null;
  explorerUrl: string | null;
  error: string | null;
  createdAt: string;
  /**
   * While it waits for the owner (to them only): what to sign, then POST the
   * signatures to /api/conversions/{id}/submit.
   */
  signing?: PaymentSigning | null;
}

/** A rate shown so it reads well: "1 EUR = $1.1650" rather than "1 USD = 0.00027 ETH". */
export function displayRate(
  rate: string,
  from: Currency,
  to: Currency,
): { base: Currency; quote: Currency; value: string } {
  if (!isDecimal(rate) || compareDecimals(rate, "0") <= 0) {
    return { base: from, quote: to, value: "0" };
  }
  return compareDecimals(rate, "0.1") < 0
    ? { base: to, quote: from, value: divDecimals("1", rate) }
    : { base: from, quote: to, value: rate };
}

/** The `Convert` message key explaining an API error code. */
export function conversionErrorKey(
  code: string,
):
  | "errorInsufficient"
  | "errorRoute"
  | "errorTooSmall"
  | "errorExpired"
  | "errorFrozen"
  | "errorGeneric" {
  switch (code) {
    case "insufficient_funds":
      return "errorInsufficient";
    case "route_unavailable":
    case "unsupported_asset":
      return "errorRoute";
    case "amount_too_small":
      return "errorTooSmall";
    case "signature_expired":
      return "errorExpired";
    case "account_frozen":
    case "account_banned":
      return "errorFrozen";
    default:
      return "errorGeneric";
  }
}
