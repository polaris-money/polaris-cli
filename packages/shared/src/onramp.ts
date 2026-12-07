import type { AssetId, Currency, NetworkId, NetworkMode } from "./assets";

/**
 * Buying with a card, Apple Pay or Google Pay ("Add money → Card"), through
 * MoonPay's hosted checkout. MoonPay checks the buyer's identity and charges
 * its own fee; Polaris adds none.
 *
 * MoonPay has no EURC on the networks we use and no testnet deliveries on
 * Tempo or Base, so this is for USD accounts on mainnet only.
 */

/** Where a purchase can land: one of the account's own USDC deployments. */
export interface OnrampRoute {
  network: NetworkId;
  asset: AssetId;
  /** MoonPay's currency code (its contract is the token in our registry). */
  moonpayCode: string;
}

interface OnrampCurrency {
  /**
   * In order of preference. The buyer gets the first one MoonPay sells in
   * their country (and US state): USDC.e on Tempo isn't sold in the EEA or
   * Canada, so buyers there get USDC on Base (same address).
   */
  routes: OnrampRoute[];
  /** MoonPay's minimum purchase, in the account's currency. */
  minAmount: number;
}

export const ONRAMP_CURRENCIES: Partial<Record<Currency, OnrampCurrency>> = {
  USD: {
    routes: [
      { network: "tempo", asset: "usdc", moonpayCode: "usdce_tempo" },
      { network: "base", asset: "usdc", moonpayCode: "usdc_base" },
      { network: "ethereum", asset: "usdc", moonpayCode: "usdc" },
    ],
    minAmount: 5,
  },
};

/** Whether an account's currency and mode allow card purchases. */
export function onrampAvailable(
  mode: NetworkMode,
  currency: Currency,
): boolean {
  return mode === "mainnet" && ONRAMP_CURRENCIES[currency] !== undefined;
}

/** Card purchases for an account (GET /api/accounts/:id/onramp). */
export interface OnrampStatus {
  /** For this account and the buyer's country (MoonPay's limits). */
  available: boolean;
  /** Where the purchase would land (null when unavailable). */
  network: NetworkId | null;
  /** Minimum purchase, in the account's currency (0 when unavailable). */
  minAmount: number;
}

/** A started purchase: open `url` (MoonPay's checkout) to pay. */
export interface OnrampSession {
  id: string;
  url: string;
  /** Where the checkout sends the buyer when done (apps close it there). */
  redirectUrl: string;
}

/** Shown on deposits that came from a card purchase. */
export interface TransactionOnramp {
  provider: "moonpay";
  /** MoonPay's payment method, e.g. "credit_debit_card" or "apple_pay". */
  paymentMethod: string | null;
}
