import { fromRaw, toRaw } from "./money";

/**
 * Merchant payment economics, in basis points of the amount paid.
 * The merchant receives the amount minus MERCHANT_FEE_BPS, which splits into
 * Polaris's fee and a reward share. Payers earn a tier-based reward: tiers
 * below the share leave the rest in the reward pool, tiers above it are
 * topped up from the pool.
 */
export const MERCHANT_FEE_BPS = 199;
export const POLARIS_FEE_BPS = 49;
export const REWARD_SHARE_BPS = MERCHANT_FEE_BPS - POLARIS_FEE_BPS; // 150

export const TIERS = ["base", "gold", "platinum", "black"] as const;
export type Tier = (typeof TIERS)[number];

export interface TierRewards {
  /** Reward rate. */
  bps: number;
  /**
   * Monthly spend (USD, calendar month UTC) that earns `bps`. Spend above it
   * earns `afterCapBps`. null: no cap.
   */
  monthlyCapUsd: string | null;
  afterCapBps: number;
}

export const TIER_REWARDS: Record<Tier, TierRewards> = {
  base: { bps: 100, monthlyCapUsd: null, afterCapBps: 100 },
  gold: { bps: 150, monthlyCapUsd: null, afterCapBps: 150 },
  platinum: { bps: 200, monthlyCapUsd: "5000", afterCapBps: 150 },
  black: { bps: 300, monthlyCapUsd: "20000", afterCapBps: 150 },
};

/**
 * Cashback on virtual card purchases (coming soon: earned once Privy gives
 * us card transactions server-side). Unlike TIER_REWARDS (Polaris payments
 * to Polaris businesses, funded by the merchant fee), it comes out of
 * Polaris's pocket. Same monthly caps as business cashback.
 */
export const CARD_TIER_REWARDS: Record<Tier, TierRewards> = {
  base: { bps: 100, monthlyCapUsd: null, afterCapBps: 100 },
  gold: { bps: 150, monthlyCapUsd: null, afterCapBps: 150 },
  platinum: { bps: 150, monthlyCapUsd: "5000", afterCapBps: 150 },
  black: { bps: 150, monthlyCapUsd: "20000", afterCapBps: 150 },
};

/** The best reward rate any tier earns ("up to 3% cashback"). */
export const MAX_REWARD_BPS = Math.max(
  ...Object.values(TIER_REWARDS).map((r) => r.bps),
);

/** The month spend caps count in, e.g. "2026-12" (UTC). */
export const rewardMonth = (date: Date = new Date()) =>
  date.toISOString().slice(0, 7);

/**
 * How much of a payment (raw units) earns the tier's full rate, given what
 * the payer already spent this month (USD). The rest earns `afterCapBps`.
 */
export function boostedPart(
  gross: bigint,
  tier: Tier,
  grossUsd: string,
  spentUsd: string,
): bigint {
  const { monthlyCapUsd } = TIER_REWARDS[tier];
  if (monthlyCapUsd === null) return gross;
  const room = toRaw(monthlyCapUsd, 18) - toRaw(spentUsd, 18);
  if (room <= 0n) return 0n;
  const usd = toRaw(grossUsd, 18);
  if (usd <= room) return gross;
  return (gross * room) / usd;
}

export const isTier = (v: unknown): v is Tier => TIERS.includes(v as Tier);

/** `bps` of `raw`, rounded half up (raw is never negative here). */
const portion = (raw: bigint, bps: number) =>
  (raw * BigInt(bps) + 5_000n) / 10_000n;

/** How one merchant payment splits, in the token's smallest units. */
export interface PaymentSplit {
  /** What the payer pays. */
  gross: bigint;
  /** Polaris's fee. */
  fee: bigint;
  /** Goes to the rewards treasury. */
  rewardShare: bigint;
  /** What the merchant receives: gross minus fee and reward share. */
  net: bigint;
  /** The payer's reward. */
  reward: bigint;
  /** rewardShare − reward: positive adds to the reward pool, negative draws on it. */
  poolDelta: bigint;
}

/**
 * Splits a payment. Fees round half up and the merchant gets the remainder,
 * so net + fee + rewardShare always equals gross.
 */
export function splitPayment(
  gross: bigint,
  tier: Tier,
  /** The part earning the full rate (see boostedPart); all of it by default. */
  boosted: bigint = gross,
): PaymentSplit {
  if (gross < 0n) throw new Error("Negative amount");
  if (boosted < 0n || boosted > gross) throw new Error("Invalid boosted part");
  const fee = portion(gross, POLARIS_FEE_BPS);
  const rewardShare = portion(gross, REWARD_SHARE_BPS);
  const rates = TIER_REWARDS[tier];
  const reward =
    boosted === gross
      ? portion(gross, rates.bps)
      : portion(boosted, rates.bps) +
        portion(gross - boosted, rates.afterCapBps);
  return {
    gross,
    fee,
    rewardShare,
    net: gross - fee - rewardShare,
    reward,
    poolDelta: rewardShare - reward,
  };
}

/** The payer's reward for paying `amount` (a decimal string) at this tier. */
export function rewardFor(amount: string, decimals: number, tier: Tier) {
  return fromRaw(splitPayment(toRaw(amount, decimals), tier).reward, decimals);
}

/** Percentage text for basis points, e.g. 150 → "1.5". */
export const bpsToPercent = (bps: number) => fromRaw(BigInt(bps), 2);

/** A tier's reward rates (basis points) and monthly cap (USD). */
export function tierRewardInfo(tier: Tier) {
  const r = TIER_REWARDS[tier];
  return { rate: r.bps, after: r.afterCapBps, capUsd: r.monthlyCapUsd };
}
