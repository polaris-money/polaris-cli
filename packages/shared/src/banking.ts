import type { AssetId, Currency, NetworkId, NetworkMode } from "./assets";
import type { PaymentSigning } from "./payments";

/**
 * Bank transfers in and out of accounts ("Add money → Bank transfer" and
 * "Withdraw"), through Privy's fiat flows (Bridge). Identity checks (KYC for
 * people, KYB for businesses) happen on Bridge's hosted pages.
 *
 * An account's wallets are attributed once to whoever the money belongs to:
 * the owner personally, or their business. That can't be changed later.
 */

export type BankHolder = "personal" | "business";

/** Where a bank deposit lands, and what Privy calls the asset there. */
export interface BankDepositRoute {
  network: NetworkId;
  asset: AssetId;
  privyAsset: string;
}

/** A balance a withdrawal can spend (Privy's payout sources). */
export interface BankPayoutSource {
  network: NetworkId;
  asset: AssetId;
  privyAsset: string;
}

interface BankCurrency {
  /** Privy/Bridge currency code. */
  fiat: "usd" | "eur";
  /** Bridge endorsement that unlocks this currency's rails. */
  endorsement: string;
  deposit: BankDepositRoute;
  /** In order of preference (Tempo first). */
  payout: BankPayoutSource[];
}

/**
 * The currencies with bank transfers, on mainnet only: Bridge has no
 * testnets (its sandbox runs against mainnet chains without moving money).
 */
export const BANK_CURRENCIES: Partial<Record<Currency, BankCurrency>> = {
  USD: {
    fiat: "usd",
    endorsement: "base",
    deposit: { network: "tempo", asset: "usdc", privyAsset: "usdc" },
    payout: [
      { network: "tempo", asset: "usdc", privyAsset: "usdc_e" },
      { network: "tempo", asset: "ousd", privyAsset: "ousd" },
      { network: "base", asset: "usdc", privyAsset: "usdc" },
      { network: "solana", asset: "usdc", privyAsset: "usdc" },
      { network: "ethereum", asset: "usdc", privyAsset: "usdc" },
      { network: "ethereum", asset: "usdt", privyAsset: "usdt" },
    ],
  },
  EUR: {
    fiat: "eur",
    endorsement: "sepa",
    deposit: { network: "base", asset: "eurc", privyAsset: "eurc" },
    payout: [
      { network: "base", asset: "eurc", privyAsset: "eurc" },
      { network: "solana", asset: "eurc", privyAsset: "eurc" },
      { network: "ethereum", asset: "eurc", privyAsset: "eurc" },
    ],
  },
};

/** Whether an account can move money to and from banks. */
export function bankAvailable(mode: NetworkMode, currency: Currency): boolean {
  return mode === "mainnet" && BANK_CURRENCIES[currency] !== undefined;
}

/**
 * Where identity checks stand, simplified from Bridge's statuses:
 * not_started → (incomplete) → in_review → approved, or rejected.
 */
export type BankVerificationStatus =
  | "not_started"
  | "incomplete"
  | "in_review"
  | "approved"
  | "rejected";

/** Bank details to send a transfer to (fields depend on the currency). */
export interface BankDepositDetails {
  currency: Currency;
  beneficiaryName: string | null;
  bankName: string | null;
  bankAddress: string | null;
  /** US accounts. */
  accountNumber: string | null;
  routingNumber: string | null;
  /** SEPA accounts. */
  iban: string | null;
  bic: string | null;
  /** Rails it accepts, e.g. ["ach_push", "wire"] or ["sepa"]. */
  rails: string[];
}

/** GET /api/accounts/{id}/bank */
export interface BankStatus {
  /** False for currencies or networks without bank transfers. */
  available: boolean;
  /** Who the account is attributed to; null until set up. */
  holder: BankHolder | null;
  /** The owner's business, which can be chosen as the holder. */
  business: { name: string } | null;
  /** Null until set up. */
  verification: {
    status: BankVerificationStatus;
    /** Why Bridge rejected it, when it did. */
    reasons: string[];
  } | null;
  /** Once verified. Null while the bank account is being opened. */
  deposit: BankDepositDetails | null;
  /** Whether the caller can set this up and withdraw (owners). */
  canManage: boolean;
  /** Most one withdrawal can take (largest balance it can pay out from). */
  withdrawable: string;
}

/** POST /api/accounts/{id}/bank */
export interface BankSetupRequest {
  holder: BankHolder;
}

/** POST /api/accounts/{id}/bank/verify: the next page to open. */
export interface BankVerifyResponse {
  url: string;
}

export type BankAccountType = "us" | "iban";

/** A bank account withdrawals can go to (its owner's own). */
export interface BankAccount {
  id: string;
  currency: Currency;
  type: BankAccountType;
  ownerName: string;
  bankName: string | null;
  last4: string | null;
}

/** GET /api/accounts/{id}/bank/accounts */
export interface BankAccountsResponse {
  bankAccounts: BankAccount[];
}

/** POST /api/accounts/{id}/bank/accounts */
export type BankAccountInput =
  | {
      type: "us";
      ownerName: string;
      bankName?: string;
      accountNumber: string;
      routingNumber: string;
      checkingOrSavings: "checking" | "savings";
      address: {
        street: string;
        city: string;
        state: string;
        postalCode: string;
        /** ISO 3166-1 alpha-3, e.g. "USA". */
        country: string;
      };
    }
  | {
      type: "iban";
      ownerName: string;
      bankName?: string;
      iban: string;
      bic: string;
    };

/** SEPA countries: IBAN prefix (ISO alpha-2) → ISO alpha-3. */
const SEPA_COUNTRIES: Record<string, string> = {
  AD: "AND",
  AT: "AUT",
  BE: "BEL",
  BG: "BGR",
  CH: "CHE",
  CY: "CYP",
  CZ: "CZE",
  DE: "DEU",
  DK: "DNK",
  EE: "EST",
  ES: "ESP",
  FI: "FIN",
  FR: "FRA",
  GB: "GBR",
  GI: "GIB",
  GR: "GRC",
  HR: "HRV",
  HU: "HUN",
  IE: "IRL",
  IS: "ISL",
  IT: "ITA",
  LI: "LIE",
  LT: "LTU",
  LU: "LUX",
  LV: "LVA",
  MC: "MCO",
  MT: "MLT",
  NL: "NLD",
  NO: "NOR",
  PL: "POL",
  PT: "PRT",
  RO: "ROU",
  SE: "SWE",
  SI: "SVN",
  SK: "SVK",
  SM: "SMR",
  VA: "VAT",
};

/** An IBAN without spaces, uppercased. */
export const normalizeIban = (iban: string) =>
  iban.replace(/\s+/g, "").toUpperCase();

/** The bank's country (ISO alpha-3) from a SEPA IBAN, or null. */
export const ibanCountry = (iban: string): string | null =>
  SEPA_COUNTRIES[normalizeIban(iban).slice(0, 2)] ?? null;

/** POST /api/accounts/{id}/withdraw */
export interface WithdrawRequest {
  bankAccountId: string;
  /** Decimal string in the account's currency. */
  amount: string;
}

export type WithdrawalStatus =
  /** Waiting for the owner's signature (see `signing`). */
  | "awaiting_signature"
  /** Sent; the bank transfer settles in a few business days. */
  | "processing"
  | "completed"
  | "failed";

export interface Withdrawal {
  id: string;
  accountId: string;
  accountName: string;
  currency: Currency;
  amount: string;
  bankAccount: { name: string; last4: string | null };
  network: NetworkId;
  status: WithdrawalStatus;
  txHash: string | null;
  explorerUrl: string | null;
  error: string | null;
  /** The document it pays, for supplier payments. */
  documentId: string | null;
  createdAt: string;
  /** While it waits for the owner (to them only). */
  signing?: PaymentSigning | null;
}

/** Minimum withdrawal, in the account's currency (Bridge rejects tiny ones). */
export const MIN_WITHDRAWAL = "1";

/** Basic checks, before Bridge validates the details. */
export function validateBankAccountInput(
  input: BankAccountInput,
): "invalid_bank_account" | null {
  const text = (v: unknown, max = 100) =>
    typeof v === "string" && v.trim().length > 0 && v.trim().length <= max;
  if (!text(input.ownerName)) return "invalid_bank_account";
  if (input.type === "us") {
    const a = input.address;
    if (
      !/^\d{9}$/.test(input.routingNumber) ||
      !/^\d{4,17}$/.test(input.accountNumber) ||
      (input.checkingOrSavings !== "checking" &&
        input.checkingOrSavings !== "savings") ||
      !a ||
      !text(a.street) ||
      !text(a.city) ||
      !text(a.state, 40) ||
      !text(a.postalCode, 20) ||
      !/^[A-Z]{3}$/.test(a.country)
    ) {
      return "invalid_bank_account";
    }
    return null;
  }
  if (input.type === "iban") {
    const iban = normalizeIban(input.iban ?? "");
    if (
      !/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(iban) ||
      !ibanCountry(iban) ||
      !/^[A-Z0-9]{8}([A-Z0-9]{3})?$/.test((input.bic ?? "").toUpperCase())
    ) {
      return "invalid_bank_account";
    }
    return null;
  }
  return "invalid_bank_account";
}

/** The `Bank` message key explaining an API error code. */
export function bankErrorKey(
  code: string,
):
  | "errorInsufficient"
  | "errorTooSmall"
  | "errorNotVerified"
  | "errorBankAccount"
  | "errorNoBusiness"
  | "errorExpired"
  | "errorFrozen"
  | "errorGeneric" {
  switch (code) {
    case "insufficient_funds":
      return "errorInsufficient";
    case "amount_too_small":
      return "errorTooSmall";
    case "not_verified":
    case "not_set_up":
      return "errorNotVerified";
    case "invalid_bank_account":
      return "errorBankAccount";
    case "no_business":
      return "errorNoBusiness";
    case "signature_expired":
      return "errorExpired";
    case "account_frozen":
    case "account_banned":
      return "errorFrozen";
    default:
      return "errorGeneric";
  }
}
