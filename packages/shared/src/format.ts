import { ASSETS, type AssetId, type Currency } from "./assets";

/** The number options we use; a subset both next-intl and use-intl accept. */
export interface MoneyFormatOptions {
  style?: "currency";
  currency?: string;
  minimumFractionDigits?: number;
  maximumFractionDigits?: number;
}

/** Matches `useFormatter()` from both next-intl and use-intl. */
export interface NumberFormatter {
  number(value: number, options?: MoneyFormatOptions): string;
}

const FIAT = new Set<Currency>(["USD", "EUR"]);
const CRYPTO_DECIMALS: Record<string, number> = { ETH: 6, BTC: 8, SOL: 4 };

/** Locale-aware money formatting. Inputs are decimal strings from the API. */
export function createMoney(format: NumberFormatter) {
  return {
    /** A rate in basis points as a locale number, e.g. 150 → "1.5" / "1,5" (messages add the %). */
    bps: (bps: number) =>
      format.number(bps / 100, { maximumFractionDigits: 2 }),
    usd: (value: string) =>
      format.number(Number(value), { style: "currency", currency: "USD" }),
    /** USD without cents when whole: "$49", "$5,000", but "$2,349.51". */
    usdShort: (value: string) =>
      format.number(Number(value), {
        style: "currency",
        currency: "USD",
        minimumFractionDigits: Number.isInteger(Number(value)) ? 0 : 2,
      }),
    /** An amount in an account currency (fiat as currency, crypto with its code). */
    currency: (value: string, currency: Currency) =>
      FIAT.has(currency)
        ? format.number(Number(value), { style: "currency", currency })
        : `${format.number(Number(value), { maximumFractionDigits: CRYPTO_DECIMALS[currency] ?? 6 })} ${currency}`,
    /** An exchange rate in `currency`: fiat to 4 decimals ("€0.8571"). */
    rate: (value: string, currency: Currency) =>
      FIAT.has(currency)
        ? format.number(Number(value), {
            style: "currency",
            currency,
            minimumFractionDigits: 4,
            maximumFractionDigits: 4,
          })
        : `${format.number(Number(value), { maximumFractionDigits: 8 })} ${currency}`,
    /** An amount of a specific asset, e.g. "12.50 USDC". */
    asset: (value: string, asset: AssetId) => {
      const info = ASSETS[asset];
      const digits = info.stablecoin
        ? 2
        : (CRYPTO_DECIMALS[info.currency] ?? 6);
      return `${format.number(Number(value), {
        minimumFractionDigits: info.stablecoin ? 2 : 0,
        maximumFractionDigits: digits,
      })} ${info.symbol}`;
    },
  };
}

export type Money = ReturnType<typeof createMoney>;

/**
 * The currency sign for an amount input: "$" or "€" (placed where the locale
 * puts it), or the code after the number for crypto ("0.5 ETH").
 */
export function currencyAffix(
  currency: Currency,
  locale: string,
): { symbol: string; prefix: boolean } {
  if (!FIAT.has(currency)) return { symbol: currency, prefix: false };
  const fallback = { symbol: currency === "EUR" ? "€" : "$", prefix: true };
  let format: Intl.NumberFormat;
  try {
    format = new Intl.NumberFormat(locale, {
      style: "currency",
      currency,
      currencyDisplay: "narrowSymbol",
    });
  } catch {
    return fallback; // engines without narrowSymbol
  }
  // Hermes (React Native) has no formatToParts: read the formatted text.
  if (typeof format.formatToParts !== "function") {
    const text = format.format(1);
    const symbol = text.replace(/[\d.,\s\u00a0\u202f]/g, "");
    if (!symbol) return fallback;
    return { symbol, prefix: text.indexOf(symbol) < text.search(/\d/) };
  }
  const parts = format.formatToParts(1);
  const at = parts.findIndex((p) => p.type === "currency");
  const first = parts.findIndex((p) => p.type === "integer");
  return { symbol: parts[at]?.value ?? currency, prefix: at < first };
}

/** Initials for a display name or email ("Ana Souza" → "AS"). */
export function nameInitials(name: string | null | undefined): string {
  const words = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (words.length > 1) return (words[0][0] + words[1][0]).toUpperCase();
  return initials(name);
}

/** Decimal places an amount input accepts for a currency (fiat 2, crypto more). */
export function amountDecimals(currency: Currency): number {
  return FIAT.has(currency) ? 2 : (CRYPTO_DECIMALS[currency] ?? 6);
}

/** Shortcut shares of a balance offered next to an amount field. */
export const AMOUNT_SHARES = [25, 50, 75, 100] as const;

/**
 * `percent` of `balance`, rounded down to `decimals` places, as amount-field
 * text ("" for nothing, so the field shows its placeholder).
 */
export function amountShare(
  balance: string,
  percent: number,
  decimals: number,
): string {
  if (!/^\d+(\.\d+)?$/.test(balance) || percent <= 0) return "";
  const [whole, fraction = ""] = balance.split(".");
  const digits = fraction.slice(0, decimals).padEnd(decimals, "0");
  const raw = (BigInt(whole + digits) * BigInt(percent)) / 100n;
  if (raw === 0n) return "";
  const text = raw.toString().padStart(decimals + 1, "0");
  const cut = text.length - decimals;
  const frac = text.slice(cut).replace(/0+$/, "");
  return frac ? `${text.slice(0, cut)}.${frac}` : text.slice(0, cut);
}

/**
 * Cleans typed or pasted amount text: "," becomes ".", one decimal point,
 * at most `decimals` places, no leading zeros ("007" → "7", ".5" → "0.5").
 */
export function sanitizeAmount(input: string, decimals: number): string {
  const text = input.replace(/,/g, ".").replace(/[^\d.]/g, "");
  const dot = text.indexOf(".");
  let whole = dot === -1 ? text : text.slice(0, dot);
  const fraction =
    dot === -1
      ? null
      : text
          .slice(dot + 1)
          .replace(/\./g, "")
          .slice(0, decimals);
  whole = whole.replace(/^0+(?=\d)/, "");
  if (fraction === null || decimals === 0) return whole;
  return `${whole || "0"}.${fraction}`;
}

/** Applies a keypad key ("0"–"9", ".", or "back") to an amount. */
export function pressAmountKey(
  amount: string,
  key: string,
  decimals: number,
): string {
  if (key === "back") return amount.slice(0, -1);
  if (key === "." && amount.includes(".")) return amount;
  // Sanitizing drops keys that don't fit (a third decimal, a leading zero).
  return sanitizeAmount(amount + key, decimals);
}

/** 0x1234…abcd */
export function shortAddress(address: string, chars = 4): string {
  if (address.length <= chars * 2 + 3) return address;
  const head = address.startsWith("0x") ? chars + 2 : chars;
  return `${address.slice(0, head)}…${address.slice(-chars)}`;
}

export function initials(email: string | null | undefined): string {
  const name = email?.split("@")[0] ?? "";
  const parts = name.split(/[._-]+/).filter(Boolean);
  const letters =
    parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2);
  return letters.toUpperCase() || "?";
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
