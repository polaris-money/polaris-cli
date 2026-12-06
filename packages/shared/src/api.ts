import type { Locale } from "@polaris/i18n";
import type { NetworkMode } from "./assets";
import type { Tier } from "./fees";

/**
 * active: normal. frozen: can sign in, see everything and receive money, but
 * can't send, pay or start anything new. banned: locked out.
 */
export type UserStatus = "active" | "frozen" | "banned";

export interface UserWallet {
  /** Privy wallet ID (needed for server-side signing), if available. */
  privyWalletId: string | null;
  address: string;
  chainType: string;
}

/** A Polaris user, as returned by GET/POST /api/me. Timestamps are ISO 8601. */
export interface UserProfile {
  /** Privy user ID (did:privy:...). Also the Firestore document ID in `users`. */
  id: string;
  email: string | null;
  /** Unique @handle others can find you by (assigned on first login). */
  username: string | null;
  displayName: string | null;
  wallets: UserWallet[];
  locale: Locale | null;
  /** Membership level (sets the reward on merchant payments). */
  tier: Tier;
  status: UserStatus;
  /** Test (testnets, no real money) or live (mainnets). Set by Polaris. */
  networkMode: NetworkMode;
  /** Can open the admin console. */
  isAdmin: boolean;
  createdAt: string;
  lastSeenAt: string;
}

/** Body of POST /api/me. */
export interface SyncUserRequest {
  locale?: string;
  /** A referral code from the link the user signed up through (new users only). */
  referralCode?: string;
}
