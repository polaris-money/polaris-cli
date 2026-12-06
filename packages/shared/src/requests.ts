import type { Currency } from "./assets";
import { compareDecimals, isDecimal } from "./money";
import { NOTE_MAX } from "./payments";
import type { PublicUser } from "./users";

export type RequestStatus = "pending" | "paid" | "declined" | "cancelled";

/** A payment request, seen by the requester ("outgoing") or the payer ("incoming"). */
export interface PaymentRequest {
  id: string;
  direction: "incoming" | "outgoing";
  requester: PublicUser;
  /** Null while the payer (asked by email) hasn't signed up yet. */
  payer: PublicUser | null;
  payerEmail: string | null;
  /** The requester's receiving account (only shown to the requester). */
  accountName: string | null;
  currency: Currency;
  amount: string;
  note: string | null;
  status: RequestStatus;
  paymentId: string | null;
  createdAt: string;
  respondedAt: string | null;
}

export type RequestTarget =
  | { type: "user"; userId: string }
  | { type: "email"; email: string };

/** POST /api/requests: ask someone for money, paid into `accountId`. */
export interface CreateRequestBody {
  to: RequestTarget;
  accountId: string;
  /** Decimal string in the account currency. */
  amount: string;
  note?: string;
  /** Language of the email to people not on Polaris yet. */
  locale?: string;
}

/** GET /api/requests?status=pending */
export interface PendingRequestsResponse {
  incoming: PaymentRequest[];
  outgoing: PaymentRequest[];
}

/** What the request email link shows (works signed out). */
export interface RequestPreview {
  id: string;
  status: RequestStatus;
  requester: PublicUser;
  currency: Currency;
  amount: string;
  note: string | null;
}

export function validateRequestBody(
  body: Pick<CreateRequestBody, "amount" | "note">,
): "invalid_amount" | "invalid_note" | null {
  if (!isDecimal(body.amount) || compareDecimals(body.amount, "0") <= 0) {
    return "invalid_amount";
  }
  if (body.note !== undefined && body.note.trim().length > NOTE_MAX) {
    return "invalid_note";
  }
  return null;
}
