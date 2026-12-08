import type { AssetId, NetworkId, NetworkMode } from "./assets";
import type { PaymentSigning } from "./payments";

/**
 * Virtual debit cards (Visa, USD), issued through Privy cards: Lead Bank
 * issues, Bridge manages the program (KYC) and Stripe Issuing runs the card.
 * A card has no balance of its own: each purchase is pulled from one of the
 * user's USD accounts just in time, through an allowance the owner signs once
 * (an ERC-20 `approve` to Bridge's spender).
 *
 * One card per account: it's the account's card, held by its owner (personal
 * cards only for now), and AI agents added to the account can use it.
 */

/** Where a card's spending comes from: a token on a network of the account. */
export const CARD_FUNDINGS = ["tempo_ousd", "base_usdc"] as const;
export type CardFunding = (typeof CARD_FUNDINGS)[number];

export const CARD_FUNDING: Record<
  CardFunding,
  { network: NetworkId; asset: AssetId }
> = {
  tempo_ousd: { network: "tempo", asset: "ousd" },
  base_usdc: { network: "base", asset: "usdc" },
};

/** Privy's card environment for a network mode (sandbox runs on testnets). */
export type CardEnvironment = "sandbox" | "production";
export const cardEnvironment = (mode: NetworkMode): CardEnvironment =>
  mode === "testnet" ? "sandbox" : "production";

/**
 * - `pending_approval`: issued, waiting for the owner to sign the spending
 *   allowance (it can't spend before).
 * - `active` / `frozen`: usable, or paused by the user.
 * - `canceled`: closed for good.
 */
export type CardStatus = "pending_approval" | "active" | "frozen" | "canceled";

export interface CardSummary {
  id: string;
  /** Name the user gave it, or null (shown as "Card •••• 1234"). */
  nickname: string | null;
  last4: string | null;
  brand: string | null;
  cardholderName: string | null;
  expMonth: number | null;
  expYear: number | null;
  status: CardStatus;
  /** The account the card spends from. */
  accountId: string;
  accountName: string;
  funding: CardFunding;
  /** Stripe's card id: what wallet provisioning and card details use. */
  providerId: string;
  createdAt: string;
}

export interface CardDetail extends CardSummary {
  /** What the funding account holds in the card's token (decimal string). */
  available: string;
  /** Owner's signatures still needed to let the card spend (else null). */
  signing: PaymentSigning | null;
  /** Wallets the card was added to from Polaris (it may be in others too). */
  provisioned: { apple: boolean; google: boolean };
}

/**
 * An AI agent asking for a card: the user finishes it in the app (the first
 * time, terms and an identity check; always, signing the card's allowance on
 * their device). Agents can't issue cards on their own.
 */
export type CardRequestStatus = "pending" | "completed" | "dismissed";

export interface CardRequest {
  id: string;
  agentId: string;
  agentName: string;
  accountId: string;
  accountName: string;
  funding: CardFunding;
  nickname: string | null;
  status: CardRequestStatus;
  /** The card it became (`completed`). */
  cardId: string | null;
  createdAt: string;
}

/** POST /api/cards/requests (AI agents). */
export interface RequestCardRequest {
  accountId: string;
  /** Default: the first funding option available. */
  funding?: CardFunding;
  nickname?: string;
}

export interface CardsResponse {
  cards: CardSummary[];
  /** Agents' requests still waiting for the user. */
  requests: CardRequest[];
  /** Open cards (not canceled) vs. what the membership allows (null = no limit). */
  used: number;
  limit: number | null;
  /** Whether cards are offered at all (feature flag, region). */
  enabled: boolean;
  /** Funding options a new card can use in the user's mode. */
  fundings: CardFunding[];
}

/** Card activity. Amounts are USD cents; refunds are positive `posted` rows. */
export type CardTransactionStatus =
  | "pending"
  | "posted"
  | "declined"
  | "expired"
  | "reversed";

export interface CardTransaction {
  id: string;
  /** USD cents. On `posted` rows a positive amount is a refund (credit). */
  amount: number;
  currency: string;
  merchant: string | null;
  status: CardTransactionStatus;
  createdAt: string;
  disputed: boolean;
}

export interface CardTransactionsResponse {
  transactions: CardTransaction[];
  nextCursor: string | null;
}

/** Whether a card transaction adds money back (a posted refund). */
export const isCardCredit = (tx: Pick<CardTransaction, "amount" | "status">) =>
  tx.status === "posted" && tx.amount > 0;

/**
 * Where the user is in becoming a cardholder (Bridge's onboarding):
 * electronic disclosure → bank terms → provider terms (hosted) → identity
 * check (hosted) → ready.
 */
export type CardholderStep =
  | "start"
  | "disclosure"
  | "bank_terms"
  | "provider_terms"
  | "kyc"
  | "pending"
  | "under_review"
  | "ready"
  | "rejected"
  | "error";

export interface CardholderStatus {
  step: CardholderStep;
  /** `disclosure`: the e-sign disclosure to read before accepting. */
  disclosureUrl?: string;
  /** `bank_terms`: the issuing bank and its agreements. */
  bank?: { name: string; agreements: { name: string; url: string }[] };
  /** `provider_terms` / `kyc`: the hosted page to open. */
  url?: string;
  /** `rejected`: why, when given. */
  reason?: string;
}

/** POST /api/cards/cardholder: accept a step's terms. */
export interface CardholderConsentRequest {
  accept: "disclosure" | "bank_terms";
}

/** POST /api/cards: issue a card for an account. */
export interface CreateCardRequest {
  accountId: string;
  funding: CardFunding;
  nickname?: string;
  /** The agent request this fulfils, if any. */
  requestId?: string;
}

/**
 * What AI agents see (CLI, MCP): the card of each account the agent was
 * added to (an account has at most one open card), without anything used to
 * show or provision card details.
 */
export type AgentCard = Omit<CardSummary, "providerId">;
export type AgentCardDetail = AgentCard & { available: string };

export interface AgentCardsResponse {
  cards: AgentCard[];
  /** This agent's recent requests, newest first. */
  requests: CardRequest[];
  enabled: boolean;
  /** Funding options a requested card can use. */
  fundings: CardFunding[];
}

/** PATCH /api/cards/{id} */
export interface UpdateCardRequest {
  status?: "active" | "frozen" | "canceled";
  nickname?: string | null;
}

/** POST /api/cards/{id}/approve: the owner's signatures over `signing`. */
export interface ApproveCardRequest {
  signatures: string[];
}

/**
 * Browser-safe Stripe settings for showing a card's details or adding it to
 * a wallet (Stripe.js with the issuing account's publishable key).
 */
export interface CardRevealConfig {
  publishableKey: string;
  stripeAccount: string | null;
}

/** POST /api/cards/{id}/ephemeral-key: exchanges a Stripe.js nonce. */
export interface CardEphemeralKeyRequest {
  nonce: string;
}
export interface CardEphemeralKeyResponse {
  secret: string;
}

/** POST /api/cards/{id}/provisioned: the card was added to a phone wallet. */
export type CardWallet = "apple" | "google";
export interface CardProvisionedRequest {
  wallet: CardWallet;
}

export const CARD_NICKNAME_MAX = 40;

/**
 * The cards waitlist, while cards aren't offered (`CardsResponse.enabled`
 * false). GET /api/cards/waitlist; POST it with a JoinCardWaitlistRequest to
 * join, or to change the country or note.
 */
export interface CardWaitlist {
  joined: boolean;
  /** Country of residence (ISO alpha-2), once joined. */
  country: string | null;
  note: string | null;
  /** Where the request seems to come from (IP country), to preselect. */
  suggestedCountry: string | null;
}

export interface JoinCardWaitlistRequest {
  country: string;
  note?: string | null;
}

export const CARD_WAITLIST_NOTE_MAX = 500;
