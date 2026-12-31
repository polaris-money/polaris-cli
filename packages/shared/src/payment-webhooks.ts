import type { AssetId, Currency, NetworkId } from "./assets";

/** One attempt may take this long before it counts as failed. */
export const WEBHOOK_TIMEOUT_SECONDS = 10;

/** Minutes to wait after each failed attempt; after the last one we stop. */
export const WEBHOOK_RETRY_MINUTES = [1, 5, 30, 120, 360, 720, 1440] as const;

/** How old a signature may be before a receiver should reject it. */
export const WEBHOOK_TOLERANCE_MINUTES = 5;

/** `t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<raw body>">`, like Stripe's. */
export const WEBHOOK_SIGNATURE_HEADER = "Polaris-Signature";

export const WEBHOOK_URL_MAX = 500;

/** The outcome of the last attempt, for the settings page. */
export interface WebhookAttempt {
  ok: boolean;
  /** The HTTP status, or null when the endpoint couldn't be reached. */
  status: number | null;
  at: string;
}

/** The user's payment webhook (at most one). */
export interface PaymentWebhook {
  url: string;
  /** Signs every event; only the user and their server know it. */
  secret: string;
  lastAttempt: WebhookAttempt | null;
  createdAt: string;
}

export interface PaymentWebhookResponse {
  webhook: PaymentWebhook | null;
}

/** What Polaris posts. `webhook.test` has the same shape, with sample data. */
export interface PaymentWebhookEvent {
  /** The same on every retry: use it to handle each event once. */
  id: string;
  type: "payment.received" | "webhook.test";
  createdAt: string;
  /** False for payments on test networks, and for test events. */
  livemode: boolean;
  data: {
    paymentId: string;
    /** The account that received the money. */
    accountId: string;
    /** What the payer paid, what Polaris kept, and what arrived. */
    amount: string;
    fee: string;
    net: string;
    currency: Currency;
    asset: AssetId;
    network: NetworkId;
    txHash: string;
    payer: { username: string; displayName: string } | null;
    note: string | null;
    /** The payment request this paid. */
    requestId: string | null;
    /** Set for business payments (links, products and subscriptions). */
    sale: {
      id: string;
      linkId: string | null;
      /** The reference set on the payment link, e.g. an order number. */
      reference: string | null;
      productId: string | null;
      productName: string | null;
      subscriptionId: string | null;
    } | null;
  };
}

/** A domain with a letter-first ending, so never an IP address in any form. */
const WEBHOOK_URL_RE =
  /^https:\/\/(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z][a-z0-9-]*(?:[/?#]\S*)?$/i;

/**
 * A public HTTPS URL by name, on the default port and without a login. The
 * server also checks where the name points before every request.
 */
export const isValidWebhookUrl = (value: string): boolean =>
  value.length <= WEBHOOK_URL_MAX && WEBHOOK_URL_RE.test(value);
