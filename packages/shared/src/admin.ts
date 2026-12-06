import type { UserStatus } from "./api";
import type { Currency, NetworkMode } from "./assets";
import type { Tier } from "./fees";
import type { MerchantStatus } from "./merchants";

// Super admin console (web): profiles, businesses and the audit log.

/** A profile in search results. */
export interface AdminUserRow {
  id: string;
  username: string | null;
  displayName: string | null;
  email: string | null;
  status: UserStatus;
  networkMode: NetworkMode;
  deleted: boolean;
  createdAt: string;
}

/** A business in search results. */
export interface AdminMerchantRow {
  id: string;
  slug: string;
  name: string;
  ownerId: string;
  status: MerchantStatus;
  verified: boolean;
  createdAt: string;
}

export interface AdminSearchResponse {
  users: AdminUserRow[];
  merchants: AdminMerchantRow[];
}

export type AdminActionType = "user_status" | "user_mode" | "merchant_status";

/** One entry of the audit log. */
export interface AdminAction {
  id: string;
  type: AdminActionType;
  admin: { id: string; name: string | null };
  target: { kind: "user" | "merchant"; id: string; name: string | null };
  from: string;
  to: string;
  reason: string;
  at: string;
}

export interface AdminActionsResponse {
  actions: AdminAction[];
  nextCursor: string | null;
}

/** Why a profile can't switch between test and live right now. */
export type ModeSwitchBlocker =
  | "pending_payments"
  | "subscriptions"
  | "subscribers"
  | "unpaid_sales"
  | "payout_in_progress"
  | "membership_pending";

/** Everything the console shows about one profile. */
export interface AdminUserOverview {
  user: AdminUserRow & {
    statusReason: string | null;
    tier: Tier;
    lastSeenAt: string | null;
  };
  accounts: {
    id: string;
    name: string;
    currency: Currency;
    role: string;
    networkMode: NetworkMode;
    members: number;
    /** In the account's mode; null when it couldn't be read. */
    balance: string | null;
    status: "open" | "closed";
  }[];
  merchant: AdminMerchantRow | null;
  agents: { id: string; name: string; status: string }[];
  /** Empty when switching test/live is allowed. */
  modeBlockers: ModeSwitchBlocker[];
  actions: AdminAction[];
  /** Who referred them, and how many people they referred. */
  referrals: { referredBy: AdminUserRow | null; count: number };
}

export interface AdminMerchantOverview {
  merchant: AdminMerchantRow & {
    description: string | null;
    owner: AdminUserRow | null;
  };
  actions: AdminAction[];
}

/** POST /api/admin/users/{id}: one change, with the reason (required). */
export type AdminUserChange =
  | { status: UserStatus; reason: string }
  | { networkMode: NetworkMode; reason: string };

/** POST /api/admin/merchants/{id}. */
export interface AdminMerchantChange {
  status: Exclude<MerchantStatus, "closed">;
  reason: string;
}

export const ADMIN_REASON_MAX = 500;
