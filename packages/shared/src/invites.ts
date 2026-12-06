import type { Limit, Member, Role } from "./accounts";
import type { Currency } from "./assets";

/** Invite links work once, for this many days. */
export const INVITE_TTL_DAYS = 14;

export type InviteStatus = "pending" | "accepted" | "revoked" | "expired";

/** Result of inviting a team member: the pending member and the invite link. */
export interface InviteResult {
  member: Member;
  invite: {
    id: string;
    url: string;
    /** Whether the invite email went out (false when not requested or it failed). */
    emailSent: boolean;
  };
}

/** What the invite page shows (GET /api/invites/{id}; no sign-in needed). */
export interface InvitePreview {
  id: string;
  status: InviteStatus;
  accountName: string;
  currency: Currency;
  inviterName: string;
  /** Name the inviter gave the invitee. */
  name: string;
  role: Role;
  perTransactionLimit: Limit | null;
  monthlyLimit: Limit | null;
  expiresAt: string;
}

/** POST /api/invites/{id}/accept */
export interface AcceptInviteResponse {
  accountId: string;
}

/** Path of an invite link (locale-prefixed except for English). */
export function invitePath(id: string, locale: string): string {
  return locale === "en" ? `/invite/${id}` : `/${locale}/invite/${id}`;
}
