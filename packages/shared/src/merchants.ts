import type { AssetId, Currency, NetworkId } from "./assets";
import { CURRENCIES } from "./assets";
import type { Tier } from "./fees";
import { amountDecimals } from "./format";
import { compareDecimals, isDecimal } from "./money";
import type { Payment, PaymentError } from "./payments";
import type { Subscription } from "./subscriptions";
import type { PublicUser } from "./users";

// ── Merchant profile ─────────────────────────────────────────────────────────

/** Merchant categories (mappable to card-network merchant category codes later). */
export const MERCHANT_CATEGORIES = [
  "software",
  "digital_goods",
  "education",
  "fashion",
  "beauty_hair",
  "health_fitness",
  "restaurants",
  "food_groceries",
  "home_furniture",
  "electronics",
  "travel_lodging",
  "transport",
  "events_tickets",
  "professional_services",
  "creative_services",
  "marketing",
  "rentals",
  "gaming",
  "memberships",
  "donations",
  "other",
] as const;
export type MerchantCategory = (typeof MERCHANT_CATEGORIES)[number];

export const isMerchantCategory = (v: unknown): v is MerchantCategory =>
  MERCHANT_CATEGORIES.includes(v as MerchantCategory);

/** "closed": the owner deleted their Polaris account. */
export type MerchantStatus = "active" | "suspended" | "banned" | "closed";

/**
 * Networks a business payment can use: ones where the business's share and
 * Polaris's fee go out in a single transaction (Tempo batch calls, Solana
 * instructions), so either both arrive or neither does.
 */
export const BUSINESS_NETWORKS: readonly NetworkId[] = ["tempo", "solana"];

/** Days after a business payment confirms before its cashback can be redeemed. */
export const REWARD_PENDING_DAYS = 7;

/** Business handle in `/m/{slug}`: 3–30 lowercase letters, digits and dashes. */
export const SLUG_RE = /^[a-z0-9](?:[a-z0-9-]{1,28})[a-z0-9]$/;
export const MERCHANT_NAME_MAX = 50;
export const MERCHANT_DESCRIPTION_MAX = 280;

/** Slugs nobody can claim. */
const RESERVED_SLUGS = new Set([
  "admin",
  "api",
  "app",
  "help",
  "polaris",
  "polaris-money",
  "polarismoney",
  "support",
  "settings",
  "official",
]);

export function normalizeSlug(value: string): string {
  return value.trim().toLowerCase();
}

export function isValidSlug(slug: string): boolean {
  return (
    SLUG_RE.test(slug) && !slug.includes("--") && !RESERVED_SLUGS.has(slug)
  );
}

/** "Café Lisboa!" → "cafe-lisboa". Not checked for availability. */
export function suggestSlug(name: string): string {
  const slug = name
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 30)
    .replace(/-+$/, "");
  return slug.length >= 3 ? slug : "";
}

/** What payers see. */
export interface MerchantPublic {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  category: MerchantCategory;
  avatarUrl: string | null;
  bannerUrl: string | null;
  /** Green checkmark. */
  verified: boolean;
}

/** What the merchant sees (GET /api/merchant). */
export interface Merchant extends MerchantPublic {
  status: MerchantStatus;
  createdAt: string;
}

/** GET /api/merchant: null until the user sets up a business. */
export interface MerchantResponse {
  merchant: Merchant | null;
}

/** POST /api/merchant (setup) and PATCH /api/merchant (edit). */
export interface MerchantInput {
  slug: string;
  name: string;
  description?: string | null;
  category: MerchantCategory;
  avatarUrl?: string | null;
  bannerUrl?: string | null;
}

export type MerchantError =
  | "invalid_slug"
  | "slug_taken"
  | "invalid_name"
  | "invalid_description"
  | "invalid_category"
  | "invalid_image";

/** Image URLs must be ones our upload route returned (Vercel Blob). */
export const isUploadedImageUrl = (url: string) =>
  /^https:\/\/[a-z0-9]+\.public\.blob\.vercel-storage\.com\/merchants\//.test(
    url,
  );

export function validateMerchantInput(
  input: Partial<MerchantInput>,
): MerchantError | null {
  if (input.slug !== undefined && !isValidSlug(normalizeSlug(input.slug))) {
    return "invalid_slug";
  }
  if (input.name !== undefined) {
    const name = input.name.trim();
    if (name.length < 1 || name.length > MERCHANT_NAME_MAX)
      return "invalid_name";
  }
  if (
    input.description &&
    input.description.trim().length > MERCHANT_DESCRIPTION_MAX
  ) {
    return "invalid_description";
  }
  if (input.category !== undefined && !isMerchantCategory(input.category)) {
    return "invalid_category";
  }
  for (const url of [input.avatarUrl, input.bannerUrl]) {
    if (url && !isUploadedImageUrl(url)) return "invalid_image";
  }
  return null;
}

// ── Catalog ──────────────────────────────────────────────────────────────────

export type PriceInterval = "week" | "month" | "year";
export const PRICE_INTERVALS: readonly PriceInterval[] = [
  "week",
  "month",
  "year",
];
/** One-off products are paid once; subscriptions renew every `interval`. */
export type ProductType = "one_off" | "subscription";

export interface Price {
  id: string;
  currency: Currency;
  /** Decimal string in the currency. */
  amount: string;
  /** Billing period for subscriptions, null for one-off. */
  interval: PriceInterval | null;
}

export interface Product {
  id: string;
  name: string;
  description: string | null;
  category: MerchantCategory;
  type: ProductType;
  prices: Price[];
  /** Archived products are hidden from the shop and can't be paid. */
  active: boolean;
  createdAt: string;
}

export interface ProductsResponse {
  products: Product[];
}

export interface ProductInput {
  name: string;
  description?: string | null;
  category: MerchantCategory;
  type: ProductType;
  /** Prices keep their `id` when edited (links point at them). */
  prices: {
    id?: string;
    currency: Currency;
    amount: string;
    interval: PriceInterval | null;
  }[];
  active?: boolean;
}

export const PRODUCT_NAME_MAX = 80;
export const PRODUCT_DESCRIPTION_MAX = 500;
export const MAX_PRICES = 6;

export type CatalogError =
  | "invalid_name"
  | "invalid_description"
  | "invalid_category"
  | "invalid_type"
  | "invalid_price"
  | "too_many_prices";

const isCurrency = (v: unknown): v is Currency =>
  CURRENCIES.includes(v as Currency);

/** A positive amount with no more decimals than the currency shows. */
export function isValidPriceAmount(amount: string, currency: Currency) {
  if (!isDecimal(amount) || compareDecimals(amount, "0") <= 0) return false;
  const fraction = amount.split(".")[1] ?? "";
  return fraction.length <= amountDecimals(currency);
}

export function validateProductInput(input: ProductInput): CatalogError | null {
  const name = input.name?.trim() ?? "";
  if (name.length < 1 || name.length > PRODUCT_NAME_MAX) return "invalid_name";
  if (
    input.description &&
    input.description.trim().length > PRODUCT_DESCRIPTION_MAX
  ) {
    return "invalid_description";
  }
  if (!isMerchantCategory(input.category)) return "invalid_category";
  if (input.type !== "one_off" && input.type !== "subscription") {
    return "invalid_type";
  }
  if (!Array.isArray(input.prices) || input.prices.length === 0) {
    return "invalid_price";
  }
  if (input.prices.length > MAX_PRICES) return "too_many_prices";
  for (const p of input.prices) {
    if (!isCurrency(p.currency) || !isValidPriceAmount(p.amount, p.currency)) {
      return "invalid_price";
    }
    const recurring = input.type === "subscription";
    if (recurring !== (p.interval !== null)) return "invalid_price";
    if (p.interval !== null && !PRICE_INTERVALS.includes(p.interval)) {
      return "invalid_price";
    }
  }
  return null;
}

// ── Payment links ────────────────────────────────────────────────────────────

/** open: the payer enters the amount; amount: fixed; product: a catalog price. */
export type PaymentLinkKind = "open" | "amount" | "product";
export type PaymentLinkStatus = "active" | "disabled" | "used";

export interface PaymentLink {
  id: string;
  kind: PaymentLinkKind;
  /** Fixed amount links. */
  amount: string | null;
  /** Fixed amount links; for open links, an optional currency. */
  currency: Currency | null;
  productId: string | null;
  priceId: string | null;
  /** Shown to the payer and in sales (order number, table, invoice…). */
  reference: string | null;
  singleUse: boolean;
  expiresAt: string | null;
  /** Where the payer goes after paying. */
  redirectUrl: string | null;
  status: PaymentLinkStatus;
  payCount: number;
  createdAt: string;
}

export interface PaymentLinksResponse {
  links: PaymentLink[];
}

export interface PaymentLinkInput {
  kind: PaymentLinkKind;
  amount?: string | null;
  currency?: Currency | null;
  productId?: string | null;
  priceId?: string | null;
  reference?: string | null;
  singleUse?: boolean;
  expiresAt?: string | null;
  redirectUrl?: string | null;
}

export const REFERENCE_MAX = 80;

export type LinkError =
  | "invalid_kind"
  | "invalid_amount"
  | "invalid_currency"
  | "invalid_product"
  | "invalid_reference"
  | "invalid_expiry"
  | "invalid_redirect";

export function validateLinkInput(
  input: PaymentLinkInput,
  now = new Date(),
): LinkError | null {
  if (!["open", "amount", "product"].includes(input.kind))
    return "invalid_kind";
  if (input.kind === "amount") {
    if (!isCurrency(input.currency)) return "invalid_currency";
    if (!input.amount || !isValidPriceAmount(input.amount, input.currency)) {
      return "invalid_amount";
    }
  }
  if (input.kind === "open" && input.currency && !isCurrency(input.currency)) {
    return "invalid_currency";
  }
  if (input.kind === "product" && (!input.productId || !input.priceId)) {
    return "invalid_product";
  }
  if (input.reference && input.reference.trim().length > REFERENCE_MAX) {
    return "invalid_reference";
  }
  if (input.expiresAt) {
    const at = Date.parse(input.expiresAt);
    if (Number.isNaN(at) || at <= now.getTime()) return "invalid_expiry";
  }
  if (input.redirectUrl && !/^https:\/\/[^\s]+$/i.test(input.redirectUrl)) {
    return "invalid_redirect";
  }
  return null;
}

/** Path of a stored payment link. */
export const linkPath = (id: string) => `/l/${id}`;
/** Path of a merchant's shop page. */
export const merchantPath = (slug: string) => `/m/${slug}`;

/**
 * A business as someone types or pastes it: a handle ("acme", "@acme"), its
 * shop URL (".../m/acme") or a payment link (".../l/<id>"). Null when it's
 * none of these.
 */
export function parseShopReference(
  value: string,
): { merchant: string } | { linkId: string } | null {
  const v = value.trim();
  if (!v) return null;
  const url = /^(?:https?:\/\/)?[^/\s]+\.[^/\s]+(\/[^\s]*)$/i.exec(v);
  const path = url?.[1] ?? (v.startsWith("/") ? v : null);
  if (path) {
    const parts = path.split(/[?#]/)[0].split("/").filter(Boolean);
    const i = parts.findIndex((p) => p === "l" || p === "m");
    const id = i >= 0 ? parts[i + 1] : undefined;
    if (!id) return null;
    if (parts[i] === "l") return { linkId: decodeURIComponent(id) };
    const slug = normalizeSlug(decodeURIComponent(id));
    return SLUG_RE.test(slug) ? { merchant: slug } : null;
  }
  const slug = normalizeSlug(v.replace(/^@/, ""));
  return SLUG_RE.test(slug) ? { merchant: slug } : null;
}

// ── Checkout ─────────────────────────────────────────────────────────────────

/** What is being paid: a stored link, a catalog price, or an open amount. */
export type CheckoutTarget =
  | { linkId: string }
  | { merchant: string; productId: string; priceId: string };

/** Why a checkout can't be paid. */
export type CheckoutUnavailable =
  | "expired"
  | "used"
  | "disabled"
  | "merchant_unavailable"
  | "not_found";

/** GET /api/checkout: what the payer is asked to pay (works signed out). */
export interface Checkout {
  merchant: MerchantPublic;
  linkId: string | null;
  product: { id: string; name: string; description: string | null } | null;
  priceId: string | null;
  /** Null for open links: the payer enters it. */
  amount: string | null;
  /** Null for open links without a currency: any of the payer's currencies. */
  currency: Currency | null;
  /** Set for subscriptions: how often it renews. */
  interval: PriceInterval | null;
  reference: string | null;
  redirectUrl: string | null;
  /** Null when payable. */
  unavailable: CheckoutUnavailable | null;
}

/** POST /api/checkout/quote and /api/checkout/pay. */
export interface CheckoutRequest {
  target: CheckoutTarget;
  accountId: string;
  /** Open links only: decimal string in the account currency. */
  amount?: string;
}

export type CheckoutError =
  | PaymentError
  | CheckoutUnavailable
  | "business_network"
  /** Subscriptions renew with Polaris's key: the account needs automatic payments. */
  | "delegation_off"
  /** Agent accounts don't subscribe (renewals would need the agent online). */
  | "agent_account"
  | "currency_mismatch"
  | "not_ready";

/** What paying would do, for the review step. */
export interface CheckoutQuote {
  accountId: string;
  currency: Currency;
  amount: string;
  asset: AssetId;
  network: NetworkId;
  tier: Tier;
  /** The reward, in the currency (at the account owner's tier). */
  reward: string;
  /**
   * Who gets the reward when it isn't the payer: cashback on payments from a
   * team account goes to the account's owner (their name). Null: the payer.
   */
  rewardTo: string | null;
  /**
   * Whether the tier's monthly cap lowers this reward: "partial" when the
   * payment crosses it, "full" when it was already reached.
   */
  rewardCapped: "none" | "partial" | "full";
  needsApproval: boolean;
  maxSendable: string;
  /** Subscriptions: how often it renews (null for one-off payments). */
  interval: PriceInterval | null;
  /**
   * Subscriptions: when the first renewal would be charged if paid now
   * (the period starts once the payment goes out).
   */
  renewsAt: string | null;
  error: CheckoutError | null;
}

export interface CheckoutResult {
  payment: Payment;
  merchantPaymentId: string;
  reward: string;
  /** The account owner's name when the reward goes to them (team accounts). */
  rewardTo: string | null;
  redirectUrl: string | null;
  /** Set when a subscription was started (pending until the payment goes out). */
  subscription: Subscription | null;
}

// ── Sales, balances and payouts (merchant view) ─────────────────────────────

/**
 * awaiting_payment → paid (sent straight to the business) → confirmed (on
 * chain), or failed. "held" and "released" are sales from before direct
 * payments, when Polaris held them and paid them out later.
 */
export type MerchantPaymentStatus =
  | "awaiting_payment"
  | "paid"
  | "confirmed"
  | "held"
  | "released"
  | "failed";

export interface MerchantSale {
  id: string;
  payer: PublicUser | null;
  linkId: string | null;
  reference: string | null;
  productName: string | null;
  currency: Currency;
  asset: AssetId;
  network: NetworkId;
  /** What the payer paid. */
  gross: string;
  /** Fees (1.99%). */
  fees: string;
  /** What the merchant gets. */
  net: string;
  status: MerchantPaymentStatus;
  holdUntil: string | null;
  releasedAt: string | null;
  createdAt: string;
}

export interface MerchantSalesResponse {
  sales: MerchantSale[];
  nextCursor: string | null;
}

export interface MerchantBalance {
  currency: Currency;
  /** Older sales still waiting out their hold. */
  held: string;
  /** Older sales past the hold, paid out with the next payout. */
  releasing: string;
  /** Received in the business's account so far (direct sales and payouts). */
  paidOut: string;
}

export interface MerchantPayout {
  id: string;
  currency: Currency;
  asset: AssetId;
  network: NetworkId;
  amount: string;
  count: number;
  txHash: string | null;
  explorerUrl: string | null;
  status: "sending" | "sent" | "failed";
  createdAt: string;
}

/** GET /api/merchant/balances */
export interface MerchantBalancesResponse {
  balances: MerchantBalance[];
  payouts: MerchantPayout[];
}

// ── Rewards (payer view) ─────────────────────────────────────────────────────

/** A currency's rewards can be redeemed once they're worth this much. */
export const REWARD_REDEEM_MIN_USD = "10";

export interface RewardBalance {
  currency: Currency;
  /** Earned on recent payments, redeemable a few days after they confirm. */
  pending: string;
  available: string;
  /** What's available, in USD (decides whether it can be redeemed). */
  availableUsd: string;
  /** Redeemed and on its way to the user's account. */
  redeeming: string;
}

/** Whether a balance is worth enough to redeem. */
export const canRedeemReward = (b: RewardBalance): boolean =>
  compareDecimals(b.available, "0") > 0 &&
  compareDecimals(b.availableUsd, REWARD_REDEEM_MIN_USD) >= 0;

/** Rewards sent (or being sent) from Polaris to one of the user's accounts. */
export interface RewardRedemption {
  id: string;
  currency: Currency;
  amount: string;
  /** Processing: waiting to be sent (or for the rewards treasury to be topped up). */
  status: "processing" | "sent" | "cancelled";
  account: { id: string; name: string };
  explorerUrl: string | null;
  createdAt: string;
}

/** POST /api/rewards/redeem: all of a currency's available rewards. */
export interface RedeemRewardsRequest {
  currency: Currency;
  accountId: string;
}

export interface RewardEntry {
  id: string;
  currency: Currency;
  amount: string;
  status: "pending" | "available" | "reversed";
  /** Cashback from a payment, or a reward for referring a friend. */
  kind: "cashback" | "referral";
  merchant: { name: string; slug: string } | null;
  createdAt: string;
}

/** GET /api/rewards */
export interface RewardsResponse {
  tier: Tier;
  /** Business payments this calendar month (UTC), in USD; counts toward the tier's cap. */
  monthSpendUsd: string;
  balances: RewardBalance[];
  entries: RewardEntry[];
  /** Latest redemptions, newest first. */
  redemptions: RewardRedemption[];
}
