import type { Transaction } from "./accounts";
import { ASSETS } from "./assets";
import type { AttachmentType } from "./attachments";
import {
  type BankAccountInput,
  normalizeIban,
  validateBankAccountInput,
  type Withdrawal,
} from "./banking";
import { compareDecimals, isDecimal } from "./money";

/**
 * Invoices and receipts emailed to a user (receipts+ana@…). They're
 * attachments with an owner: private to that user until assigned to a
 * transaction, when the account's members see the file too.
 */

/** Tags before the username in document addresses. */
export const DOCUMENT_TAGS = ["receipts", "docs"] as const;
export type DocumentTag = (typeof DOCUMENT_TAGS)[number];

/** Larger than uploads: email doesn't go through a request body. */
export const DOCUMENT_MAX_BYTES = 20 * 1024 * 1024;
/** How long deleted documents can be restored. */
export const DOCUMENT_TRASH_DAYS = 30;

export const DOCUMENT_STATUSES = [
  /** Just arrived: nobody has looked at it. */
  "inbox",
  /** The details were checked. */
  "verified",
  /** OK to pay. */
  "approved",
  "rejected",
  "paid",
  /** Kept for DOCUMENT_TRASH_DAYS, then erased. */
  "deleted",
] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];

/** What each status can be changed to, most likely first. */
export const DOCUMENT_TRANSITIONS: Record<
  DocumentStatus,
  readonly DocumentStatus[]
> = {
  inbox: ["verified", "rejected", "deleted"],
  verified: ["approved", "rejected", "deleted"],
  approved: ["paid", "verified", "rejected", "deleted"],
  rejected: ["inbox", "deleted"],
  paid: ["approved", "deleted"],
  deleted: ["inbox"],
};

export const canChangeDocument = (from: DocumentStatus, to: DocumentStatus) =>
  DOCUMENT_TRANSITIONS[from].includes(to);

export const DOCUMENT_TYPES = ["invoice", "receipt", "other"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

/** How the document asks to be paid. */
export const DOCUMENT_BANK_TYPES = ["sepa", "us", "swift", "other"] as const;
export type DocumentBankType = (typeof DOCUMENT_BANK_TYPES)[number];

/** Text fields and their longest value. */
export const DOCUMENT_TEXT_FIELDS = {
  number: 80,
  senderName: 100,
  senderEmail: 200,
  senderPhone: 40,
  /** VAT, tax or company registration number. */
  senderTaxId: 60,
  street: 100,
  city: 100,
  state: 40,
  postalCode: 20,
  /** ISO 3166-1 alpha-3. */
  country: 3,
  bankName: 100,
  iban: 42,
  bic: 11,
  accountNumber: 40,
  routingNumber: 20,
  /** Anything else an international transfer needs. */
  otherBankDetails: 300,
} as const;
export type DocumentTextField = keyof typeof DOCUMENT_TEXT_FIELDS;

export const DOCUMENT_DATE_FIELDS = [
  "documentDate",
  "dueDate",
  /** When it was paid (receipts). */
  "paymentDate",
] as const;
export type DocumentDateField = (typeof DOCUMENT_DATE_FIELDS)[number];

/** What was read from a document. Null: not on it. Dates are YYYY-MM-DD. */
export type DocumentFields = {
  type: DocumentType;
  /** Decimal strings. */
  netAmount: string | null;
  totalAmount: string | null;
  /** ISO 4217, e.g. "EUR". */
  currency: string | null;
  bankType: DocumentBankType | null;
} & Record<DocumentTextField, string | null> &
  Record<DocumentDateField, string | null>;

const oneOf = <T extends string>(list: readonly T[], value: unknown) =>
  list.includes(value as T) ? (value as T) : null;

function cleanDate(value: unknown): string | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return null;
  }
  const date = new Date(`${value}T00:00:00Z`);
  return Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, 10) !== value
    ? null
    : value;
}

function cleanAmount(value: unknown): string | null {
  const text = typeof value === "number" ? String(value) : value;
  if (typeof text !== "string") return null;
  const amount = text.trim();
  return amount.length <= 20 &&
    /^\d+(\.\d{1,4})?$/.test(amount) &&
    isDecimal(amount)
    ? amount
    : null;
}

/** Characters nobody types: controls, and ones that hide or reorder text. */
const HIDDEN = /[\p{Cc}\p{Cf}]/gu;

/**
 * Untrusted input (the model's answer, or a user's edit) as fields: anything
 * malformed becomes null.
 */
export function cleanDocumentFields(input: unknown): DocumentFields {
  const raw = (input && typeof input === "object" ? input : {}) as Record<
    string,
    unknown
  >;
  const text = {} as Record<DocumentTextField, string | null>;
  for (const key of Object.keys(DOCUMENT_TEXT_FIELDS) as DocumentTextField[]) {
    const value = raw[key];
    text[key] =
      typeof value === "string"
        ? value
            .replace(HIDDEN, " ")
            .replace(/\s+/g, " ")
            .trim()
            .slice(0, DOCUMENT_TEXT_FIELDS[key]) || null
        : null;
  }
  for (const key of ["iban", "bic"] as const) {
    text[key] = text[key]?.replace(/\s/g, "").toUpperCase() || null;
  }
  const country = text.country?.toUpperCase() ?? "";
  text.country = /^[A-Z]{3}$/.test(country) ? country : null;
  const currency =
    typeof raw.currency === "string" ? raw.currency.trim().toUpperCase() : "";
  return {
    type: oneOf(DOCUMENT_TYPES, raw.type) ?? "other",
    netAmount: cleanAmount(raw.netAmount),
    totalAmount: cleanAmount(raw.totalAmount),
    currency: /^[A-Z]{3}$/.test(currency) ? currency : null,
    bankType: oneOf(DOCUMENT_BANK_TYPES, raw.bankType),
    ...text,
    documentDate: cleanDate(raw.documentDate),
    dueDate: cleanDate(raw.dueDate),
    paymentDate: cleanDate(raw.paymentDate),
  };
}

/** Whether an IBAN's check digits are right (catches misread characters). */
export function ibanChecksumOk(iban: string): boolean {
  const value = iban.replace(/\s/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(value)) return false;
  let rest = 0;
  for (const c of value.slice(4) + value.slice(0, 4)) {
    for (const d of Number.parseInt(c, 36).toString()) {
      rest = (rest * 10 + Number(d)) % 97;
    }
  }
  return rest === 1;
}

/** Lowercase letters and digits only, without accents: "Café, S.L." → "cafesl". */
export const nameKey = (value: string) =>
  value
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]/gu, "");

/**
 * What makes two documents the same one, whatever the file: type, sender,
 * number, date, currency and total. Hashed by the server. Null when too
 * little was read to tell.
 */
export function documentIdentity(f: DocumentFields): string | null {
  if (!f.totalAmount || !f.senderName || !(f.number || f.documentDate)) {
    return null;
  }
  return [
    f.type,
    nameKey(f.senderName),
    f.number ? nameKey(f.number) : "",
    f.documentDate ?? "",
    f.currency ?? "",
    // "12.50" and "12.5" are the same total.
    f.totalAmount.replace(/(\.\d*?)0+$/, "$1").replace(/\.$/, ""),
  ].join("|");
}

/** Whether it's an unpaid document Polaris can pay (`payment` in detail). */
export const isPayable = (f: DocumentFields | null): boolean =>
  (f?.currency === "EUR" || f?.currency === "USD") &&
  f.totalAmount !== null &&
  compareDecimals(f.totalAmount, "0") > 0;

export interface PolarisDocument {
  id: string;
  name: string;
  contentType: AttachmentType;
  size: number;
  status: DocumentStatus;
  /** Reading the details: still going, done, or given up. */
  reading: "pending" | "done" | "failed";
  fields: DocumentFields | null;
  /** An earlier document that's the same one. */
  duplicateOf: string | null;
  /** Who emailed it. */
  from: string | null;
  /** Whether the sending domain vouched for that address (DMARC). */
  fromVerified: boolean;
  transactionId: string | null;
  /** How it got its transaction. */
  matchedBy: "auto" | "user" | "payment" | null;
  /** A bank payment for it is on its way. */
  paying: boolean;
  createdAt: string;
}

/** GET /api/documents */
export interface DocumentsResponse {
  documents: PolarisDocument[];
  nextCursor: string | null;
  /** Where to email documents; empty until the user has a username. */
  addresses: string[];
}

/** GET /api/documents/{id} */
export interface DocumentDetail {
  document: PolarisDocument;
  transaction: Transaction | null;
  /** Transactions it could belong to, likeliest first (when unassigned). */
  suggestions: Transaction[];
  /** The latest bank payment for it. */
  payment: Withdrawal | null;
}

/** PATCH /api/documents/{id}: one change at a time. */
export type UpdateDocumentRequest =
  | { status: DocumentStatus }
  | { fields: DocumentFields }
  /** Null takes it off its transaction. */
  | { transactionId: string | null };

/** A supplier's bank account: a business needs a VAT or registration number. */
export type SupplierInput = {
  kind: "business" | "individual";
  /** Businesses only. */
  businessId?: string;
  bankAccount: BankAccountInput;
};

/** POST /api/documents/{id}/pay: from one of the user's own accounts. */
export interface PayDocumentRequest {
  accountId: string;
  amount: string;
  supplier: SupplierInput;
}

/** The `Documents` message key explaining an error code. */
export function documentErrorKey(code: string) {
  switch (code) {
    case "invalid_supplier":
      return "errorSupplier";
    case "already_paying":
      return "errorPaying";
    case "not_approved":
      return "errorNotApproved";
    case "too_many_files":
      return "errorTooMany";
    default:
      return "errorGeneric";
  }
}

// ── Finding a document's transaction ────────────────────────────────────────

const DAY_MS = 86_400_000;
/** A transaction this close to the document's date needs no name to match. */
const CLOSE_DAYS = 3;
/** Paid a little before the document was made, or up to two months after. */
export const MATCH_DAYS_BEFORE = 7;
export const MATCH_DAYS_AFTER = 60;

/** The date a document's payment is looked for around. */
export const matchDate = (f: DocumentFields, receivedAt: string) =>
  f.paymentDate ?? f.documentDate ?? receivedAt.slice(0, 10);

export type MatchCandidate = Pick<
  Transaction,
  | "id"
  | "asset"
  | "amount"
  | "status"
  | "note"
  | "occurredAt"
  | "counterpartyUser"
  | "counterpartyMerchant"
  | "counterpartyBank"
>;

/**
 * Transactions for exactly the document's total, likeliest first. `sure` is
 * the one to assign without asking: the only one that names the sender (or
 * the document's number), or else the only one there is, within days of it.
 */
export function matchTransactions<T extends MatchCandidate>(
  f: DocumentFields,
  receivedAt: string,
  transactions: T[],
): { ranked: T[]; sure: T | null } {
  const { totalAmount: total, currency } = f;
  if (!total || !currency || compareDecimals(total, "0") <= 0) {
    return { ranked: [], sure: null };
  }
  const reference = Date.parse(`${matchDate(f, receivedAt)}T12:00:00Z`);
  const dated = Boolean(f.paymentDate ?? f.documentDate);
  const sender = nameKey(f.senderName ?? "");
  const number = nameKey(f.number ?? "");
  const candidates = transactions
    .filter(
      (tx) =>
        tx.status !== "failed" &&
        ASSETS[tx.asset].currency === currency &&
        compareDecimals(tx.amount, total) === 0,
    )
    .map((tx) => {
      const days = (Date.parse(tx.occurredAt) - reference) / DAY_MS;
      const names = [
        tx.counterpartyMerchant?.name,
        tx.counterpartyBank?.name,
        tx.counterpartyUser?.displayName,
        tx.note,
      ].map((n) => nameKey(n ?? ""));
      const named = names.some(
        (n) =>
          (sender.length >= 4 && n.includes(sender)) ||
          (n.length >= 4 && sender.includes(n)) ||
          (number.length >= 4 && n.includes(number)),
      );
      return { tx, days, named };
    })
    .filter((c) => c.days >= -MATCH_DAYS_BEFORE && c.days <= MATCH_DAYS_AFTER)
    .sort(
      (a, b) =>
        Number(b.named) - Number(a.named) ||
        Math.abs(a.days) - Math.abs(b.days),
    );
  const named = candidates.filter((c) => c.named);
  const only =
    named.length === 1
      ? named[0]
      : candidates.length === 1 &&
          dated &&
          Math.abs(candidates[0].days) <= CLOSE_DAYS + 0.5
        ? candidates[0]
        : null;
  return { ranked: candidates.map((c) => c.tx), sure: only?.tx ?? null };
}

// ── Screens (web and app) ───────────────────────────────────────────────────

/** The `Documents` message key for changing a status. */
export function documentActionKey(from: DocumentStatus, to: DocumentStatus) {
  if (from === "paid" && to === "approved") return "action_unpaid";
  if (from === "approved" && to === "verified") return "action_unapprove";
  if (from === "deleted") return "action_restore";
  return `action_${to}` as const;
}

/** What someone can do with a document now, most likely first. */
export function documentActions(d: PolarisDocument): readonly DocumentStatus[] {
  // Paid through Polaris: the record stays.
  if (d.paying || d.matchedBy === "payment") return [];
  return DOCUMENT_TRANSITIONS[d.status];
}

/** Whether to offer paying it by bank transfer. */
export const canPayDocument = (d: PolarisDocument): boolean =>
  d.status === "approved" &&
  !d.paying &&
  !d.transactionId &&
  isPayable(d.fields);

/** The payment form: every field as typed. */
export interface SupplierForm {
  kind: SupplierInput["kind"];
  businessId: string;
  ownerName: string;
  bankName: string;
  iban: string;
  bic: string;
  routingNumber: string;
  accountNumber: string;
  checkingOrSavings: "checking" | "savings";
  street: string;
  city: string;
  state: string;
  postalCode: string;
  country: string;
}

/** The form filled in from what was read. */
export const supplierForm = (f: DocumentFields | null): SupplierForm => ({
  kind: "business",
  businessId: f?.senderTaxId ?? "",
  ownerName: f?.senderName ?? "",
  bankName: f?.bankName ?? "",
  iban: f?.iban ?? "",
  bic: f?.bic ?? "",
  routingNumber: f?.routingNumber ?? "",
  accountNumber: f?.accountNumber ?? "",
  checkingOrSavings: "checking",
  street: f?.street ?? "",
  city: f?.city ?? "",
  state: f?.state ?? "",
  postalCode: f?.postalCode ?? "",
  country: f?.country ?? "",
});

/** The form as a request, or null while something's missing or wrong. */
export function supplierInput(
  f: SupplierForm,
  currency: "USD" | "EUR",
): SupplierInput | null {
  const common = {
    ownerName: f.ownerName.trim(),
    ...(f.bankName.trim() && { bankName: f.bankName.trim() }),
  };
  const bankAccount: BankAccountInput =
    currency === "USD"
      ? {
          type: "us",
          ...common,
          routingNumber: f.routingNumber.replace(/\D/g, ""),
          accountNumber: f.accountNumber.replace(/\D/g, ""),
          checkingOrSavings: f.checkingOrSavings,
          address: {
            street: f.street.trim(),
            city: f.city.trim(),
            state: f.state.trim(),
            postalCode: f.postalCode.trim(),
            country: f.country.trim().toUpperCase(),
          },
        }
      : {
          type: "iban",
          ...common,
          iban: normalizeIban(f.iban),
          bic: f.bic.replace(/\s/g, "").toUpperCase(),
        };
  const businessId = f.businessId.trim();
  if (
    validateBankAccountInput(bankAccount) ||
    (bankAccount.type === "iban" && !ibanChecksumOk(bankAccount.iban)) ||
    (f.kind === "business" && !businessId)
  ) {
    return null;
  }
  return {
    kind: f.kind,
    bankAccount,
    ...(f.kind === "business" && { businessId }),
  };
}

/** The details in the order they're shown and edited. */
export const DOCUMENT_FORM_FIELDS = [
  "number",
  "netAmount",
  "totalAmount",
  "currency",
  "documentDate",
  "dueDate",
  "paymentDate",
  "senderName",
  "senderTaxId",
  "senderEmail",
  "senderPhone",
  "street",
  "city",
  "state",
  "postalCode",
  "country",
  "bankName",
  "iban",
  "bic",
  "accountNumber",
  "routingNumber",
  "otherBankDetails",
] as const satisfies readonly Exclude<
  keyof DocumentFields,
  "type" | "bankType"
>[];
export type DocumentFormField = (typeof DOCUMENT_FORM_FIELDS)[number];

const DECIMAL_COMMA = /^\d+,\d{1,2}$/;

/** What's typed in a field, tidied: "12,50" is a common way to write 12.50. */
export const documentFieldValue = (key: DocumentFormField, value: string) =>
  (key === "netAmount" || key === "totalAmount") &&
  DECIMAL_COMMA.test(value.trim())
    ? value.trim().replace(",", ".")
    : value;
