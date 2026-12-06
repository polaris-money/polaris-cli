import type { ApprovalPolicy } from "./accounts";
import type { AssetId, Currency, NetworkId } from "./assets";
import type { Tier } from "./fees";
import { compareDecimals, fromRaw, toRaw } from "./money";
import type { Payment, PaymentError } from "./payments";

/**
 * Paid memberships: a yearly fee (USD) for a higher reward tier, valid for
 * 12 months from purchase and paid from a Polaris account to Polaris.
 */
export const PAID_TIERS = ["gold", "platinum", "black"] as const;
export type PaidTier = (typeof PAID_TIERS)[number];

export const MEMBERSHIP_PRICES_USD: Record<PaidTier, string> = {
  gold: "49",
  platinum: "299",
  black: "2499",
};

export const MEMBERSHIP_MONTHS = 12;

/**
 * Memberships renew automatically (until turned off) from the account that
 * paid. The first charge is tried this many days before the term ends, then
 * once a day: every try happens while the membership is still active.
 */
export const MEMBERSHIP_RENEWAL_DAYS = 3;
/** A "renews soon" reminder goes out this many days before. */
export const MEMBERSHIP_RENEWAL_REMINDER_DAYS = 7;

export const isPaidTier = (v: unknown): v is PaidTier =>
  PAID_TIERS.includes(v as PaidTier);

/** Higher tiers rank above lower ones (base = 0). */
export const tierRank = (tier: Tier) =>
  tier === "base" ? 0 : PAID_TIERS.indexOf(tier as PaidTier) + 1;

/** When a 12-month membership bought at `start` ends. */
export function membershipEnd(start: Date): Date {
  const end = new Date(start);
  end.setUTCMonth(end.getUTCMonth() + MEMBERSHIP_MONTHS);
  return end;
}

/**
 * What switching to a higher tier costs: its price, less a discount (basis
 * points, e.g. a referred friend's first membership), minus the unused part
 * of the current membership (by time left, in cents, rounded down).
 */
export function upgradeQuote(
  to: PaidTier,
  current: { tier: Tier; startsAt: Date; expiresAt: Date } | null,
  now: Date = new Date(),
  discountBps = 0,
): {
  priceUsd: string;
  discountUsd: string;
  creditUsd: string;
  amountUsd: string;
} {
  const list = toRaw(MEMBERSHIP_PRICES_USD[to], 2);
  const discount = (list * BigInt(discountBps)) / 10_000n;
  const price = list - discount;
  let credit = 0n;
  if (current && isPaidTier(current.tier) && current.tier !== to) {
    const total = current.expiresAt.getTime() - current.startsAt.getTime();
    const left = current.expiresAt.getTime() - now.getTime();
    if (total > 0 && left > 0) {
      credit =
        (toRaw(MEMBERSHIP_PRICES_USD[current.tier], 2) * BigInt(left)) /
        BigInt(total);
    }
  }
  if (credit > price) credit = price;
  return {
    priceUsd: fromRaw(list, 2),
    discountUsd: fromRaw(discount, 2),
    creditUsd: fromRaw(credit, 2),
    amountUsd: fromRaw(price - credit, 2),
  };
}

export type MembershipError =
  | PaymentError
  | "currency_mismatch"
  | "downgrade"
  | "membership_pending"
  | "not_ready";

export interface MembershipPlan {
  tier: PaidTier;
  priceUsd: string;
  /** A referred friend's discount on their first membership. */
  discountUsd: string;
  /** Unused value of the current membership, taken off the price. */
  creditUsd: string;
  /** What buying it now costs (0 when not purchasable). */
  amountUsd: string;
  /** "current": renew (adds 12 months); "upgrade"; "lower": not offered. */
  kind: "current" | "upgrade" | "lower";
}

export interface MembershipResponse {
  tier: Tier;
  /** Null for base, or a tier granted without an end date. */
  expiresAt: string | null;
  /** Renews automatically when the term ends (from `renewalAccountId`). */
  autoRenew: boolean;
  /** The account renewals are paid from. */
  renewalAccountId: string | null;
  /** A purchase waiting for its payment (e.g. an approval). */
  pending: { tier: PaidTier; paymentId: string | null } | null;
  plans: MembershipPlan[];
}

export interface MembershipQuoteRequest {
  tier: PaidTier;
  accountId: string;
}

export interface MembershipQuote {
  tier: PaidTier;
  accountId: string;
  currency: Currency;
  amount: string;
  discountUsd: string;
  creditUsd: string;
  asset: AssetId;
  network: NetworkId;
  needsApproval: boolean;
  maxSendable: string;
  error: MembershipError | null;
  /** When the membership would end if bought now. */
  expiresAt: string;
}

/** POST /api/membership/auto-renew */
export interface MembershipAutoRenewRequest {
  autoRenew: boolean;
}

export interface MembershipPurchaseResult {
  payment: Payment;
  purchaseId: string;
}

/** Business limits by tier ("null" = unlimited). */
export interface PlanLimits {
  /** Accounts the user owns that have other people in them. */
  teamAccounts: number | null;
  /** People per team account, the owner included (invites count). */
  teamMembers: number | null;
  /** Approvals an approval rule can require. */
  maxApprovals: number | null;
  /** Whether a rule can name its approvers (otherwise: by role). */
  namedApprovers: boolean;
  /** AI agents the user can connect. */
  agents: number | null;
  /** Active products in the user's business catalog. */
  products: number | null;
  /** Active payment links of the user's business. */
  paymentLinks: number | null;
  /** Open virtual cards (not canceled) the user holds. */
  cards: number | null;
}

/**
 * What each membership tier allows. A team account's limits come from its
 * owner's tier (members don't need a membership); agents from the tier of
 * the person who connects them; products and links from the business owner.
 */
export const PLAN_LIMITS: Record<Tier, PlanLimits> = {
  base: {
    teamAccounts: 1,
    teamMembers: 3,
    maxApprovals: 1,
    namedApprovers: false,
    agents: 1,
    products: 10,
    paymentLinks: 10,
    cards: 2,
  },
  gold: {
    teamAccounts: 3,
    teamMembers: 10,
    maxApprovals: 1,
    namedApprovers: false,
    agents: 3,
    products: 50,
    paymentLinks: 50,
    cards: 10,
  },
  platinum: {
    teamAccounts: 10,
    teamMembers: 25,
    maxApprovals: 3,
    namedApprovers: true,
    agents: 10,
    products: null,
    paymentLinks: null,
    cards: 50,
  },
  black: {
    teamAccounts: null,
    teamMembers: null,
    maxApprovals: null,
    namedApprovers: true,
    agents: null,
    products: null,
    paymentLinks: null,
    cards: null,
  },
};

/** Whether one more fits: `count` existing, `limit` allowed (null = no limit). */
export const roomFor = (count: number, limit: number | null) =>
  limit === null || count < limit;

/** Error codes when a tier's limit is reached (clients link to the plans). */
export type PlanLimitError =
  | "plan_team_accounts"
  | "plan_team_members"
  | "plan_approvals"
  | "plan_named_approvers"
  | "plan_agents"
  | "plan_products"
  | "plan_links"
  | "plan_cards";

export const PLAN_LIMIT_ERRORS: readonly PlanLimitError[] = [
  "plan_team_accounts",
  "plan_team_members",
  "plan_approvals",
  "plan_named_approvers",
  "plan_agents",
  "plan_products",
  "plan_links",
  "plan_cards",
];

/**
 * Whether an approval rule fits the owner's tier. A rule set before a
 * downgrade can still be made stricter (more approvals, a lower threshold)
 * or removed; anything else must fit.
 */
export function approvalRuleError(
  policy: ApprovalPolicy,
  limits: PlanLimits,
  current: ApprovalPolicy | null,
): PlanLimitError | null {
  const stricter =
    current !== null &&
    policy.requiredApprovals >= current.requiredApprovals &&
    compareDecimals(policy.minAmount, current.minAmount) <= 0 &&
    policy.approvers.type === current.approvers.type;
  const tooMany =
    limits.maxApprovals !== null &&
    policy.requiredApprovals > limits.maxApprovals &&
    !(stricter && current && current.requiredApprovals > limits.maxApprovals);
  if (tooMany) return "plan_approvals";
  const named =
    policy.approvers.type === "users" &&
    !limits.namedApprovers &&
    !(stricter && current?.approvers.type === "users");
  return named ? "plan_named_approvers" : null;
}

/** A plan comparison line: a Membership message key and its values. */
export interface PlanLine {
  key:
    | "benefit_team"
    | "benefit_team_unlimited"
    | "benefit_approvals_one"
    | "benefit_approvals_many"
    | "benefit_approvals_unlimited"
    | "benefit_agents"
    | "benefit_agents_unlimited"
    | "benefit_catalog"
    | "benefit_catalog_unlimited"
    | "benefit_cards"
    | "benefit_cards_unlimited";
  values?: Record<string, number>;
}

/** The business lines of a tier's card (team, approvals, agents, catalog, cards). */
export function planLines(tier: Tier): PlanLine[] {
  const l = PLAN_LIMITS[tier];
  return [
    l.teamAccounts === null || l.teamMembers === null
      ? { key: "benefit_team_unlimited" }
      : {
          key: "benefit_team",
          values: { accounts: l.teamAccounts, people: l.teamMembers },
        },
    l.maxApprovals === null
      ? { key: "benefit_approvals_unlimited" }
      : l.maxApprovals > 1
        ? { key: "benefit_approvals_many", values: { count: l.maxApprovals } }
        : { key: "benefit_approvals_one" },
    l.agents === null
      ? { key: "benefit_agents_unlimited" }
      : { key: "benefit_agents", values: { count: l.agents } },
    l.products === null
      ? { key: "benefit_catalog_unlimited" }
      : { key: "benefit_catalog", values: { count: l.products } },
    l.cards === null
      ? { key: "benefit_cards_unlimited" }
      : { key: "benefit_cards", values: { count: l.cards } },
  ];
}
