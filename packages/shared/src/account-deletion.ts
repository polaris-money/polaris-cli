import type { AssetId, NetworkId } from "./assets";
import type { Tier } from "./fees";
import type { RewardBalance } from "./merchants";

/** Something that has to be resolved before the account can be deleted. */
export type DeletionBlocker =
  /** An account the user owns still holds money (any asset). */
  | {
      kind: "balance";
      accountId: string;
      accountName: string;
      balances: { asset: AssetId; network: NetworkId; amount: string }[];
    }
  /** The balance couldn't be checked; try again later. */
  | { kind: "balance_unknown"; accountId: string; accountName: string }
  /** Payments waiting for approval, on the user's accounts or sent by them. */
  | { kind: "pending_payments"; count: number }
  /** Business sales not paid out yet, or a payout in progress. */
  | { kind: "business_unsettled"; count: number }
  /** A membership payment still going through. */
  | { kind: "membership_pending" };

export interface AccountDeletionCheck {
  blockers: DeletionBlocker[];
  /** Given up on deletion (no refund). */
  forfeits: {
    membership: { tier: Tier; expiresAt: string | null } | null;
    rewards: RewardBalance[];
  };
  /** Signed in with Apple: the app confirms with Apple to revoke access. */
  appleLinked: boolean;
}

export interface DeleteAccountRequest {
  /** From Sign in with Apple (iOS), to revoke the app's Apple access. */
  appleAuthorizationCode?: string;
}
