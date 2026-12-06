import type { PaidTier } from "./memberships";
import { compareDecimals } from "./money";
import type { PublicUser } from "./users";

/**
 * Refer friends: whoever signs up with someone's link or code is their
 * referral. The referrer earns rewards (USD, into their rewards balance) as
 * the friend pays businesses and buys a membership, up to REFERRAL_MAX_USD
 * per friend; the friend gets a discount on their first membership.
 */

/** Rewards for the friend's business payments: cumulative totals per step. */
export const REFERRAL_SPEND_MILESTONES: readonly {
  spendUsd: number;
  totalUsd: number;
}[] = [
  { spendUsd: 500, totalUsd: 10 },
  { spendUsd: 2000, totalUsd: 50 },
];

/** Reward when the friend buys a membership (an upgrade pays the difference). */
export const REFERRAL_MEMBERSHIP_REWARDS: Record<PaidTier, number> = {
  gold: 25,
  platinum: 100,
  black: 950,
};

/** The most one friend can earn the referrer. */
export const REFERRAL_MAX_USD = 1000;

/** The friend's discount on their first membership (basis points). */
export const REFERRAL_FRIEND_DISCOUNT_BPS = 1000;

/** How long after signing up a code can still be entered by hand. */
export const REFERRAL_CLAIM_DAYS = 30;

/** Code characters: no 0/O or 1/I, so codes survive being read out loud. */
export const REFERRAL_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const REFERRAL_CODE_LENGTH = 8;
export const REFERRAL_CODE_RE = /^[A-HJ-NP-Z2-9]{8}$/;

/** "abcd-2345 " → "ABCD2345" (codes are typed with spaces, dashes, lowercase). */
export const normalizeReferralCode = (value: string) =>
  value.toUpperCase().replace(/[\s-]/g, "");

export const isReferralCode = (value: string) =>
  REFERRAL_CODE_RE.test(normalizeReferralCode(value));

/** What a referral has earned so far, by source (USD). */
export interface ReferralEarned {
  spendUsd: number;
  membershipUsd: number;
}

const room = (earned: ReferralEarned) =>
  Math.max(0, REFERRAL_MAX_USD - earned.spendUsd - earned.membershipUsd);

/**
 * The spend reward now due: the highest milestone the friend's total
 * business spend (USD, decimal string) has reached, minus what was paid.
 */
export function spendRewardDue(
  totalSpendUsd: string,
  earned: ReferralEarned,
): number {
  let target = 0;
  for (const m of REFERRAL_SPEND_MILESTONES) {
    if (compareDecimals(totalSpendUsd, String(m.spendUsd)) >= 0) {
      target = Math.max(target, m.totalUsd);
    }
  }
  return Math.min(Math.max(0, target - earned.spendUsd), room(earned));
}

/** The membership reward now due when the friend buys `tier`. */
export function membershipRewardDue(
  tier: PaidTier,
  earned: ReferralEarned,
): number {
  const target = REFERRAL_MEMBERSHIP_REWARDS[tier];
  return Math.min(Math.max(0, target - earned.membershipUsd), room(earned));
}

/** GET /api/referrals */
export interface ReferralsResponse {
  code: string;
  /** The link to share (opens the sign-up page with the code). */
  link: string;
  /** Friends who signed up through the user. */
  signups: number;
  /** Rewards earned from referrals, in USD. */
  rewardsUsd: string;
  /** Whether the user can still enter someone else's code. */
  canClaim: boolean;
  /** Who referred the user, if anyone. */
  referredBy: PublicUser | null;
}

/** POST /api/referrals/claim */
export interface ClaimReferralRequest {
  code: string;
}

/** GET /api/referrals/[code]: who a code belongs to (the landing page). */
export interface ReferralPreview {
  code: string;
  referrer: PublicUser;
}

export type ReferralError =
  | "invalid_code"
  | "own_code"
  | "already_referred"
  | "claim_expired"
  | "mode_mismatch";
