import type { Currency, NetworkId } from "./assets";

/** 3–20 characters: lowercase letters, digits and underscores, starting with a letter. */
export const USERNAME_RE = /^[a-z][a-z0-9_]{2,19}$/;
export const USERNAME_MAX = 20;
export const DISPLAY_NAME_MAX = 40;

/** Usernames nobody can claim (support impersonation, routes, brand, mail). */
export const RESERVED_USERNAMES: ReadonlySet<string> = new Set([
  "abuse",
  "accounts",
  "admin",
  "administrator",
  "api",
  "app",
  "billing",
  "contact",
  "docs",
  "forwarded",
  "hello",
  "help",
  "info",
  "legal",
  "me",
  "money",
  "noreply",
  "official",
  "polaris",
  "polarismoney",
  "postmaster",
  "press",
  "privacy",
  "receipts",
  "root",
  "security",
  "send",
  "settings",
  "staff",
  "support",
  "system",
  "team",
]);

/** "@Ana " → "ana". */
export function normalizeUsername(value: string): string {
  return value.trim().replace(/^@/, "").toLowerCase();
}

export function isValidUsername(username: string): boolean {
  return USERNAME_RE.test(username) && !RESERVED_USERNAMES.has(username);
}

export function isValidDisplayName(name: string): boolean {
  const trimmed = name.trim();
  return trimmed.length >= 1 && trimmed.length <= DISPLAY_NAME_MAX;
}

/**
 * A valid username built from a name or an email local part
 * ("Ana Souza" → "anasouza", "jo.ão-99" → "joao99"). Not checked for
 * availability or reserved names.
 */
export function suggestUsername(base: string): string {
  let name = base
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "")
    .replace(/^[^a-z]+/, "");
  if (name.length < 3) name = `user${name}`;
  return name.slice(0, USERNAME_MAX);
}

/** The public face of a Polaris user (never includes the email). */
export interface PublicUser {
  id: string;
  username: string;
  displayName: string;
}

/** The latest thing that happened with a contact (Payments list). */
export type ContactPreview =
  | { kind: "text"; fromMe: boolean; text: string }
  | {
      kind: "request" | "payment";
      fromMe: boolean;
      amount: string;
      currency: Currency;
    };

/** A preview without `fromMe` (stored once, per chat, with who did it). */
export type PreviewContent = ContactPreview extends infer P
  ? P extends ContactPreview
    ? Omit<P, "fromMe">
    : never
  : never;

/** Someone the user has paid, been paid by, or chatted with. */
export type Contact = (
  | { kind: "user"; user: PublicUser }
  | { kind: "address"; address: string; network: NetworkId }
) & {
  /** Latest activity (payment or chat). */
  lastAt: string;
  count: number;
  preview: ContactPreview | null;
  /** New chat activity since the user last opened it. */
  unread: boolean;
};

/** Contacts matching typed text: name or username contains it, or an address starts with it. */
export function filterContacts(contacts: Contact[], q: string): Contact[] {
  const query = q.trim().toLowerCase();
  if (!query) return contacts;
  const handle = normalizeUsername(query);
  return contacts.filter((c) =>
    c.kind === "user"
      ? c.user.displayName.toLowerCase().includes(query) ||
        (handle !== "" && c.user.username.includes(handle))
      : c.address.toLowerCase().startsWith(query),
  );
}

/** GET /api/contacts?q= */
export interface ContactsResponse {
  /** History contacts matching `q`, most recent first. */
  contacts: Contact[];
  /** A Polaris user whose username or email exactly matches `q`. */
  match: PublicUser | null;
}

/** Body of PATCH /api/me. */
export interface UpdateProfileRequest {
  username?: string;
  displayName?: string;
}
