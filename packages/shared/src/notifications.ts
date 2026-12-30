import type { Currency } from "./assets";
import type { Tier } from "./fees";
import type { PublicUser } from "./users";

export type NotificationType =
  | "request_received"
  | "request_paid"
  | "request_declined"
  | "payment_received"
  | "message"
  /** A customer paid the user's business. */
  | "merchant_sale"
  /** Held sales were paid out to the user's account. */
  | "merchant_payout"
  /** The user earned a reward paying a business. */
  | "reward_earned"
  /** The user's payment went out (to a person, business or address). */
  | "payment_sent"
  /** A membership purchase went through. */
  | "membership_active"
  /** A membership ends soon (30, 7 and 1 days before). */
  | "membership_expiring"
  /** A membership ended; the user is back on Standard. */
  | "membership_expired"
  /** A membership renews automatically on `date` (`amount`). */
  | "membership_renews_soon"
  /** A renewal couldn't be paid; tried again on `date`. */
  | "membership_renewal_failed"
  /** Renewals couldn't be paid: the membership ends on `date`. */
  | "membership_not_renewed"
  /** The user's subscription to a business started (first payment went out). */
  | "subscription_started"
  /** A yearly subscription renews soon (`date`). */
  | "subscription_renews_soon"
  /** A renewal couldn't be paid; retried on `date`. */
  | "subscription_renewal_failed"
  /** Renewals kept failing: the subscription ended. */
  | "subscription_ended"
  /**
   * The subscription won't renew: the business cancelled it (ended now), or
   * whoever subscribed lost access to the account (usable until `date`).
   */
  | "subscription_cancelled"
  /** Someone subscribed to the user's business (`text`: the product). */
  | "merchant_subscriber"
  /** A subscription to the user's business ended (`text`: the product). */
  | "merchant_subscription_ended"
  /** A friend signed up with the user's referral link or code (`actor`). */
  | "referral_signed_up"
  /** The user earned a referral reward (`amount`) thanks to `actor`. */
  | "referral_reward"
  /** Redeemed rewards (`amount`) arrived in the user's account (`text`). */
  | "rewards_redeemed"
  /** An AI agent (`text`: its name) asked for a virtual card. */
  | "card_requested"
  /** An emailed document (`text`: its sender) matched a transaction. */
  | "document_matched";

/** Notification types that are also emailed. */
export const EMAILED_NOTIFICATIONS: readonly NotificationType[] = [
  "payment_sent",
  "payment_received",
  "merchant_sale",
  "merchant_payout",
  "membership_active",
  "membership_expiring",
  "membership_expired",
  "membership_renews_soon",
  "membership_renewal_failed",
  "membership_not_renewed",
  "subscription_started",
  "subscription_renews_soon",
  "subscription_renewal_failed",
  "subscription_ended",
  "subscription_cancelled",
  "merchant_subscriber",
  "merchant_subscription_ended",
  "referral_reward",
  "rewards_redeemed",
  "document_matched",
];

export interface AppNotification {
  id: string;
  type: NotificationType;
  /** Who did it (requested, paid, sent, wrote). */
  actor: PublicUser | null;
  requestId: string | null;
  /** The document (document_matched). */
  documentId: string | null;
  amount: string | null;
  currency: Currency | null;
  /**
   * Message text (for "message"), the business name (merchant types), or who
   * was paid when it isn't a Polaris user (payment_sent).
   */
  text: string | null;
  /** Membership tier (membership types). */
  tier: Tier | null;
  /** Membership end date (membership types). */
  date: string | null;
  read: boolean;
  createdAt: string;
}

export interface NotificationsResponse {
  notifications: AppNotification[];
  nextCursor: string | null;
}

export interface UnreadCountResponse {
  count: number;
}

/**
 * Where a notification opens in the app (expo-router path): the same for a
 * tapped push and a tapped row in the bell.
 */
export function notificationAppPath(n: {
  type: NotificationType;
  actorUsername?: string | null;
  documentId?: string | null;
}): string {
  const { type } = n;
  if (n.documentId) return `/documents/${n.documentId}`;
  if (type.startsWith("referral_")) return "/referrals";
  if (type === "merchant_sale" || type === "merchant_payout") {
    return "/business";
  }
  if (
    type === "merchant_subscriber" ||
    type === "merchant_subscription_ended"
  ) {
    return "/business/subscribers";
  }
  if (type.startsWith("subscription_")) return "/subscriptions";
  if (type === "reward_earned" || type === "rewards_redeemed") {
    return "/profile";
  }
  if (type.startsWith("membership_")) return "/membership";
  if (type === "card_requested") return "/cards";
  if (n.actorUsername) return `/payments/@${n.actorUsername}`;
  return "/notifications";
}

/** POST /api/push-tokens: this device's Expo push token. */
export interface RegisterPushTokenRequest {
  token: string;
  platform: "ios" | "android";
}

/** What a push carries for the app (to open the right screen). */
export interface PushData {
  notificationId: string;
  type: NotificationType;
  path: string;
}
