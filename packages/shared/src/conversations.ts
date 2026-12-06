import type { Transaction } from "./accounts";
import type { NetworkId } from "./assets";
import type { PaymentRequest } from "./requests";
import type { Contact, PublicUser } from "./users";

/** One entry in a chat with a contact, newest first in responses. */
export type TimelineItem =
  | { kind: "message"; id: string; at: string; fromMe: boolean; text: string }
  | { kind: "request"; id: string; at: string; request: PaymentRequest }
  | { kind: "transaction"; id: string; at: string; transaction: Transaction };

/** GET /api/conversations/{handle} */
export interface ConversationResponse {
  other:
    | { kind: "user"; user: PublicUser }
    | { kind: "address"; address: string; network: NetworkId | null };
  /** Newest first. */
  items: TimelineItem[];
  /** Pass as `before` for older items. */
  nextCursor: string | null;
}

/** Chat ID for two users: the sorted IDs joined. */
export function pairId(a: string, b: string): string {
  return [a, b].sort().join("__");
}

/** URL handle for a contact: "@username" or the wallet address. */
export function contactHandle(contact: Contact): string {
  return contact.kind === "user"
    ? `@${contact.user.username}`
    : contact.address;
}

/**
 * Merges newest-first timelines (messages, requests, transactions), dropping
 * duplicates, and keeps the newest `limit`. `more` tells whether any source
 * may have older items.
 */
export function mergeTimeline(
  sources: { items: TimelineItem[]; full: boolean }[],
  limit: number,
): { items: TimelineItem[]; more: boolean } {
  const seen = new Set<string>();
  const all = sources
    .flatMap((s) => s.items)
    .filter((i) => {
      const key = `${i.kind}:${i.id}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => b.at.localeCompare(a.at));
  return {
    items: all.slice(0, limit),
    more: all.length > limit || sources.some((s) => s.full),
  };
}
