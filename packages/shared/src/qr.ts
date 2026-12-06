import {
  type AssetId,
  CURRENCIES,
  type Currency,
  findToken,
  getNetworkByCaip2,
  type NetworkId,
  type NetworkMode,
} from "./assets";
import { fromRaw, isDecimal } from "./money";
import { addressFamily } from "./payments";
import { normalizeUsername, USERNAME_RE } from "./users";

// No URL / URLSearchParams here: React Native's versions are incomplete.

/** `a=1&b=x%20y` → { a: "1", b: "x y" } (first value wins). */
function parseQuery(query: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const pair of (query ?? "").split("&")) {
    if (!pair) continue;
    const [k, v = ""] = pair.split("=");
    try {
      const key = decodeURIComponent(k.replace(/\+/g, " "));
      if (!(key in out)) out[key] = decodeURIComponent(v.replace(/\+/g, " "));
    } catch {
      // Malformed escape: skip the pair.
    }
  }
  return out;
}

/** Hosts whose /pay links are Polaris payment links. */
export const PAYMENT_LINK_HOSTS = ["www.polaris.money", "polaris.money"];

export interface PaymentLinkParams {
  amount?: string;
  currency?: Currency;
  note?: string;
}

/**
 * A personal payment link: `/pay/@username`, optionally with an amount,
 * currency and note. Works in any browser, and opens the app when installed.
 */
export function paymentLinkPath(
  username: string,
  params: PaymentLinkParams = {},
): string {
  const qs = (["amount", "currency", "note"] as const)
    .filter((k) => params[k])
    .map((k) => `${k}=${encodeURIComponent(params[k] as string)}`)
    .join("&");
  return `/pay/@${username}${qs ? `?${qs}` : ""}`;
}

/** What a scanned QR code asks for. */
export type PaymentQr =
  | ({ kind: "polaris"; username: string } & PaymentLinkParams)
  /** A merchant's stored payment link (`/l/{id}`). */
  | { kind: "link"; linkId: string }
  /** A merchant's shop (`/m/{slug}`). */
  | { kind: "merchant"; slug: string }
  | {
      kind: "address";
      address: string;
      family: "evm" | "solana";
      network?: NetworkId;
      asset?: AssetId;
      amount?: string;
    };

const asCurrency = (v: string | undefined): Currency | undefined =>
  CURRENCIES.find((c) => c === v?.toUpperCase());

const decimal = (v: string | undefined): string | undefined =>
  v && isDecimal(v) ? v : undefined;

/**
 * `/pay/@username`, `/l/{id}` or `/m/{slug}` (with an optional locale prefix)
 * on one of `hosts`.
 */
function parsePolarisLink(text: string, hosts: string[]): PaymentQr | null {
  const url = text.match(/^https?:\/\/([^/?#]+)(\/[^?#]*)?(?:\?([^#]*))?/i);
  if (!url || !hosts.includes(url[1].toLowerCase())) return null;
  const path = url[2] ?? "";
  const link = path.match(/^(?:\/[A-Za-z-]+)?\/l\/([A-Za-z0-9]{8,40})\/?$/);
  if (link) return { kind: "link", linkId: link[1] };
  const shop = path.match(/^(?:\/[A-Za-z-]+)?\/m\/([a-z0-9-]{3,30})\/?$/);
  if (shop) return { kind: "merchant", slug: shop[1] };
  const match = path.match(/^(?:\/[A-Za-z-]+)?\/pay\/(@?[^/]+)\/?$/);
  if (!match) return null;
  let username: string;
  try {
    username = normalizeUsername(decodeURIComponent(match[1]));
  } catch {
    return null;
  }
  if (!USERNAME_RE.test(username)) return null;
  const params = parseQuery(url[3]);
  return {
    kind: "polaris",
    username,
    amount: decimal(params.amount),
    currency: asCurrency(params.currency),
    note: params.note?.slice(0, 140) || undefined,
  };
}

/** EIP-681: `ethereum:<address>[@chainId][/transfer?address=…&uint256=…]` or `?value=`. */
function parseEip681(text: string, mode: NetworkMode): PaymentQr | null {
  const m = text.match(
    /^ethereum:(?:pay-)?(0x[0-9a-fA-F]{40})(?:@(\d+))?(?:\/(\w+))?(?:\?(.*))?$/,
  );
  if (!m) return null;
  const [, target, chainId, fn, query] = m;
  const params = parseQuery(query);
  const network = chainId
    ? getNetworkByCaip2(mode, `eip155:${chainId}`)?.id
    : undefined;
  if (fn === "transfer") {
    const to = params.address;
    if (!to || addressFamily(to) !== "evm") return null;
    const token = network ? findToken(mode, network, target) : undefined;
    const raw = params.uint256;
    return {
      kind: "address",
      address: to,
      family: "evm",
      network,
      asset: token?.asset,
      amount:
        token && raw && /^\d+$/.test(raw)
          ? fromRaw(BigInt(raw), token.decimals)
          : undefined,
    };
  }
  if (addressFamily(target) !== "evm") return null;
  const value = params.value;
  return {
    kind: "address",
    address: target,
    family: "evm",
    network,
    ...(value &&
      /^\d+$/.test(value) && {
        asset: "eth" as const,
        amount: fromRaw(BigInt(value), 18),
      }),
  };
}

/** Solana Pay: `solana:<recipient>?amount=1.5&spl-token=<mint>`. */
function parseSolanaPay(text: string, mode: NetworkMode): PaymentQr | null {
  const m = text.match(/^solana:([1-9A-HJ-NP-Za-km-z]{32,44})(?:\?(.*))?$/);
  if (!m || addressFamily(m[1]) !== "solana") return null;
  const params = parseQuery(m[2]);
  const mint = params["spl-token"] ?? null;
  const token = findToken(mode, "solana", mint);
  return {
    kind: "address",
    address: m[1],
    family: "solana",
    network: "solana",
    asset: token?.asset,
    amount: token ? decimal(params.amount) : undefined,
  };
}

/**
 * Reads a scanned QR code: a Polaris payment link, a plain wallet address,
 * an EIP-681 `ethereum:` request or a Solana Pay `solana:` request. Null when
 * it isn't a payment code.
 */
export function parsePaymentQr(
  data: string,
  mode: NetworkMode,
  hosts: string[] = PAYMENT_LINK_HOSTS,
): PaymentQr | null {
  const text = data.trim();
  const polaris = parsePolarisLink(text, hosts);
  if (polaris) return polaris;
  if (text.startsWith("ethereum:")) return parseEip681(text, mode);
  if (text.startsWith("solana:")) return parseSolanaPay(text, mode);
  const family = addressFamily(text);
  return family ? { kind: "address", address: text, family } : null;
}
