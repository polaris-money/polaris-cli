import { isAddress } from "viem";
import {
  type ApprovalPolicy,
  isAgentPrincipal,
  type Limit,
  type Role,
  roleAtLeast,
  type Transaction,
} from "./accounts";
import {
  ASSET_IDS,
  type AssetId,
  type Currency,
  getNetwork,
  NETWORK_IDS,
  type NetworkId,
  type NetworkInfo,
  type NetworkMode,
  type TokenDeployment,
  tokensForCurrency,
} from "./assets";
import type { Attachment } from "./attachments";
import { addDecimals, compareDecimals, isDecimal, toRaw } from "./money";
import type { PublicUser } from "./users";

export const PAYMENT_STATUSES = [
  "pending_approval",
  /** The owner's own payment, waiting for their signature (see signing). */
  "awaiting_signature",
  "sending",
  "sent",
  "failed",
  "rejected",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export interface Initiator {
  kind: "user" | "agent";
  /** User ID, or the agent ID for agents. */
  id: string;
  name: string;
}

export interface CreatePaymentRequest {
  /** Recipient address on the chosen network. */
  recipient: string;
  /** Decimal string in units of the asset, e.g. "12.50". */
  amount: string;
  asset: AssetId;
  network: NetworkId;
}

/** Who a payment goes to: a Polaris user, or an external address on one network. */
export type SendTarget =
  /** `accountId`: one of your own accounts (top up or empty an agent account). */
  | { type: "user"; userId: string; accountId?: string }
  | { type: "address"; address: string; network: NetworkId };

/** Body of POST /api/accounts/{id}/payments/quote. `amount` is in the account currency. */
export interface QuoteRequest {
  to: SendTarget;
  amount: string;
  /** Paying a payment request: pays into the requester's chosen account. */
  requestId?: string;
}

export const NOTE_MAX = 140;

/** Body of POST /api/accounts/{id}/send. */
export interface SendRequest extends QuoteRequest {
  note?: string;
}

export type Recipient =
  | { kind: "user"; user: PublicUser }
  | { kind: "address"; address: string; network: NetworkId };

/** What a send would do, shown on the review screen before sending. */
export interface Quote {
  accountId: string;
  currency: Currency;
  recipient: Recipient;
  amount: string;
  /** The token and network the payment would use (picked from balances). */
  asset: AssetId;
  network: NetworkId;
  /** Network fees are sponsored, so always "0". */
  fee: "0";
  total: string;
  recipientGets: string;
  needsApproval: boolean;
  /** The most this account can send in one payment (on a single network). */
  maxSendable: string;
  /** Why this amount can't be sent (balance or limits), or null. */
  error: Extract<
    PaymentError,
    "insufficient_funds" | "limit_exceeded" | "monthly_limit_exceeded"
  > | null;
}

export interface Payment {
  id: string;
  accountId: string;
  accountName: string;
  currency: Currency;
  initiatedBy: Initiator;
  asset: AssetId;
  network: NetworkId;
  recipient: string;
  /** Set when the recipient is a Polaris user. */
  recipientUser: PublicUser | null;
  amount: string;
  note: string | null;
  status: PaymentStatus;
  /** User IDs that approved, when the account's approval rule applied. */
  approvals: string[];
  requiredApprovals: number;
  /** Amount above which the account's approval rule applied (when it did). */
  approvalThreshold: string | null;
  /** What happened, oldest first: requested, approvals, sent, failed... */
  history: PaymentEvent[];
  /** Members who can still approve it (pending payments only). */
  waitingFor: string[];
  /** Whether the caller can approve or reject it now (set per request). */
  canApprove: boolean;
  txHash: string | null;
  explorerUrl: string | null;
  error: string | null;
  createdAt: string;
  /**
   * Set while the payment waits for its owner's signature (to the owner
   * only): what to sign, then POST the signatures to
   * /api/payments/{id}/submit. Polaris can't send it without them.
   */
  signing?: PaymentSigning | null;
}

/** What the owner signs to send their own payment. */
export interface PaymentSigning {
  /** Base64 request payloads, each signed with the user's authorization key. */
  payloads: string[];
  /** After this the payment can't be sent any more (fails as expired). */
  expiresAt: string;
}

/** POST /api/payments/{id}/submit */
export interface SubmitPaymentRequest {
  signatures: string[];
}

export type PaymentEventType =
  | "requested"
  | "approved"
  | "rejected"
  | "sent"
  | "confirmed"
  | "failed";

/** One step in a payment's history. */
export interface PaymentEvent {
  type: PaymentEventType;
  /** Who did it (null for steps taken by the network). */
  actor: { kind: "user" | "agent"; name: string } | null;
  /** When; null for approvals recorded before times were kept. */
  at: string | null;
  /** Approvals so far, after an approval. */
  approvals?: number;
}

/** A payment with where it sits in its account's history. */
export interface PaymentsPage {
  payments: Payment[];
  nextCursor: string | null;
}

/** A transaction and, when it was sent through Polaris, its payment. */
export interface TransactionDetail {
  transaction: Transaction;
  /** Only for the sending account's members (never the recipient). */
  payment: Payment | null;
  /** Receipts and invoices, for this account's members only. */
  attachments: Attachment[];
  /** Whether the caller can attach files (viewers can't). */
  canAttach: boolean;
}

/** The transaction ID of a payment on the sending account. */
export const paymentTransactionId = (paymentId: string) =>
  `payment_${paymentId}`;

export interface PaymentsResponse {
  payments: Payment[];
}

/** Error codes returned by the payments API (and shown by the CLI / MCP tools). */
export type PaymentError =
  | "invalid_amount"
  | "too_many_decimals"
  | "unsupported_asset"
  | "invalid_recipient"
  | "forbidden"
  | "limit_exceeded"
  | "monthly_limit_exceeded"
  | "insufficient_funds"
  | "approval_not_allowed"
  | "already_approved"
  | "not_pending"
  | "self"
  | "recipient_no_account"
  | "invalid_note"
  | "not_found"
  /** The paying profile is frozen (or banned) by Polaris. */
  | "account_frozen"
  | "account_banned"
  /** Test and live profiles can't pay or join each other. */
  | "mode_mismatch"
  /** The payment wasn't signed in time; start it again. */
  | "signature_expired"
  /**
   * Paying on the owner's behalf (members, agents, renewals, approvals)
   * needs automatic payments on for the account.
   */
  | "delegation_off";

const BASE58_RE = /^[1-9A-HJ-NP-Za-km-z]+$/;
const BASE58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

/** Byte length of a base58 string (Solana addresses are 32 bytes). */
function base58Length(value: string): number {
  let n = 0n;
  for (const ch of value) n = n * 58n + BigInt(BASE58.indexOf(ch));
  let bytes = 0;
  while (n > 0n) {
    n >>= 8n;
    bytes++;
  }
  const leadingZeros = value.match(/^1*/)?.[0].length ?? 0;
  return bytes + leadingZeros;
}

export function isValidRecipient(network: NetworkInfo, value: string): boolean {
  if (network.family === "evm") {
    return (
      isAddress(value, { strict: false }) && !/^0x0{40}$/i.test(value) // the zero address burns funds
    );
  }
  return (
    value.length >= 32 &&
    value.length <= 44 &&
    BASE58_RE.test(value) &&
    base58Length(value) === 32
  );
}

/** Whether text is an EVM or Solana address (any network of that family). */
export function addressFamily(value: string): "evm" | "solana" | null {
  const text = value.trim();
  if (text.startsWith("0x")) {
    return isAddress(text, { strict: false }) && !/^0x0{40}$/i.test(text)
      ? "evm"
      : null;
  }
  return text.length >= 32 &&
    text.length <= 44 &&
    BASE58_RE.test(text) &&
    base58Length(text) === 32
    ? "solana"
    : null;
}

export const isAssetId = (v: unknown): v is AssetId =>
  ASSET_IDS.includes(v as AssetId);
export const isNetworkId = (v: unknown): v is NetworkId =>
  NETWORK_IDS.includes(v as NetworkId);

/**
 * Checks a payment request against the account's currency and network mode.
 * Account assets all share the account currency, so amounts compare directly
 * against limits (also in the account currency).
 */
export function validatePayment(
  mode: NetworkMode,
  currency: Currency,
  req: CreatePaymentRequest,
):
  | { ok: true; token: TokenDeployment; network: NetworkInfo; raw: bigint }
  | { ok: false; error: PaymentError } {
  if (!isDecimal(req.amount) || compareDecimals(req.amount, "0") <= 0) {
    return { ok: false, error: "invalid_amount" };
  }
  const token = tokensForCurrency(mode, currency).find(
    (t) => t.asset === req.asset && t.network === req.network,
  );
  if (!token) return { ok: false, error: "unsupported_asset" };
  const network = getNetwork(mode, req.network);
  let raw: bigint;
  try {
    raw = toRaw(req.amount, token.decimals);
  } catch {
    return { ok: false, error: "too_many_decimals" };
  }
  if (!isValidRecipient(network, req.recipient)) {
    return { ok: false, error: "invalid_recipient" };
  }
  return { ok: true, token, network, raw };
}

/** Per-payment and monthly limits. `spent` is this month's total so far. */
export function checkLimits(
  amount: string,
  limits: { perTransactionLimit: Limit | null; monthlyLimit: Limit | null },
  spent: string,
): PaymentError | null {
  if (
    limits.perTransactionLimit &&
    compareDecimals(amount, limits.perTransactionLimit.amount) > 0
  ) {
    return "limit_exceeded";
  }
  if (
    limits.monthlyLimit &&
    compareDecimals(addDecimals(spent, amount), limits.monthlyLimit.amount) > 0
  ) {
    return "monthly_limit_exceeded";
  }
  return null;
}

/** UTC calendar month key for monthly limits, e.g. "2026-12". */
export function monthKey(date = new Date()): string {
  return date.toISOString().slice(0, 7);
}

/** Whether the account's approval rule applies ("payments above minAmount"). */
export function needsApproval(
  policy: ApprovalPolicy | null,
  amount: string,
): policy is ApprovalPolicy {
  return policy !== null && compareDecimals(amount, policy.minAmount) > 0;
}

/** User IDs allowed to approve under the policy (agents never approve). */
export function eligibleApprovers(
  policy: ApprovalPolicy,
  roles: Record<string, Role>,
): string[] {
  const users = Object.entries(roles).filter(([id]) => !isAgentPrincipal(id));
  const { approvers } = policy;
  return approvers.type === "users"
    ? approvers.userIds.filter((id) => users.some(([u]) => u === id))
    : users
        .filter(([, role]) => roleAtLeast(role, approvers.minRole))
        .map(([id]) => id);
}

/** Networks to send from first, when several hold enough. */
export const SEND_NETWORK_PREFERENCE: readonly NetworkId[] = [
  "tempo",
  "base",
  "solana",
  "ethereum",
];

/**
 * Picks the token deployment to pay from: one that alone holds `amount`
 * (payments aren't split across networks), preferring cheaper networks. Also
 * returns the most that can be sent in one payment.
 */
export function pickSource(
  balances: { asset: AssetId; network: NetworkId; amount: string }[],
  tokens: TokenDeployment[],
  amount: string,
  network?: NetworkId,
): { token: TokenDeployment | null; maxSendable: string } {
  const held = (t: TokenDeployment) =>
    balances.find((b) => b.asset === t.asset && b.network === t.network)
      ?.amount ?? "0";
  const rank = (n: NetworkId) => {
    const i = SEND_NETWORK_PREFERENCE.indexOf(n);
    return i === -1 ? SEND_NETWORK_PREFERENCE.length : i;
  };
  const candidates = tokens
    .filter((t) => !network || t.network === network)
    .sort((a, b) => rank(a.network) - rank(b.network));
  let maxSendable = "0";
  for (const t of candidates) {
    if (compareDecimals(held(t), maxSendable) > 0) maxSendable = held(t);
  }
  const token =
    isDecimal(amount) && compareDecimals(amount, "0") > 0
      ? (candidates.find((t) => compareDecimals(held(t), amount) >= 0) ?? null)
      : null;
  return { token, maxSendable };
}

/** Checks a send request's shape (amount, note, target). */
export function validateSendRequest(req: SendRequest): PaymentError | null {
  if (!isDecimal(req.amount) || compareDecimals(req.amount, "0") <= 0) {
    return "invalid_amount";
  }
  if (req.note !== undefined && req.note.trim().length > NOTE_MAX) {
    return "invalid_note";
  }
  return null;
}

/** Networks an account in `currency` can pay an address of this family on. */
export function sendNetworks(
  mode: NetworkMode,
  currency: Currency,
  family: "evm" | "solana",
): NetworkId[] {
  const ids = tokensForCurrency(mode, currency)
    .map((t) => t.network)
    .filter((n) => getNetwork(mode, n).family === family);
  return [...new Set(ids)];
}

/** The `Send` message key explaining an API error code. */
export function sendErrorKey(
  code: string,
):
  | "errorSelf"
  | "errorNoAccount"
  | "errorInsufficient"
  | "errorLimit"
  | "errorMonthly"
  | "errorRecipient"
  | "errorFrozen"
  | "errorMode"
  | "errorAutomaticOff"
  | "errorExpired"
  | "errorGeneric" {
  switch (code) {
    case "self":
      return "errorSelf";
    case "recipient_no_account":
      return "errorNoAccount";
    case "insufficient_funds":
      return "errorInsufficient";
    case "limit_exceeded":
      return "errorLimit";
    case "monthly_limit_exceeded":
      return "errorMonthly";
    case "invalid_recipient":
      return "errorRecipient";
    case "account_frozen":
    case "account_banned":
      return "errorFrozen";
    case "mode_mismatch":
      return "errorMode";
    case "delegation_off":
      return "errorAutomaticOff";
    case "signature_expired":
      return "errorExpired";
    default:
      return "errorGeneric";
  }
}

/**
 * The most Polaris's signing key may send in one transfer when it pays on
 * someone's behalf (AI agents, account members, subscriptions and renewals,
 * payments approved under a rule). Privy enforces it with policies on the key
 * (apps/web/scripts/create-signer-policies.mts); owners sign their own
 * payments, which have no such cap.
 */
export const DELEGATED_TRANSFER_MAX: Record<AssetId, string> = {
  usdc: "10000",
  usdt: "10000",
  usdt0: "10000",
  ousd: "10000",
  eurc: "10000",
  wbtc: "0.25",
  eth: "5",
  sol: "100",
};

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** Decodes standard base64 (no Buffer or atob needed, for React Native). */
export function base64ToBytes(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, "");
  const out = new Uint8Array(Math.floor((clean.length * 3) / 4));
  let bits = 0;
  let value = 0;
  let i = 0;
  for (const ch of clean) {
    value = (value << 6) | B64.indexOf(ch);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      out[i++] = (value >> bits) & 0xff;
    }
  }
  return out.subarray(0, i);
}

/**
 * Signs a payment that waits for its owner (status "awaiting_signature"):
 * `sign` signs bytes with the user's authorization key (Privy's
 * useAuthorizationSignature on web and in the app). Returns the signatures
 * to submit, or null when there's nothing to sign.
 */
export async function signPayment(
  payment: { status: string; signing?: PaymentSigning | null },
  sign: (bytes: Uint8Array) => Promise<string>,
): Promise<string[] | null> {
  if (payment.status !== "awaiting_signature" || !payment.signing) return null;
  const signatures: string[] = [];
  for (const payload of payment.signing.payloads) {
    signatures.push(await sign(base64ToBytes(payload)));
  }
  return signatures;
}

/**
 * POST /api/signer/prepare: what the owner signs to bring Polaris's signer on
 * their wallets up to date (bound to the current policies). Empty `items`
 * when nothing's due.
 */
export interface SignerUpdates {
  requestExpiry: number;
  items: { walletId: string; payload: string }[];
}

/**
 * Changes only an account's owner can make, as bytes they sign on their
 * device (an agent account's cap, removing an agent's key). Then POSTed back
 * with `signatures` in the same order of `items`, by `id`.
 */
export interface OwnerSignatureRequest {
  requestExpiry: number;
  items: { id: string; payload: string }[];
}

export interface OwnerSignatureSubmit {
  requestExpiry: number;
  signatures: { id: string; signature: string }[];
}

/** Signs an OwnerSignatureRequest's payloads with the owner's key. */
export async function signOwnerRequest(
  req: OwnerSignatureRequest,
  sign: (bytes: Uint8Array) => Promise<string>,
): Promise<OwnerSignatureSubmit> {
  const signatures: { id: string; signature: string }[] = [];
  for (const item of req.items) {
    signatures.push({
      id: item.id,
      signature: await sign(base64ToBytes(item.payload)),
    });
  }
  return { requestExpiry: req.requestExpiry, signatures };
}

/** POST /api/signer: the owner's signatures over SignerUpdates' payloads. */
export interface ApplySignerUpdatesRequest {
  requestExpiry: number;
  signatures: { walletId: string; signature: string }[];
}
