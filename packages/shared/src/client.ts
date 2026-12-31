/**
 * Polaris API client, shared by the web app and the Expo app. Platform-agnostic:
 * each app supplies `fetch`, its base URL and Privy's `getAccessToken`, and wraps
 * the query/mutation specs below in TanStack Query hooks.
 */

import type {
  AccountDeletionCheck,
  DeleteAccountRequest,
} from "./account-deletion";
import type {
  AccountDetail,
  AccountsResponse,
  ApprovalPolicy,
  CreateAccountRequest,
  DepositOptionsResponse,
  InviteMemberRequest,
  TransactionsResponse,
} from "./accounts";
import type {
  AdminActionsResponse,
  AdminMerchantChange,
  AdminMerchantOverview,
  AdminSearchResponse,
  AdminUserChange,
  AdminUserOverview,
} from "./admin";
import type { Agent, AgentsResponse, UpdateAgentLimitsRequest } from "./agents";
import type { SyncUserRequest, UserProfile } from "./api";
import type {
  BankAccount,
  BankAccountInput,
  BankAccountsResponse,
  BankHolder,
  BankStatus,
  BankVerifyResponse,
  Withdrawal,
  WithdrawRequest,
} from "./banking";
import type {
  CardDetail,
  CardEphemeralKeyResponse,
  CardholderStatus,
  CardRevealConfig,
  CardsResponse,
  CardTransactionsResponse,
  CardWaitlist,
  CardWallet,
  CreateCardRequest,
  JoinCardWaitlistRequest,
  UpdateCardRequest,
} from "./cards";
import type { ConversationResponse } from "./conversations";
import type {
  Conversion,
  ConversionQuote,
  ConversionQuoteRequest,
  ConvertRequest,
} from "./conversions";
import type {
  DocumentDetail,
  DocumentStatus,
  DocumentsResponse,
  PayDocumentRequest,
  UpdateDocumentRequest,
} from "./documents";
import type {
  EarnAction,
  EarnActionKind,
  EarnAmountRequest,
  EarnOverview,
} from "./earn";
import type {
  AcceptInviteResponse,
  InvitePreview,
  InviteResult,
} from "./invites";
import type {
  MembershipAutoRenewRequest,
  MembershipPurchaseResult,
  MembershipQuote,
  MembershipQuoteRequest,
  MembershipResponse,
} from "./memberships";
import type {
  Checkout,
  CheckoutQuote,
  CheckoutRequest,
  CheckoutResult,
  CheckoutTarget,
  Merchant,
  MerchantBalancesResponse,
  MerchantInput,
  MerchantPublic,
  MerchantResponse,
  MerchantSalesResponse,
  PaymentLink,
  PaymentLinkInput,
  PaymentLinksResponse,
  Product,
  ProductInput,
  ProductsResponse,
  RedeemRewardsRequest,
  RewardsResponse,
} from "./merchants";
import type {
  NotificationsResponse,
  RegisterPushTokenRequest,
  UnreadCountResponse,
} from "./notifications";
import type { OnrampSession, OnrampStatus } from "./onramp";
import type {
  PaymentWebhookResponse,
  WebhookAttempt,
} from "./payment-webhooks";
import {
  base64ToBytes,
  type OwnerSignatureRequest,
  type Payment,
  type PaymentsPage,
  type PaymentsResponse,
  type Quote,
  type QuoteRequest,
  type SendRequest,
  type SignerUpdates,
  signOwnerRequest,
  signPayment,
  type TransactionDetail,
} from "./payments";
import type {
  ClaimReferralRequest,
  ReferralPreview,
  ReferralsResponse,
} from "./referrals";
import type {
  CreateRequestBody,
  PaymentRequest,
  PendingRequestsResponse,
  RequestPreview,
} from "./requests";
import type {
  MerchantSubscription,
  MerchantSubscriptionsResponse,
  Subscription,
  SubscriptionsResponse,
} from "./subscriptions";
import type {
  ContactsResponse,
  PublicUser,
  UpdateProfileRequest,
} from "./users";

export interface ApiRequest {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: string;
}

/** A JSON fetcher bound to the current session. Throws ApiError on non-2xx. */
export type Api = <T>(path: string, init?: ApiRequest) => Promise<T>;

/** The subset of `fetch` the client needs (browser, React Native and Node all fit). */
export type FetchLike = (
  url: string,
  init: ApiRequest & { headers: Record<string, string> },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(`${status} ${code}`);
  }
}

/** The account needs automatic payments on for this (code "delegation_off"). */
export const isAutomaticPaymentsOff = (error: unknown) =>
  error instanceof ApiError && error.code === "delegation_off";

export function createApi({
  baseUrl,
  getAccessToken,
  fetch,
}: {
  baseUrl: string;
  getAccessToken: () => Promise<string | null>;
  fetch: FetchLike;
}): Api {
  return async <T>(path: string, init: ApiRequest = {}) => {
    const headers: Record<string, string> = {};
    const token = await getAccessToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    if (init.body) headers["Content-Type"] = "application/json";
    const res = await fetch(`${baseUrl}${path}`, { ...init, headers });
    const body = (await res.json().catch(() => null)) as {
      error?: string;
    } | null;
    if (!res.ok) throw new ApiError(res.status, body?.error ?? "unknown");
    return body as T;
  };
}

export const queryKeys = {
  me: ["me"] as const,
  accounts: ["accounts"] as const,
  account: (id: string) => ["account", id] as const,
  depositOptions: (id: string) => ["deposit-options", id] as const,
  transactions: (accountId?: string) =>
    ["transactions", accountId ?? "all"] as const,
  /** Prefix matching every transactions query. */
  allTransactions: ["transactions"] as const,
  agents: ["agents"] as const,
  agent: (id: string) => ["agents", id] as const,
  pendingPayments: ["payments", "pending_approval"] as const,
  contacts: (q: string) => ["contacts", q] as const,
  allContacts: ["contacts"] as const,
  pendingRequests: ["requests", "pending"] as const,
  allRequests: ["requests"] as const,
  conversation: (handle: string) => ["conversation", handle] as const,
  allConversations: ["conversation"] as const,
  notifications: ["notifications"] as const,
  unreadCount: ["notifications", "unread"] as const,
  merchant: ["merchant"] as const,
  products: ["merchant", "products"] as const,
  paymentLinks: ["merchant", "links"] as const,
  merchantSales: ["merchant", "sales"] as const,
  merchantBalances: ["merchant", "balances"] as const,
  merchantSubscriptions: ["merchant", "subscriptions"] as const,
  subscriptions: ["subscriptions"] as const,
  rewards: ["rewards"] as const,
  referrals: ["referrals"] as const,
  membership: ["membership"] as const,
  accountDeletion: ["account-deletion"] as const,
  paymentWebhook: ["payment-webhook"] as const,
  /** Prefix for everything in the admin console. */
  admin: ["admin"] as const,
  /** Prefix for one transaction's detail. */
  transactionDetail: ["transaction"] as const,
  documents: ["documents"] as const,
  /** Prefix for an account's payment activity. */
  accountActivity: ["account-activity"] as const,
  cards: ["cards"] as const,
  card: (id: string) => ["cards", id] as const,
  cardTransactions: (id: string) => ["cards", id, "transactions"] as const,
  cardholder: ["cardholder"] as const,
  cardWaitlist: ["cardWaitlist"] as const,
  earn: ["earn"] as const,
  earnAction: (id: string) => ["earn", "action", id] as const,
};

const qs = (params: Record<string, string | null | undefined>) =>
  Object.entries(params)
    .filter((p): p is [string, string] => Boolean(p[1]))
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join("&");

/** `link=` or `merchant=&product=&price=` for the checkout endpoints. */
export const checkoutQuery = (target: CheckoutTarget) =>
  "linkId" in target
    ? qs({ link: target.linkId })
    : qs({
        merchant: target.merchant,
        product: target.productId,
        price: target.priceId,
      });

/** Query options for `useQuery` / `useInfiniteQuery`. */
export const queries = {
  /** Creates/refreshes the Polaris user (and their default account) after login. */
  me: (api: Api, locale: string, referralCode?: string | null) => ({
    queryKey: queryKeys.me,
    queryFn: () =>
      api<UserProfile>("/api/me", {
        method: "POST",
        body: JSON.stringify({
          locale,
          ...(referralCode && { referralCode }),
        } satisfies SyncUserRequest),
      }),
    staleTime: Number.POSITIVE_INFINITY,
  }),

  accounts: (api: Api) => ({
    queryKey: queryKeys.accounts,
    queryFn: () => api<AccountsResponse>("/api/accounts"),
  }),

  account: (api: Api, id: string) => ({
    queryKey: queryKeys.account(id),
    queryFn: () => api<AccountDetail>(`/api/accounts/${id}`),
  }),

  depositOptions: (api: Api, accountId: string | undefined) => ({
    queryKey: queryKeys.depositOptions(accountId ?? ""),
    queryFn: () =>
      api<DepositOptionsResponse>(`/api/accounts/${accountId}/deposit-options`),
    enabled: Boolean(accountId),
    staleTime: 5 * 60_000,
  }),

  /** Newest-first ledger transactions, paginated by cursor. */
  transactions: (api: Api, accountId?: string, pageSize = 20) => ({
    queryKey: [...queryKeys.transactions(accountId), pageSize] as const,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }: { pageParam: string | null }) => {
      const params: [string, string | null | undefined][] = [
        ["limit", String(pageSize)],
        ["accountId", accountId],
        ["cursor", pageParam],
      ];
      const qs = params
        .filter((p): p is [string, string] => Boolean(p[1]))
        .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
        .join("&");
      return api<TransactionsResponse>(`/api/transactions?${qs}`);
    },
    getNextPageParam: (last: TransactionsResponse) => last.nextCursor,
    // Refresh while anything is still confirming on chain.
    refetchInterval: (query: {
      state: { data?: { pages: TransactionsResponse[] } };
    }) =>
      query.state.data?.pages.some((p) =>
        p.transactions.some((t) => t.status === "pending"),
      )
        ? 4000
        : false,
  }),

  /** AI agents (MCP clients, CLIs) the user connected. */
  agents: (api: Api) => ({
    queryKey: queryKeys.agents,
    queryFn: async () => (await api<AgentsResponse>("/api/agents")).agents,
  }),

  agent: (api: Api, id: string) => ({
    queryKey: queryKeys.agent(id),
    queryFn: () => api<Agent>(`/api/agents/${id}`),
  }),

  /**
   * People the user has paid or been paid by, filtered by `q`, plus an exact
   * username/email match from the whole directory.
   */
  /** Public profile for a payment link (works signed out). */
  publicUser: (api: Api, username: string) => ({
    queryKey: ["public-user", username] as const,
    queryFn: () =>
      api<PublicUser>(`/api/users/${encodeURIComponent(username)}`),
    retry: false,
    staleTime: 5 * 60_000,
  }),

  /** An invite link's details (works signed out). */
  invite: (api: Api, id: string) => ({
    queryKey: ["invite", id] as const,
    queryFn: () => api<InvitePreview>(`/api/invites/${id}`),
    retry: false,
    // Each load counts as an open; don't refetch on focus.
    staleTime: Number.POSITIVE_INFINITY,
    refetchOnWindowFocus: false,
  }),

  contacts: (api: Api, q: string) => ({
    queryKey: queryKeys.contacts(q),
    queryFn: () =>
      api<ContactsResponse>(`/api/contacts?q=${encodeURIComponent(q)}`),
    staleTime: 30_000,
  }),

  /** Requests waiting for the user to pay (incoming) or for others (outgoing). */
  pendingRequests: (api: Api) => ({
    queryKey: queryKeys.pendingRequests,
    queryFn: () => api<PendingRequestsResponse>("/api/requests?status=pending"),
  }),

  /** A payment request link's details (works signed out). */
  requestPreview: (api: Api, id: string) => ({
    queryKey: ["request-preview", id] as const,
    queryFn: () => api<RequestPreview>(`/api/requests/${id}`),
    retry: false,
  }),

  /** Chat with a contact (`@username` or a wallet address), newest first. */
  conversation: (api: Api, handle: string) => ({
    queryKey: queryKeys.conversation(handle),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }: { pageParam: string | null }) =>
      api<ConversationResponse>(
        `/api/conversations/${encodeURIComponent(handle)}?${qs({ before: pageParam })}`,
      ),
    getNextPageParam: (last: ConversationResponse) => last.nextCursor,
    // New messages and payments while the chat is open.
    refetchInterval: 10_000,
  }),

  notifications: (api: Api) => ({
    queryKey: queryKeys.notifications,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }: { pageParam: string | null }) =>
      api<NotificationsResponse>(
        `/api/notifications?${qs({ cursor: pageParam })}`,
      ),
    getNextPageParam: (last: NotificationsResponse) => last.nextCursor,
  }),

  /** Bell badge: polled, and refreshed when the app comes back to focus. */
  unreadCount: (api: Api) => ({
    queryKey: queryKeys.unreadCount,
    queryFn: async () =>
      (await api<UnreadCountResponse>("/api/notifications/unread-count")).count,
    refetchInterval: 30_000,
  }),

  /** The user's business, or null before setup. */
  /** Where the user's received payments are posted, if set. */
  paymentWebhook: (api: Api) => ({
    queryKey: queryKeys.paymentWebhook,
    queryFn: async () =>
      (await api<PaymentWebhookResponse>("/api/payment-webhook")).webhook,
  }),

  merchant: (api: Api) => ({
    queryKey: queryKeys.merchant,
    queryFn: async () =>
      (await api<MerchantResponse>("/api/merchant")).merchant,
  }),

  products: (api: Api) => ({
    queryKey: queryKeys.products,
    queryFn: async () =>
      (await api<ProductsResponse>("/api/merchant/products")).products,
  }),

  paymentLinks: (api: Api) => ({
    queryKey: queryKeys.paymentLinks,
    queryFn: async () =>
      (await api<PaymentLinksResponse>("/api/merchant/links")).links,
  }),

  merchantSales: (api: Api) => ({
    queryKey: queryKeys.merchantSales,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }: { pageParam: string | null }) =>
      api<MerchantSalesResponse>(
        `/api/merchant/sales?${qs({ cursor: pageParam })}`,
      ),
    getNextPageParam: (last: MerchantSalesResponse) => last.nextCursor,
  }),

  /** A conversion between the user's accounts, polled until it settles. */
  conversion: (api: Api, id: string) => ({
    queryKey: ["conversion", id] as const,
    queryFn: () => api<Conversion>(`/api/conversions/${id}`),
    refetchInterval: (query: { state: { data?: Conversion } }) =>
      query.state.data?.status === "converting" ? 3_000 : false,
  }),

  /** Earn: the vault, the user's positions and what they've earned. */
  earn: (api: Api) => ({
    queryKey: queryKeys.earn,
    queryFn: () => api<EarnOverview>("/api/earn"),
  }),

  /** An Earn deposit, withdrawal or claim, polled until it settles. */
  earnAction: (api: Api, id: string) => ({
    queryKey: queryKeys.earnAction(id),
    queryFn: () => api<EarnAction>(`/api/earn/actions/${id}`),
    refetchInterval: (query: { state: { data?: EarnAction } }) =>
      query.state.data?.status === "pending" ? 3_000 : false,
  }),

  /** The user's virtual cards and how many more their membership allows. */
  cards: (api: Api) => ({
    queryKey: queryKeys.cards,
    queryFn: () => api<CardsResponse>("/api/cards"),
  }),

  /** One card, with what it can spend (polled while its allowance is sent). */
  card: (api: Api, id: string) => ({
    queryKey: queryKeys.card(id),
    queryFn: () => api<CardDetail>(`/api/cards/${id}`),
  }),

  /** A card's activity, newest first (cursor pages). */
  cardTransactions: (api: Api, id: string) => ({
    queryKey: queryKeys.cardTransactions(id),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }: { pageParam: string | null }) =>
      api<CardTransactionsResponse>(
        `/api/cards/${id}/transactions${pageParam ? `?${qs({ cursor: pageParam })}` : ""}`,
      ),
    getNextPageParam: (last: CardTransactionsResponse) => last.nextCursor,
  }),

  /** Whether the user joined the cards waitlist (while cards aren't offered). */
  cardWaitlist: (api: Api) => ({
    queryKey: queryKeys.cardWaitlist,
    queryFn: () => api<CardWaitlist>("/api/cards/waitlist"),
  }),

  /** Where the user is in becoming a cardholder (terms, identity check). */
  cardholder: (api: Api) => ({
    queryKey: queryKeys.cardholder,
    queryFn: () => api<CardholderStatus>("/api/cards/cardholder"),
  }),

  /** Stripe.js settings to show a card's details or add it to a wallet. */
  cardRevealConfig: (api: Api) => ({
    queryKey: ["cards", "reveal-config"] as const,
    queryFn: () => api<CardRevealConfig>("/api/cards/reveal-config"),
    staleTime: 60 * 60_000,
  }),

  /** Bank transfers for an account: setup, verification and bank details. */
  bankStatus: (api: Api, accountId: string) => ({
    queryKey: ["bank", accountId] as const,
    queryFn: () => api<BankStatus>(`/api/accounts/${accountId}/bank`),
  }),

  /** Card purchases (MoonPay) for an account: available, and the minimum. */
  onrampStatus: (api: Api, accountId: string | undefined) => ({
    queryKey: ["onramp", accountId ?? ""] as const,
    queryFn: () => api<OnrampStatus>(`/api/accounts/${accountId}/onramp`),
    enabled: Boolean(accountId),
    staleTime: 5 * 60_000,
  }),

  /** The owner's bank accounts to withdraw to. */
  bankAccounts: (api: Api, accountId: string) => ({
    queryKey: ["bankAccounts", accountId] as const,
    queryFn: () =>
      api<BankAccountsResponse>(`/api/accounts/${accountId}/bank/accounts`),
  }),

  /** A withdrawal, polled until the money has left the account. */
  withdrawal: (api: Api, id: string) => ({
    queryKey: ["withdrawal", id] as const,
    queryFn: () => api<Withdrawal>(`/api/withdrawals/${id}`),
    refetchInterval: (query: { state: { data?: Withdrawal } }) =>
      query.state.data?.status === "processing" && !query.state.data.txHash
        ? 3_000
        : false,
  }),

  /** Emailed invoices and receipts, newest first. */
  documents: (api: Api, status: DocumentStatus | null) => ({
    queryKey: [...queryKeys.documents, "list", status ?? "all"] as const,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }: { pageParam: string | null }) => {
      const params = [
        ...(status ? [`status=${status}`] : []),
        ...(pageParam ? [`cursor=${encodeURIComponent(pageParam)}`] : []),
      ];
      return api<DocumentsResponse>(`/api/documents?${params.join("&")}`);
    },
    getNextPageParam: (last: DocumentsResponse) => last.nextCursor,
    // Details appear shortly after a document arrives.
    refetchInterval: (query: {
      state: { data?: { pages: DocumentsResponse[] } };
    }) =>
      query.state.data?.pages.some((p) =>
        p.documents.some((d) => d.reading === "pending"),
      )
        ? 5_000
        : false,
  }),

  documentDetail: (api: Api, id: string) => ({
    queryKey: [...queryKeys.documents, id] as const,
    queryFn: () =>
      api<DocumentDetail>(`/api/documents/${encodeURIComponent(id)}`),
    refetchInterval: (query: { state: { data?: DocumentDetail } }) =>
      query.state.data?.document.reading === "pending" ? 3_000 : false,
  }),

  /** A transaction and, for the sending account's members, its payment history. */
  transactionDetail: (api: Api, id: string) => ({
    queryKey: [...queryKeys.transactionDetail, id] as const,
    queryFn: () =>
      api<TransactionDetail>(`/api/transactions/${encodeURIComponent(id)}`),
  }),

  /** Payments sent from an account, newest first, with who made and approved them. */
  accountActivity: (api: Api, accountId: string) => ({
    queryKey: [...queryKeys.accountActivity, accountId] as const,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }: { pageParam: string | null }) =>
      api<PaymentsPage>(
        `/api/accounts/${accountId}/activity?${qs({ cursor: pageParam })}`,
      ),
    getNextPageParam: (last: PaymentsPage) => last.nextCursor,
  }),

  merchantBalances: (api: Api) => ({
    queryKey: queryKeys.merchantBalances,
    queryFn: () => api<MerchantBalancesResponse>("/api/merchant/balances"),
  }),

  /** Subscriptions to the user's business, newest first. */
  merchantSubscriptions: (api: Api) => ({
    queryKey: queryKeys.merchantSubscriptions,
    queryFn: async () =>
      (await api<MerchantSubscriptionsResponse>("/api/merchant/subscriptions"))
        .subscriptions,
  }),

  /** Subscriptions paid from the user's accounts, newest first. */
  subscriptions: (api: Api) => ({
    queryKey: queryKeys.subscriptions,
    queryFn: async () =>
      (await api<SubscriptionsResponse>("/api/subscriptions")).subscriptions,
  }),

  /** A business's shop page (works signed out). */
  merchantPublic: (api: Api, slug: string) => ({
    queryKey: ["merchant-public", slug] as const,
    queryFn: () =>
      api<{ merchant: MerchantPublic; products: Product[] }>(
        `/api/merchants/${encodeURIComponent(slug)}`,
      ),
    retry: false,
  }),

  /** What a payment link or catalog price asks for (works signed out). */
  checkout: (api: Api, target: CheckoutTarget) => ({
    queryKey: ["checkout", target] as const,
    queryFn: () => api<Checkout>(`/api/checkout?${checkoutQuery(target)}`),
    retry: false,
  }),

  rewards: (api: Api) => ({
    queryKey: queryKeys.rewards,
    queryFn: () => api<RewardsResponse>("/api/rewards"),
  }),

  /** The user's referral link and code, and how their referrals are doing. */
  referrals: (api: Api) => ({
    queryKey: queryKeys.referrals,
    queryFn: () => api<ReferralsResponse>("/api/referrals"),
  }),

  /** Who a referral code belongs to (no sign-in needed). */
  referralPreview: (api: Api, code: string) => ({
    queryKey: ["referral-preview", code] as const,
    queryFn: () =>
      api<ReferralPreview>(`/api/referrals/${encodeURIComponent(code)}`),
    retry: false,
  }),

  /** What blocks deleting the account, and what would be given up. */
  accountDeletion: (api: Api) => ({
    queryKey: queryKeys.accountDeletion,
    queryFn: () => api<AccountDeletionCheck>("/api/account/deletion"),
    staleTime: 0,
  }),

  membership: (api: Api) => ({
    queryKey: queryKeys.membership,
    queryFn: () => api<MembershipResponse>("/api/membership"),
  }),

  /** What buying a membership tier from this account would do. */
  membershipQuote: (api: Api, req: MembershipQuoteRequest | null) => ({
    queryKey: ["membership", "quote", req] as const,
    queryFn: () =>
      api<MembershipQuote>("/api/membership/quote", {
        method: "POST",
        body: JSON.stringify(req),
      }),
    enabled: req !== null,
    retry: false,
    staleTime: 15_000,
  }),

  /** Admin console: profiles and businesses matching `q`. */
  adminSearch: (api: Api, q: string) => ({
    queryKey: [...queryKeys.admin, "search", q] as const,
    queryFn: () => api<AdminSearchResponse>(`/api/admin/search?${qs({ q })}`),
    enabled: q.trim().length >= 2,
  }),

  adminUser: (api: Api, id: string) => ({
    queryKey: [...queryKeys.admin, "user", id] as const,
    queryFn: () =>
      api<AdminUserOverview>(`/api/admin/users/${encodeURIComponent(id)}`),
  }),

  adminMerchant: (api: Api, id: string) => ({
    queryKey: [...queryKeys.admin, "merchant", id] as const,
    queryFn: () =>
      api<AdminMerchantOverview>(
        `/api/admin/merchants/${encodeURIComponent(id)}`,
      ),
  }),

  /** The audit log, newest first. */
  adminActions: (api: Api) => ({
    queryKey: [...queryKeys.admin, "actions"] as const,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }: { pageParam: string | null }) =>
      api<AdminActionsResponse>(
        `/api/admin/actions?${qs({ cursor: pageParam })}`,
      ),
    getNextPageParam: (last: AdminActionsResponse) => last.nextCursor,
  }),

  /** Payments waiting for approval in the user's accounts. */
  pendingPayments: (api: Api) => ({
    queryKey: queryKeys.pendingPayments,
    queryFn: async () =>
      (await api<PaymentsResponse>("/api/payments?status=pending_approval"))
        .payments,
  }),
};

/** Mutation functions plus the query keys to invalidate on success. */
/**
 * Signs a user's payment with their authorization key on this device (Privy's
 * useAuthorizationSignature), returning the signature.
 */
export type PaymentSigner = (bytes: Uint8Array) => Promise<string>;

/**
 * The owner's own payments wait for their signature: signs them on this
 * device and submits the signatures, so Polaris can send them. Other
 * payments (approval queues, members, agents) come back as they are.
 */
async function finishPayment(
  api: Api,
  payment: Payment,
  sign: PaymentSigner | undefined,
): Promise<Payment> {
  const signatures = sign ? await signPayment(payment, sign) : null;
  if (!signatures) return payment;
  return api<Payment>(`/api/payments/${payment.id}/submit`, {
    method: "POST",
    body: JSON.stringify({ signatures }),
  });
}

/** Signs and sends a card's spending allowance, if it still needs one. */
async function approveIssuedCard(
  api: Api,
  card: CardDetail,
  sign: PaymentSigner,
): Promise<CardDetail> {
  if (card.status !== "pending_approval" || !card.signing) return card;
  const signatures = await signPayment(
    { status: "awaiting_signature", signing: card.signing },
    sign,
  );
  if (!signatures) return card;
  return api<CardDetail>(`/api/cards/${card.id}/approve`, {
    method: "POST",
    body: JSON.stringify({ signatures }),
  });
}

/** Waits (setTimeout exists on web and React Native; not in this lib's types). */
const sleep = (ms: number) =>
  new Promise<void>((resolve) =>
    (
      globalThis as unknown as {
        setTimeout: (fn: () => void, ms: number) => unknown;
      }
    ).setTimeout(resolve, ms),
  );

/**
 * Runs `fn`, retrying for a few seconds while Privy's wallet frame is still
 * starting ("Wallet proxy not initialized"), e.g. right after the app loads.
 */
export async function retryWhileStarting<T>(
  fn: () => Promise<T>,
  attempts = 10,
): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (error) {
      const starting = /not initiali[sz]ed|not ready/i.test(String(error));
      if (!starting || i >= attempts) throw error;
      await sleep(1000);
    }
  }
}

/**
 * Brings Polaris's signer on the user's wallets up to date (bound to the
 * current policies): only the owner can change a wallet's signers, so this
 * device signs the update. Does nothing when nothing's due.
 */
export async function syncSigner(
  api: Api,
  sign: PaymentSigner,
): Promise<number> {
  const prepared = await api<SignerUpdates>("/api/signer/prepare", {
    method: "POST",
  });
  if (prepared.items.length === 0) return 0;
  const signatures: { walletId: string; signature: string }[] = [];
  for (const item of prepared.items) {
    signatures.push({
      walletId: item.walletId,
      signature: await sign(base64ToBytes(item.payload)),
    });
  }
  const result = await api<{ updated: number }>("/api/signer", {
    method: "POST",
    body: JSON.stringify({ requestExpiry: prepared.requestExpiry, signatures }),
  });
  return result.updated;
}

/**
 * Turns automatic payments on or off for an account the user owns: Polaris's
 * policy-bound key is added to (or removed from) its wallets, signed on this
 * device (only the owner can change a wallet's signers).
 */
export async function setAutomaticPayments(
  api: Api,
  sign: PaymentSigner,
  accountId: string,
  enable: boolean,
): Promise<void> {
  const target = { accountId, enable };
  const prepared = await api<SignerUpdates>("/api/signer/prepare", {
    method: "POST",
    body: JSON.stringify(target),
  });
  const signatures: { walletId: string; signature: string }[] = [];
  for (const item of prepared.items) {
    signatures.push({
      walletId: item.walletId,
      signature: await sign(base64ToBytes(item.payload)),
    });
  }
  const result = await api<{ updated: number }>("/api/signer", {
    method: "POST",
    body: JSON.stringify({
      ...target,
      requestExpiry: prepared.requestExpiry,
      signatures,
    }),
  });
  if (result.updated !== 1) throw new Error("automatic_payments_failed");
}

export const mutations = {
  setupMerchant: (api: Api) => ({
    mutationFn: (input: MerchantInput) =>
      api<Merchant>("/api/merchant", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    invalidates: [queryKeys.merchant],
  }),

  updateMerchant: (api: Api) => ({
    mutationFn: (input: Partial<MerchantInput>) =>
      api<Merchant>("/api/merchant", {
        method: "PATCH",
        body: JSON.stringify(input),
      }),
    invalidates: [queryKeys.merchant],
  }),

  /** Creates a product, or updates it when `id` is set. */
  saveProduct: (api: Api) => ({
    mutationFn: ({ id, ...input }: ProductInput & { id?: string }) =>
      api<Product>(
        id ? `/api/merchant/products/${id}` : "/api/merchant/products",
        { method: id ? "PATCH" : "POST", body: JSON.stringify(input) },
      ),
    invalidates: [queryKeys.products],
  }),

  createPaymentLink: (api: Api) => ({
    mutationFn: (input: PaymentLinkInput) =>
      api<PaymentLink>("/api/merchant/links", {
        method: "POST",
        body: JSON.stringify(input),
      }),
    invalidates: [queryKeys.paymentLinks],
  }),

  /** Turns a link off (it can't be paid any more) or back on. */
  setPaymentLinkStatus: (api: Api) => ({
    mutationFn: ({ id, active }: { id: string; active: boolean }) =>
      api<PaymentLink>(`/api/merchant/links/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ active }),
      }),
    invalidates: [queryKeys.paymentLinks],
  }),

  checkoutQuote: (api: Api) => ({
    mutationFn: (req: CheckoutRequest) =>
      api<CheckoutQuote>("/api/checkout/quote", {
        method: "POST",
        body: JSON.stringify(req),
      }),
    invalidates: [],
  }),

  pay: (api: Api, sign?: PaymentSigner) => ({
    mutationFn: async (req: CheckoutRequest) => {
      const result = await api<CheckoutResult>("/api/checkout/pay", {
        method: "POST",
        body: JSON.stringify(req),
      });
      return {
        ...result,
        payment: await finishPayment(api, result.payment, sign),
      };
    },
    invalidates: [
      queryKeys.accounts,
      ["account"],
      queryKeys.allTransactions,
      queryKeys.pendingPayments,
      queryKeys.rewards,
      queryKeys.subscriptions,
      ["checkout"],
    ],
  }),

  /** Registers this device for push notifications. */
  registerPushToken: (api: Api) => ({
    mutationFn: (req: RegisterPushTokenRequest) =>
      api<{ ok: true }>("/api/push-tokens", {
        method: "POST",
        body: JSON.stringify(req),
      }),
    invalidates: [],
  }),

  /** Stops push notifications to this device. */
  unregisterPushToken: (api: Api) => ({
    mutationFn: (token: string) =>
      api<{ ok: true }>("/api/push-tokens", {
        method: "DELETE",
        body: JSON.stringify({ token }),
      }),
    invalidates: [],
  }),

  /** Turns a membership's automatic renewal on or off. */
  setMembershipAutoRenew: (api: Api) => ({
    mutationFn: (req: MembershipAutoRenewRequest) =>
      api<MembershipResponse>("/api/membership/auto-renew", {
        method: "POST",
        body: JSON.stringify(req),
      }),
    invalidates: [queryKeys.membership],
  }),

  /** Sends all of a currency's available rewards to one of the user's accounts. */
  redeemRewards: (api: Api) => ({
    mutationFn: (req: RedeemRewardsRequest) =>
      api<RewardsResponse>("/api/rewards/redeem", {
        method: "POST",
        body: JSON.stringify(req),
      }),
    invalidates: [queryKeys.rewards, queryKeys.accounts],
  }),

  /** Enters a friend's referral code (new accounts only). */
  claimReferral: (api: Api) => ({
    mutationFn: (req: ClaimReferralRequest) =>
      api<ReferralsResponse>("/api/referrals/claim", {
        method: "POST",
        body: JSON.stringify(req),
      }),
    invalidates: [queryKeys.referrals, queryKeys.membership],
  }),

  /** Stops a subscription renewing (usable until the paid period ends). */
  cancelSubscription: (api: Api) => ({
    mutationFn: (id: string) =>
      api<Subscription>(`/api/subscriptions/${encodeURIComponent(id)}/cancel`, {
        method: "POST",
      }),
    invalidates: [queryKeys.subscriptions],
  }),

  /** The business ends a customer's subscription now. */
  cancelMerchantSubscription: (api: Api) => ({
    mutationFn: (id: string) =>
      api<MerchantSubscription>(
        `/api/merchant/subscriptions/${encodeURIComponent(id)}/cancel`,
        { method: "POST" },
      ),
    invalidates: [queryKeys.merchantSubscriptions],
  }),

  /** Admin: freeze, ban or reactivate a profile, or switch test/live. */
  adminChangeUser: (api: Api, id: string) => ({
    mutationFn: (change: AdminUserChange) =>
      api<AdminUserOverview>(`/api/admin/users/${encodeURIComponent(id)}`, {
        method: "POST",
        body: JSON.stringify(change),
      }),
    invalidates: [queryKeys.admin],
  }),

  /** Admin: activate, suspend or ban a business. */
  adminChangeMerchant: (api: Api, id: string) => ({
    mutationFn: (change: AdminMerchantChange) =>
      api<AdminMerchantOverview>(
        `/api/admin/merchants/${encodeURIComponent(id)}`,
        { method: "POST", body: JSON.stringify(change) },
      ),
    invalidates: [queryKeys.admin],
  }),

  setPaymentWebhook: (api: Api) => ({
    mutationFn: (url: string) =>
      api<PaymentWebhookResponse>("/api/payment-webhook", {
        method: "PUT",
        body: JSON.stringify({ url }),
      }),
    invalidates: [queryKeys.paymentWebhook],
  }),

  removePaymentWebhook: (api: Api) => ({
    mutationFn: () =>
      api<PaymentWebhookResponse>("/api/payment-webhook", {
        method: "DELETE",
      }),
    invalidates: [queryKeys.paymentWebhook],
  }),

  /** Sends a sample event now. */
  testPaymentWebhook: (api: Api) => ({
    mutationFn: () =>
      api<WebhookAttempt>("/api/payment-webhook/test", { method: "POST" }),
    invalidates: [queryKeys.paymentWebhook],
  }),

  deleteAccount: (api: Api) => ({
    mutationFn: (req: DeleteAccountRequest) =>
      api<{ deleted: true }>("/api/account/delete", {
        method: "POST",
        body: JSON.stringify(req),
      }),
    invalidates: [],
  }),

  buyMembership: (api: Api, sign?: PaymentSigner) => ({
    mutationFn: async (req: MembershipQuoteRequest) => {
      const result = await api<MembershipPurchaseResult>(
        "/api/membership/purchase",
        { method: "POST", body: JSON.stringify(req) },
      );
      return {
        ...result,
        payment: await finishPayment(api, result.payment, sign),
      };
    },
    invalidates: [
      queryKeys.accounts,
      ["account"],
      queryKeys.allTransactions,
      queryKeys.pendingPayments,
      queryKeys.membership,
      queryKeys.rewards,
      queryKeys.me,
    ],
  }),

  createRequest: (api: Api) => ({
    mutationFn: (body: CreateRequestBody) =>
      api<PaymentRequest>("/api/requests", {
        method: "POST",
        body: JSON.stringify(body),
      }),
    invalidates: [
      queryKeys.allRequests,
      queryKeys.allContacts,
      queryKeys.allConversations,
    ],
  }),

  declineRequest: (api: Api) => ({
    mutationFn: (id: string) =>
      api<PaymentRequest>(`/api/requests/${id}/decline`, { method: "POST" }),
    invalidates: [queryKeys.allRequests, queryKeys.allConversations],
  }),

  cancelRequest: (api: Api) => ({
    mutationFn: (id: string) =>
      api<PaymentRequest>(`/api/requests/${id}/cancel`, { method: "POST" }),
    invalidates: [queryKeys.allRequests, queryKeys.allConversations],
  }),

  sendMessage: (api: Api, handle: string) => ({
    mutationFn: (text: string) =>
      api<unknown>(
        `/api/conversations/${encodeURIComponent(handle)}/messages`,
        { method: "POST", body: JSON.stringify({ text }) },
      ),
    invalidates: [queryKeys.conversation(handle), queryKeys.allContacts],
  }),

  markConversationRead: (api: Api, handle: string) => ({
    mutationFn: () =>
      api<unknown>(`/api/conversations/${encodeURIComponent(handle)}/read`, {
        method: "POST",
      }),
    invalidates: [queryKeys.allContacts, queryKeys.notifications],
  }),

  /** Marks the given notifications read, or all of them. */
  markNotificationsRead: (api: Api) => ({
    mutationFn: (ids: string[] | "all") =>
      api<unknown>("/api/notifications/read", {
        method: "POST",
        body: JSON.stringify(ids === "all" ? { all: true } : { ids }),
      }),
    invalidates: [queryKeys.notifications],
  }),

  acceptInvite: (api: Api) => ({
    mutationFn: (inviteId: string) =>
      api<AcceptInviteResponse>(`/api/invites/${inviteId}/accept`, {
        method: "POST",
      }),
    invalidates: [queryKeys.accounts],
  }),

  /** Returns the updated profile; apps put it in the `me` cache (no refetch). */
  updateProfile: (api: Api) => ({
    mutationFn: (req: UpdateProfileRequest) =>
      api<UserProfile>("/api/me", {
        method: "PATCH",
        body: JSON.stringify(req),
      }),
    invalidates: [],
  }),

  /** What sending would do (picks the token and network, checks limits). */
  quote: (api: Api, accountId: string) => ({
    mutationFn: (req: QuoteRequest) =>
      api<Quote>(`/api/accounts/${accountId}/payments/quote`, {
        method: "POST",
        body: JSON.stringify(req),
      }),
    invalidates: [],
  }),

  send: (api: Api, accountId: string, sign?: PaymentSigner) => ({
    mutationFn: async (req: SendRequest) =>
      finishPayment(
        api,
        await api<Payment>(`/api/accounts/${accountId}/send`, {
          method: "POST",
          body: JSON.stringify(req),
        }),
        sign,
      ),
    invalidates: [
      queryKeys.accounts,
      ["account"],
      queryKeys.allTransactions,
      queryKeys.allContacts,
      queryKeys.pendingPayments,
      queryKeys.allRequests,
      queryKeys.allConversations,
    ],
  }),

  /** What converting into another of the user's accounts would do. */
  conversionQuote: (api: Api, accountId: string) => ({
    mutationFn: (req: ConversionQuoteRequest) =>
      api<ConversionQuote>(`/api/accounts/${accountId}/convert/quote`, {
        method: "POST",
        body: JSON.stringify(req),
      }),
    invalidates: [],
  }),

  /**
   * Converts into another of the user's accounts: the owner signs it on this
   * device, then Polaris submits it (it can't without the signatures).
   */
  convert: (api: Api, accountId: string, sign: PaymentSigner) => ({
    mutationFn: async (req: ConvertRequest) => {
      const conversion = await api<Conversion>(
        `/api/accounts/${accountId}/convert`,
        { method: "POST", body: JSON.stringify(req) },
      );
      const signatures = await signPayment(conversion, sign);
      if (!signatures) return conversion;
      return api<Conversion>(`/api/conversions/${conversion.id}/submit`, {
        method: "POST",
        body: JSON.stringify({ signatures }),
      });
    },
    invalidates: [queryKeys.accounts, ["account"], queryKeys.allTransactions],
  }),

  /** Opts into Earn (accepting its terms). */
  earnOptIn: (api: Api) => ({
    mutationFn: () => api<EarnOverview>("/api/earn/opt-in", { method: "POST" }),
    invalidates: [queryKeys.earn],
  }),

  /**
   * Moves money into Earn, back out, or claims rewards, for one account: the
   * owner signs it on this device, then Polaris submits it.
   */
  earn: (
    api: Api,
    accountId: string,
    kind: EarnActionKind,
    sign: PaymentSigner,
  ) => ({
    mutationFn: async (req: EarnAmountRequest = {}) => {
      const action = await api<EarnAction>(
        `/api/accounts/${accountId}/earn/${kind}`,
        { method: "POST", body: JSON.stringify(req) },
      );
      const signatures = await signPayment(action, sign);
      if (!signatures) return action;
      return api<EarnAction>(`/api/earn/actions/${action.id}/submit`, {
        method: "POST",
        body: JSON.stringify({ signatures }),
      });
    },
    invalidates: [
      queryKeys.earn,
      queryKeys.accounts,
      ["account"],
      queryKeys.allTransactions,
    ],
  }),

  /** Joins the cards waitlist, or updates the country or note. */
  joinCardWaitlist: (api: Api) => ({
    mutationFn: (req: JoinCardWaitlistRequest) =>
      api<CardWaitlist>("/api/cards/waitlist", {
        method: "POST",
        body: JSON.stringify(req),
      }),
    invalidates: [queryKeys.cardWaitlist],
  }),

  /** Starts cardholder onboarding, or accepts a step's terms. */
  advanceCardholder: (api: Api) => ({
    mutationFn: (accept: "disclosure" | "bank_terms" | null) =>
      api<CardholderStatus>("/api/cards/cardholder", {
        method: "POST",
        body: JSON.stringify(accept ? { accept } : {}),
      }),
    invalidates: [queryKeys.cardholder],
  }),

  /**
   * Issues a card, then has the owner sign its spending allowance on this
   * device. Without the signature the card exists but can't spend yet
   * (`pending_approval`; `approveCard` finishes it later).
   */
  createCard: (api: Api, sign: PaymentSigner) => ({
    mutationFn: async (req: CreateCardRequest) => {
      const card = await api<CardDetail>("/api/cards", {
        method: "POST",
        body: JSON.stringify(req),
      });
      return approveIssuedCard(api, card, sign);
    },
    invalidates: [queryKeys.cards],
  }),

  /** Signs a card's pending spending allowance on this device. */
  approveCard: (api: Api, id: string, sign: PaymentSigner) => ({
    mutationFn: async () =>
      approveIssuedCard(api, await api<CardDetail>(`/api/cards/${id}`), sign),
    invalidates: [queryKeys.cards],
  }),

  /** Freezes, unfreezes, cancels or renames a card. */
  updateCard: (api: Api, id: string) => ({
    mutationFn: (req: UpdateCardRequest) =>
      api<CardDetail>(`/api/cards/${id}`, {
        method: "PATCH",
        body: JSON.stringify(req),
      }),
    invalidates: [queryKeys.cards],
  }),

  /** Exchanges a Stripe.js nonce for a short-lived key to one card. */
  cardEphemeralKey: (api: Api, id: string) => ({
    mutationFn: (nonce: string) =>
      api<CardEphemeralKeyResponse>(`/api/cards/${id}/ephemeral-key`, {
        method: "POST",
        body: JSON.stringify({ nonce }),
      }),
    invalidates: [],
  }),

  /** Turns down an AI agent's card request. */
  dismissCardRequest: (api: Api) => ({
    mutationFn: (id: string) =>
      api<{ ok: true }>(`/api/cards/requests/${id}/dismiss`, {
        method: "POST",
      }),
    invalidates: [queryKeys.cards],
  }),

  /** Records that the card was added to a phone wallet from Polaris. */
  cardProvisioned: (api: Api, id: string) => ({
    mutationFn: (wallet: CardWallet) =>
      api<{ ok: true }>(`/api/cards/${id}/provisioned`, {
        method: "POST",
        body: JSON.stringify({ wallet }),
      }),
    invalidates: [queryKeys.card(id)],
  }),

  /** Turns bank transfers on for an account (whose money it is: final). */
  setupBank: (api: Api, accountId: string) => ({
    mutationFn: (holder: BankHolder) =>
      api<BankStatus>(`/api/accounts/${accountId}/bank`, {
        method: "POST",
        body: JSON.stringify({ holder }),
      }),
    invalidates: [["bank", accountId]],
  }),

  /** The next verification page to open (`redirectUri`: where to return). */
  startBankVerification: (api: Api, accountId: string) => ({
    mutationFn: (redirectUri?: string) =>
      api<BankVerifyResponse>(`/api/accounts/${accountId}/bank/verify`, {
        method: "POST",
        body: JSON.stringify({ redirectUri }),
      }),
    invalidates: [],
  }),

  /**
   * Starts a card purchase: a signed MoonPay checkout URL, bound to this
   * device's IP address, to open right away.
   */
  startOnramp: (api: Api, accountId: string) => ({
    mutationFn: (amount: number | null) =>
      api<OnrampSession>(`/api/accounts/${accountId}/onramp`, {
        method: "POST",
        body: JSON.stringify({ amount }),
      }),
    invalidates: [],
  }),

  addBankAccount: (api: Api, accountId: string) => ({
    mutationFn: (input: BankAccountInput) =>
      api<BankAccount>(`/api/accounts/${accountId}/bank/accounts`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    invalidates: [["bankAccounts", accountId]],
  }),

  deleteBankAccount: (api: Api, accountId: string) => ({
    mutationFn: (bankAccountId: string) =>
      api<unknown>(
        `/api/accounts/${accountId}/bank/accounts/${encodeURIComponent(bankAccountId)}`,
        { method: "DELETE" },
      ),
    invalidates: [["bankAccounts", accountId]],
  }),

  /**
   * Withdraws to one of the owner's bank accounts: they sign it on this
   * device, then Polaris submits it (it can't without the signature).
   */
  withdraw: (api: Api, accountId: string, sign: PaymentSigner) => ({
    mutationFn: async (req: WithdrawRequest) => {
      const withdrawal = await api<Withdrawal>(
        `/api/accounts/${accountId}/withdraw`,
        { method: "POST", body: JSON.stringify(req) },
      );
      const signatures = await signPayment(withdrawal, sign);
      if (!signatures) return withdrawal;
      return api<Withdrawal>(`/api/withdrawals/${withdrawal.id}/submit`, {
        method: "POST",
        body: JSON.stringify({ signatures }),
      });
    },
    invalidates: [
      queryKeys.accounts,
      ["account"],
      queryKeys.allTransactions,
      ["bank", accountId],
    ],
  }),

  setAutomaticPayments: (api: Api, sign: PaymentSigner, accountId: string) => ({
    mutationFn: (enable: boolean) =>
      setAutomaticPayments(api, sign, accountId, enable),
    invalidates: [queryKeys.account(accountId), queryKeys.membership],
  }),

  createAccount: (api: Api) => ({
    mutationFn: (req: CreateAccountRequest) =>
      api<{ id: string }>("/api/accounts", {
        method: "POST",
        body: JSON.stringify(req),
      }),
    invalidates: [queryKeys.accounts],
  }),

  inviteMember: (api: Api, accountId: string) => ({
    mutationFn: (req: InviteMemberRequest) =>
      api<InviteResult>(`/api/accounts/${accountId}/members`, {
        method: "POST",
        body: JSON.stringify(req),
      }),
    invalidates: [queryKeys.account(accountId)],
  }),

  /** Removes a team member, AI agent, or pending invite (which stops its link). */
  removeMember: (api: Api, accountId: string) => ({
    mutationFn: (memberId: string) =>
      api<unknown>(
        `/api/accounts/${accountId}/members/${encodeURIComponent(memberId)}`,
        { method: "DELETE" },
      ),
    invalidates: [queryKeys.account(accountId), queryKeys.agents],
  }),

  /**
   * Changes an agent account (its per-payment cap, or taking the agent's key
   * off the wallets): the owner signs it on this device, then it applies.
   */
  changeAgentAccount: (api: Api, accountId: string, sign: PaymentSigner) => ({
    mutationFn: async (
      change:
        | { type: "cap"; perPaymentCap: string | null }
        | { type: "removeSigner" },
    ) => {
      const req = await api<OwnerSignatureRequest>(
        `/api/accounts/${accountId}/agent/prepare`,
        { method: "POST", body: JSON.stringify({ change }) },
      );
      const signed = await signOwnerRequest(req, sign);
      return api<AccountDetail>(`/api/accounts/${accountId}/agent`, {
        method: "POST",
        body: JSON.stringify({ change, ...signed }),
      });
    },
    invalidates: [queryKeys.accounts, queryKeys.account(accountId)],
  }),

  /** Disconnects an agent account's agent (it can't pay any more). */
  disconnectAccountAgent: (api: Api, accountId: string) => ({
    mutationFn: () =>
      api<{ ok: true }>(`/api/accounts/${accountId}/agent`, {
        method: "DELETE",
      }),
    invalidates: [
      queryKeys.accounts,
      queryKeys.account(accountId),
      queryKeys.agents,
    ],
  }),

  setApprovalPolicy: (api: Api, accountId: string) => ({
    mutationFn: (policy: ApprovalPolicy | null) =>
      api<unknown>(`/api/accounts/${accountId}/approval-policy`, {
        method: "PUT",
        body: JSON.stringify(policy),
      }),
    invalidates: [queryKeys.account(accountId)],
  }),

  updateAgentLimits: (api: Api, agentId: string) => ({
    mutationFn: ({
      accountId,
      ...limits
    }: UpdateAgentLimitsRequest & { accountId: string }) =>
      api<unknown>(`/api/agents/${agentId}/accounts/${accountId}`, {
        method: "PATCH",
        body: JSON.stringify(limits),
      }),
    invalidates: [queryKeys.agents, ["account"]],
  }),

  removeAgentFromAccount: (api: Api, agentId: string) => ({
    mutationFn: (accountId: string) =>
      api<unknown>(`/api/agents/${agentId}/accounts/${accountId}`, {
        method: "DELETE",
      }),
    invalidates: [queryKeys.agents, ["account"]],
  }),

  revokeAgent: (api: Api) => ({
    mutationFn: (agentId: string) =>
      api<unknown>(`/api/agents/${agentId}`, { method: "DELETE" }),
    invalidates: [queryKeys.agents, ["account"]],
  }),

  removeAttachment: (api: Api) => ({
    mutationFn: (id: string) =>
      api<unknown>(`/api/attachments/${id}`, { method: "DELETE" }),
    invalidates: [queryKeys.transactionDetail],
  }),

  updateDocument: (api: Api, id: string) => ({
    mutationFn: (change: UpdateDocumentRequest) =>
      api<DocumentDetail>(`/api/documents/${encodeURIComponent(id)}`, {
        method: "PATCH",
        body: JSON.stringify(change),
      }),
    invalidates: [queryKeys.documents, queryKeys.transactionDetail],
  }),

  /** Reads a document's details again after it failed. */
  readDocument: (api: Api, id: string) => ({
    mutationFn: () =>
      api<DocumentDetail>(`/api/documents/${encodeURIComponent(id)}/read`, {
        method: "POST",
      }),
    invalidates: [queryKeys.documents],
  }),

  /** Pays an approved document by bank transfer (signed on this device). */
  payDocument: (api: Api, id: string, sign: PaymentSigner) => ({
    mutationFn: async (req: PayDocumentRequest) => {
      const withdrawal = await api<Withdrawal>(
        `/api/documents/${encodeURIComponent(id)}/pay`,
        { method: "POST", body: JSON.stringify(req) },
      );
      const signatures = await signPayment(withdrawal, sign);
      if (!signatures) return withdrawal;
      return api<Withdrawal>(`/api/withdrawals/${withdrawal.id}/submit`, {
        method: "POST",
        body: JSON.stringify({ signatures }),
      });
    },
    invalidates: [
      queryKeys.documents,
      queryKeys.accounts,
      ["account"],
      ["bank"],
      queryKeys.allTransactions,
    ],
  }),

  approvePayment: (api: Api) => ({
    mutationFn: (paymentId: string) =>
      api<Payment>(`/api/payments/${paymentId}/approve`, { method: "POST" }),
    invalidates: [
      queryKeys.pendingPayments,
      queryKeys.accounts,
      ["account"],
      queryKeys.allTransactions,
      queryKeys.transactionDetail,
      queryKeys.accountActivity,
    ],
  }),

  rejectPayment: (api: Api) => ({
    mutationFn: (paymentId: string) =>
      api<Payment>(`/api/payments/${paymentId}/reject`, { method: "POST" }),
    invalidates: [
      queryKeys.pendingPayments,
      queryKeys.transactionDetail,
      queryKeys.accountActivity,
    ],
  }),
};
