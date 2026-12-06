/**
 * Exact decimal arithmetic on strings via BigInt. Amounts are never floats.
 * A "decimal string" is like "1234.56" (optional leading "-").
 */

const DECIMAL_RE = /^-?\d+(\.\d+)?$/;

export function isDecimal(value: unknown): value is string {
  return typeof value === "string" && DECIMAL_RE.test(value);
}

/** Converts a raw integer amount in smallest units to a decimal string. */
export function fromRaw(raw: string | bigint, decimals: number): string {
  const value = BigInt(raw);
  const negative = value < 0n;
  const digits = (negative ? -value : value)
    .toString()
    .padStart(decimals + 1, "0");
  const whole = digits.slice(0, digits.length - decimals);
  const fraction = digits.slice(digits.length - decimals).replace(/0+$/, "");
  return `${negative ? "-" : ""}${whole}${fraction ? `.${fraction}` : ""}`;
}

/** Converts a decimal string to raw smallest units. Throws if it has too many decimals. */
export function toRaw(amount: string, decimals: number): bigint {
  if (!isDecimal(amount)) throw new Error(`Invalid decimal: ${amount}`);
  const negative = amount.startsWith("-");
  const [whole, fraction = ""] = amount.replace("-", "").split(".");
  if (fraction.length > decimals) {
    throw new Error(`Too many decimals in ${amount} (max ${decimals})`);
  }
  const raw = BigInt(whole + fraction.padEnd(decimals, "0"));
  return negative ? -raw : raw;
}

const SCALE = 18;

export function addDecimals(...values: string[]): string {
  return fromRaw(
    values.reduce((sum, v) => sum + toRaw(v, SCALE), 0n),
    SCALE,
  );
}

/** Multiplies two decimal strings (e.g. amount x price), truncated to 18 decimals. */
export function mulDecimals(a: string, b: string): string {
  return fromRaw(
    (toRaw(a, SCALE) * toRaw(b, SCALE)) / 10n ** BigInt(SCALE),
    SCALE,
  );
}

/** Rounds a decimal string to `places` decimals (half up). */
export function roundDecimal(value: string, places: number): string {
  const raw = toRaw(value, SCALE);
  const factor = 10n ** BigInt(SCALE - places);
  const half = factor / 2n;
  const rounded = raw >= 0n ? (raw + half) / factor : -((-raw + half) / factor);
  return fromRaw(rounded, places);
}

export function compareDecimals(a: string, b: string): number {
  const diff = toRaw(a, SCALE) - toRaw(b, SCALE);
  return diff === 0n ? 0 : diff > 0n ? 1 : -1;
}

/** Divides two decimal strings, truncated to 18 decimals. Throws on division by zero. */
export function divDecimals(a: string, b: string): string {
  const divisor = toRaw(b, SCALE);
  if (divisor === 0n) throw new Error("Division by zero");
  return fromRaw((toRaw(a, SCALE) * 10n ** BigInt(SCALE)) / divisor, SCALE);
}
