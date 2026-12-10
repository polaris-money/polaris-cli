import type { AssetId, NetworkId, NetworkMode } from "./assets";
import {
  addDecimals,
  compareDecimals,
  mulDecimals,
  roundDecimal,
} from "./money";
import type { PaymentSigning } from "./payments";

/**
 * Earn: people move USD from their accounts into a yield vault (Privy Earn,
 * a Morpho vault curated by Sentora, holding oUSD on Tempo). Each account has
 * its own position, held by the account's wallet; money goes back to the same
 * account. Deposits and withdrawals are signed by the owner on their device.
 */

/** Where the vault lives: oUSD on Tempo, live mode only. */
export const EARN_ASSET: AssetId = "ousd";
export const EARN_NETWORK: NetworkId = "tempo";
export const EARN_MODE: NetworkMode = "mainnet";

/** The Earn terms someone accepted when opting in (bump when they change). */
export const EARN_TERMS_VERSION = "2026-12-07";

/** The vault, as Privy reports it now. Rates are variable. */
export interface EarnVault {
  id: string;
  name: string;
  /** Who manages the vault's strategy, e.g. "Sentora". */
  curator: string;
  /** The lending protocol, e.g. "morpho". */
  protocol: string;
  asset: AssetId;
  network: NetworkId;
  /** The vault's own yield to depositors, after fees (basis points). */
  baseApyBps: number;
  /** Protocol rewards on top, claimed separately (basis points). */
  rewardsAprBps: number;
  /** What depositors earn in all: base + rewards (basis points). */
  apyBps: number;
  tvlUsd: number | null;
  /** What can be withdrawn right now, in USD (null: unknown). */
  availableLiquidityUsd: number | null;
}

/** A reward token earned in the vault. */
export interface EarnReward {
  symbol: string;
  /** Claimable now, in the token's units. */
  unclaimed: string;
  /** Claimed so far, in the token's units. */
  claimed: string;
  /** USD value of `unclaimed` + `claimed` (null: no price for this token). */
  usdValue: string | null;
  /** USD value of `unclaimed` (null: no price). */
  unclaimedUsd: string | null;
}

/** One account's position in the vault. All amounts are USD decimal strings. */
export interface EarnPosition {
  accountId: string;
  accountName: string;
  /** What the account's shares are worth now, interest included. */
  inVault: string;
  /** In the vault plus rewards waiting to be claimed. */
  value: string;
  /** Deposited minus withdrawn (never below 0). */
  principal: string;
  /** Interest so far: vault growth plus rewards (claimed or not). */
  earned: string;
  /** Rewards waiting to be claimed (USD, priced ones only). */
  unclaimed: string;
  rewards: EarnReward[];
  /** oUSD in the account that can be moved in. */
  available: string;
  /**
   * USD the account holds in other tokens or chains (e.g. USDC on Base): it
   * can be moved into oUSD on Tempo first (free, same currency).
   */
  elsewhere: string;
  /**
   * The part of `elsewhere` on networks other than Tempo: what "Move to
   * Tempo" can bring over. "0" when all the account's USD is on Tempo.
   */
  otherNetworks: string;
}

export type EarnStatus =
  /** Earn works for this user. */
  | "available"
  /** They're in test mode; the vault only exists in live mode. */
  | "testnet"
  /** Not configured on this server. */
  | "unavailable";

/** GET /api/earn */
export interface EarnOverview {
  status: EarnStatus;
  optedIn: boolean;
  vault: EarnVault | null;
  /** One per eligible account (the user's own USD accounts), positions first. */
  positions: EarnPosition[];
  totals: {
    inVault: string;
    value: string;
    principal: string;
    earned: string;
    unclaimed: string;
    available: string;
    elsewhere: string;
  };
  /** When the figures were read (server clock, ISO). */
  asOf: string;
}

export type EarnActionKind = "deposit" | "withdraw" | "claim";

export type EarnActionStatus =
  /** Waiting for the owner's signature (see `signing`). */
  "awaiting_signature" | "pending" | "completed" | "failed";

export interface EarnAction {
  id: string;
  kind: EarnActionKind;
  accountId: string;
  accountName: string;
  /** USD moved (null for claims). */
  amount: string | null;
  status: EarnActionStatus;
  txHash: string | null;
  explorerUrl: string | null;
  error: string | null;
  createdAt: string;
  /** While it waits for the owner (to them only): what to sign. */
  signing?: PaymentSigning | null;
}

/** Body of POST /api/accounts/{id}/earn/deposit and …/withdraw. */
export interface EarnAmountRequest {
  /** Decimal USD. Ignored when `max` is set. */
  amount?: string;
  /** Everything (the account's oUSD, or the whole position). */
  max?: boolean;
}

/** Mean year length, for turning an APY into per-millisecond growth. */
export const YEAR_MS = 365.25 * 24 * 60 * 60 * 1000;

/**
 * Display only: what `inVault` would have earned `elapsedMs` after a reading,
 * at `apyBps` (simple interest; the difference is invisible over minutes).
 * Returns the USD growth as a float, for a ticking counter. Real figures come
 * from the API every time the screen opens.
 */
export function simulatedGrowth(
  inVault: string,
  apyBps: number,
  elapsedMs: number,
): number {
  const base = Number(inVault);
  if (!Number.isFinite(base) || base <= 0 || apyBps <= 0 || elapsedMs <= 0) {
    return 0;
  }
  return (base * (apyBps / 10_000) * elapsedMs) / YEAR_MS;
}

/** USD earned per year on `amount` at `apyBps`, for the estimator. */
export function yearlyEarnings(amount: number, apyBps: number): number {
  if (!Number.isFinite(amount) || amount <= 0 || apyBps <= 0) return 0;
  return (amount * apyBps) / 10_000;
}

/**
 * A ticking USD amount in the locale's format, split so the digits past the
 * cents can be shown dimmed: "$12.34" + "5678" (+ "" after), or for locales
 * that put the sign last, "12,34" + "5678" + " US$".
 */
export function tickerSegments(
  locale: string,
  value: number,
  extraDigits = 4,
): { lead: string; extra: string; trail: string } {
  const safe = Number.isFinite(value) && value > 0 ? value : 0;
  const parts = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2 + extraDigits,
    maximumFractionDigits: 2 + extraDigits,
  }).formatToParts(safe);
  let lead = "";
  let extra = "";
  let trail = "";
  let afterFraction = false;
  for (const part of parts) {
    if (part.type === "fraction") {
      lead += part.value.slice(0, part.value.length - extraDigits);
      extra = part.value.slice(part.value.length - extraDigits);
      afterFraction = true;
    } else if (afterFraction) {
      trail += part.value;
    } else {
      lead += part.value;
    }
  }
  return { lead, extra, trail };
}

/** The `Earn` message key explaining an API error code. */
export function earnErrorKey(
  code: string,
):
  | "errorInsufficient"
  | "errorLiquidity"
  | "errorTooSmall"
  | "errorExpired"
  | "errorFrozen"
  | "errorOptIn"
  | "errorNothingToClaim"
  | "errorGeneric" {
  switch (code) {
    case "insufficient_funds":
      return "errorInsufficient";
    case "insufficient_liquidity":
      return "errorLiquidity";
    case "invalid_amount":
    case "amount_too_small":
      return "errorTooSmall";
    case "signature_expired":
      return "errorExpired";
    case "account_frozen":
    case "account_banned":
      return "errorFrozen";
    case "not_opted_in":
      return "errorOptIn";
    case "nothing_to_claim":
      return "errorNothingToClaim";
    default:
      return "errorGeneric";
  }
}

/**
 * A starting point for Earn's estimate between on-chain updates: what an
 * account had earned and had in the vault (USD), and when (ISO).
 */
export interface EarnAccrual {
  earned: string;
  inVault: string;
  at: string;
}

/**
 * Earn's figures between on-chain updates. The vault's yield is mostly
 * rewards, which the chain reports only from time to time, so reading it
 * alone would restart "earned so far" near zero on every visit. Each account
 * keeps a starting point (what it had earned and had in the vault, and when;
 * first, its last deposit or withdrawal) and earns from it at today's rate.
 * The point moves on when the chain reports more than the estimate, or when
 * the amount in the vault changes (new money earns only from then on).
 * Returns the position to show and, when it moved, the new point to save.
 */
export function accrue(
  position: EarnPosition,
  start: EarnAccrual | null,
  lastChange: Date | null,
  apyBps: number,
  now: Date,
): { position: EarnPosition; next: EarnAccrual | null } {
  if (!start && compareDecimals(position.inVault, "0") <= 0) {
    return { position, next: null };
  }
  const from: EarnAccrual = start ?? {
    earned: position.earned,
    inVault: position.inVault,
    at: (lastChange ?? now).toISOString(),
  };
  const growth = simulatedGrowth(
    from.inVault,
    apyBps,
    now.getTime() - Date.parse(from.at),
  );
  const estimate = roundDecimal(addDecimals(from.earned, growth.toFixed(6)), 6);
  const caughtUp = compareDecimals(position.earned, estimate) >= 0;
  const earned = caughtUp ? position.earned : estimate;
  const moved = from.inVault !== position.inVault;
  const next =
    caughtUp || moved
      ? { earned, inVault: position.inVault, at: now.toISOString() }
      : start
        ? null
        : from;
  return {
    position: {
      ...position,
      earned,
      // The estimate beyond what the chain reports shows in the total too.
      value: roundDecimal(
        addDecimals(position.value, earned, mulDecimals(position.earned, "-1")),
        6,
      ),
    },
    next,
  };
}
