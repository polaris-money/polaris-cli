import type { Currency } from "./assets";
import type { PriceInterval } from "./merchants";
import type { PublicUser } from "./users";

/**
 * pending: the first payment hasn't gone out yet (e.g. waiting for approval).
 * active: paid up, renews at `nextChargeAt`.
 * past_due: a renewal couldn't be paid; it's retried at `nextChargeAt`.
 * cancelled: won't renew; stays usable until `endsAt`.
 * ended: over (see `endReason`).
 */
export type SubscriptionStatus =
  | "pending"
  | "active"
  | "past_due"
  | "cancelled"
  | "ended";

export type SubscriptionEndReason =
  /** The first payment was rejected or failed. */
  | "incomplete"
  /** Renewals failed after every retry. */
  | "payment_failed"
  /** Cancelled by the subscriber or an account admin. */
  | "cancelled"
  /** Cancelled by the business. */
  | "merchant_cancelled"
  /** Whoever subscribed lost access to the account (removed member, revoked agent). */
  | "access_lost"
  /** The account, the business or the user's Polaris account was closed. */
  | "closed";

/** A subscription, as the paying side sees it. */
export interface Subscription {
  id: string;
  merchant: {
    id: string;
    slug: string;
    name: string;
    avatarUrl: string | null;
  };
  productId: string;
  priceId: string;
  productName: string;
  /** Locked when it started: price edits don't change it. */
  amount: string;
  currency: Currency;
  interval: PriceInterval;
  accountId: string;
  accountName: string;
  /** Who subscribed: a person or an AI agent. */
  subscriber: { kind: "user" | "agent"; name: string };
  status: SubscriptionStatus;
  endReason: SubscriptionEndReason | null;
  /** End of the paid period (null until the first payment goes out). */
  currentPeriodEnd: string | null;
  /** Next charge or retry (null when it won't renew). */
  nextChargeAt: string | null;
  /** When a cancelled subscription stops (end of the paid period). */
  endsAt: string | null;
  createdAt: string;
  /** Whether the caller can cancel it. */
  canCancel: boolean;
}

export interface SubscriptionsResponse {
  subscriptions: Subscription[];
}

/** A subscription, as the business sees it. */
export interface MerchantSubscription {
  id: string;
  /** The person paying (an agent's owner when an agent subscribed). */
  customer: PublicUser | null;
  productId: string;
  productName: string;
  amount: string;
  currency: Currency;
  interval: PriceInterval;
  status: SubscriptionStatus;
  endReason: SubscriptionEndReason | null;
  currentPeriodEnd: string | null;
  nextChargeAt: string | null;
  endsAt: string | null;
  createdAt: string;
}

export interface MerchantSubscriptionsResponse {
  subscriptions: MerchantSubscription[];
}

/** Days to wait before retrying a failed renewal: after 1 day, then 3 more. */
export const RENEWAL_RETRY_DAYS = [1, 3] as const;

/** Days before a yearly renewal that the subscriber is reminded. */
export const YEARLY_REMINDER_DAYS = 7;

const DAY_MS = 86_400_000;

/**
 * End of the `n`th period of a subscription that started at `anchor` (UTC).
 * Months count from the anchor, clamped to shorter months: a subscription
 * started on Jan 31 renews on Feb 28 (or 29), then Mar 31.
 */
export function periodEnd(
  anchor: Date,
  interval: PriceInterval,
  n: number,
): Date {
  if (interval === "week") return new Date(anchor.getTime() + n * 7 * DAY_MS);
  const months = interval === "month" ? n : n * 12;
  const y = anchor.getUTCFullYear();
  const m = anchor.getUTCMonth() + months;
  const lastDay = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(
    Date.UTC(
      y,
      m,
      Math.min(anchor.getUTCDate(), lastDay),
      anchor.getUTCHours(),
      anchor.getUTCMinutes(),
      anchor.getUTCSeconds(),
      anchor.getUTCMilliseconds(),
    ),
  );
}

/** Whether a subscription in this state can still be cancelled. */
export const isCancellable = (status: SubscriptionStatus) =>
  status === "active" || status === "past_due";
