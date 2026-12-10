import type { Locale } from "@polaris/i18n";
import type {
  AssetId,
  Currency,
  NetworkId,
  NetworkMode,
  WalletFamily,
} from "./assets";
import type { PlanLimits } from "./memberships";
import type { TransactionOnramp } from "./onramp";
import type { PublicUser } from "./users";

export const ROLES = ["owner", "admin", "member", "viewer"] as const;
export type Role = (typeof ROLES)[number];
/** Roles that can be given through an invite (there's exactly one owner). */
export const INVITABLE_ROLES = [
  "admin",
  "member",
  "viewer",
] as const satisfies readonly Role[];

const RANK: Record<Role, number> = { owner: 3, admin: 2, member: 1, viewer: 0 };

export function roleAtLeast(role: Role, min: Role): boolean {
  return RANK[role] >= RANK[min];
}
export const canInvite = (role: Role) => roleAtLeast(role, "admin");
export const canEditApprovals = (role: Role) => roleAtLeast(role, "admin");

/**
 * Whether someone with `actorRole` can remove this team member or cancel
 * their invite: owners and admins can, never for the owner or themselves;
 * only the owner removes other admins.
 */
export function canRemoveMember(
  actorRole: Role,
  actorId: string,
  member: Pick<Member, "role" | "status" | "userId">,
): boolean {
  if (!roleAtLeast(actorRole, "admin")) return false;
  if (member.role === "owner" || member.userId === actorId) return false;
  if (member.role === "admin" && member.status === "active") {
    return actorRole === "owner";
  }
  return true;
}
/** Members and above can send payments (within their limits). */
export const canPay = (role: Role) => roleAtLeast(role, "member");

/** Account `roles` keys are user IDs, or `agent:<agentId>` for AI agents. */
export const agentPrincipalId = (agentId: string) => `agent:${agentId}`;
export const isAgentPrincipal = (id: string) => id.startsWith("agent:");

/** A spending limit. `amount` is a decimal string. */
export interface Limit {
  amount: string;
  currency: Currency;
}

/**
 * Payments above `minAmount` need `requiredApprovals` approvals from the
 * approvers (users only, never agents). Enforced by the payments service.
 */
export interface ApprovalPolicy {
  minAmount: string;
  requiredApprovals: number;
  approvers:
    | { type: "role"; minRole: Role }
    | { type: "users"; userIds: string[] };
}

export interface AccountWallet {
  family: WalletFamily;
  address: string;
}

export interface Member {
  id: string;
  /** "agent" for AI agents (MCP servers, CLIs) connected through OAuth. */
  kind: "user" | "agent";
  userId: string | null;
  agentId: string | null;
  /** Null for agents. */
  email: string | null;
  name: string;
  role: Role;
  status: "invited" | "active";
  /** For pending invites: the invite ID (its link is `invitePath(inviteId)`). */
  inviteId: string | null;
  perTransactionLimit: Limit | null;
  monthlyLimit: Limit | null;
  createdAt: string;
}

/** A balance held in one asset on one network. Amounts are decimal strings. */
export interface AssetBalance {
  asset: AssetId;
  network: NetworkId;
  amount: string;
  usdValue: string;
}

/**
 * "agent": an account dedicated to one AI agent. The agent signs its own
 * payments with its own key (Privy key quorum on the wallets), and a Privy
 * policy limits that key to token transfers up to a per-payment cap. The
 * money is ring-fenced: the agent only spends what the owner moves in.
 */
export type AccountKind = "standard" | "agent";

/** Currencies an agent account can hold (stablecoins). */
export const AGENT_ACCOUNT_CURRENCIES: readonly Currency[] = ["USD", "EUR"];

/** Who holds an agent account's signing key. */
export type AgentKeyHolder = "agent" | "polaris";

export interface AgentAccountInfo {
  agentId: string;
  agentName: string;
  /** "agent": on the agent's machine (CLI); "polaris": held for an MCP agent. */
  keyHolder: AgentKeyHolder;
  /** Most one payment can be (account currency, decimal), enforced by Privy. */
  perPaymentCap: string | null;
  /** "disconnected": the agent was removed (the owner withdraws or closes). */
  status: "active" | "disconnected";
  /** Whether the agent's key is still a signer on the wallets. */
  signerAttached: boolean;
}

export interface AccountSummary {
  id: string;
  name: string;
  currency: Currency;
  role: Role;
  /** Total in the account's currency (decimal string). */
  balance: string;
  usdValue: string;
  /** What the account holds in Earn (USD, decimal; "0" when none). */
  earnUsd: string;
  kind: AccountKind;
  /** Agent accounts: their agent. */
  agent: AgentAccountInfo | null;
}

export interface AccountsResponse {
  networkMode: NetworkMode;
  totalUsd: string;
  /** Total across accounts in the requested currency (`?currency=`, default USD). */
  total: { amount: string; currency: Currency };
  accounts: AccountSummary[];
}

export interface AccountDetail extends AccountSummary {
  networkMode: NetworkMode;
  ownerId: string;
  wallets: AccountWallet[];
  balances: AssetBalance[];
  /**
   * Assets sent to the account's address outside its currency (e.g. ETH in a
   * USD account): not in its balance. The owner can convert them into it.
   */
  otherBalances: AssetBalance[];
  members: Member[];
  approvalPolicy: ApprovalPolicy | null;
  /** What the owner's membership allows (people, approval rules). */
  ownerLimits: PlanLimits;
  /**
   * Whether Polaris may pay on the owner's behalf from this account (members,
   * AI agents, renewals, approved payments): its policy-bound key is on the
   * wallets. Only the owner turns it on or off, from their device.
   */
  automaticPayments: boolean;
  createdAt: string;
}

/**
 * "awaiting_approval": a payment queued by the account's approval rule (not on
 * chain yet); "pending": broadcast, waiting for confirmation.
 */
export type TransactionStatus =
  | "awaiting_approval"
  | "pending"
  | "confirmed"
  | "failed";

export interface Transaction {
  id: string;
  accountId: string;
  direction: "in" | "out";
  asset: AssetId;
  network: NetworkId;
  /** Decimal string in units of the asset. */
  amount: string;
  usdValue: string | null;
  counterparty: string;
  /** The Polaris user on the other side, when known. */
  counterpartyUser: PublicUser | null;
  /** Rewards redeemed from Polaris (the other side is Polaris). */
  reward: boolean;
  /** Money moved into or out of Earn, or an Earn reward claimed. */
  earn: "deposit" | "withdraw" | "reward" | null;
  /** The business paid, for merchant payments (payer side). */
  counterpartyMerchant: {
    id: string;
    slug: string;
    name: string;
    avatarUrl: string | null;
  } | null;
  /**
   * The caller's own account on the other side, for money moved between
   * their accounts (conversions).
   */
  counterpartyAccount: { id: string; name: string; currency: Currency } | null;
  /**
   * A bank on the other side: bank deposits (the sender's name, when the
   * bank gives it) and withdrawals (the bank account).
   */
  counterpartyBank: { name: string; last4: string | null } | null;
  /** A card purchase (MoonPay) that brought the money in. */
  onramp: TransactionOnramp | null;
  note: string | null;
  /** Empty until the payment is broadcast. */
  txHash: string;
  explorerUrl: string | null;
  status: TransactionStatus;
  /** Who sent it, for payments made through Polaris. */
  initiatedBy: { kind: "user" | "agent"; name: string } | null;
  /** The Polaris payment behind an outgoing transaction (its history). */
  paymentId: string | null;
  occurredAt: string;
}

export interface TransactionsResponse {
  transactions: Transaction[];
  nextCursor: string | null;
}

export interface DepositNetworkOption {
  network: NetworkId;
  networkName: string;
  address: string;
  testnet: boolean;
}

export interface DepositAssetOption {
  asset: AssetId;
  networks: DepositNetworkOption[];
}

export interface DepositOptionsResponse {
  accountId: string;
  currency: Currency;
  assets: DepositAssetOption[];
}

export interface CreateAccountRequest {
  name: string;
  currency: Currency;
}

export interface InviteMemberRequest {
  name: string;
  /** Required to email the invite; optional when only copying the link. */
  email: string | null;
  role: (typeof INVITABLE_ROLES)[number];
  perTransactionLimit: Limit | null;
  monthlyLimit: Limit | null;
  /** Email the invite (in `locale`), or just create the link. */
  send: boolean;
  locale?: string;
}

export type { Locale };
