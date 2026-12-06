import {
  createPrivateKey,
  createPublicKey,
  generateKeyPairSync,
  sign,
} from "node:crypto";
import { chmodSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { type Api, base64ToBytes, type Payment } from "@polaris/shared";
import { credentialsPath } from "./credentials";

/**
 * The CLI's own signing key (P-256), one per Polaris server. With an agent
 * account, its payments need this key's signature: Polaris prepares each
 * payment, the CLI signs it here, and Polaris submits it. Privy checks the
 * signature against the account's agent policy, so neither Polaris nor the
 * CLI can pay alone. Only the public half ever leaves this machine.
 *
 * Kept in keys.json next to credentials.json, readable only by you (and kept
 * when you log out, so reconnecting finds the same agent account).
 */
type KeyStore = Record<string, { privateKey: string }>;

const keysPath = () => join(dirname(credentialsPath()), "keys.json");

function readKeys(): KeyStore {
  try {
    return JSON.parse(readFileSync(keysPath(), "utf8")) as KeyStore;
  } catch {
    return {};
  }
}

function writeKeys(store: KeyStore): void {
  const path = keysPath();
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  writeFileSync(path, `${JSON.stringify(store, null, 2)}\n`, { mode: 0o600 });
  chmodSync(path, 0o600);
}

function privateKeyFor(baseUrl: string) {
  const stored = readKeys()[baseUrl]?.privateKey;
  if (stored) {
    return createPrivateKey({
      key: Buffer.from(stored, "base64"),
      format: "der",
      type: "pkcs8",
    });
  }
  const { privateKey } = generateKeyPairSync("ec", {
    namedCurve: "prime256v1",
  });
  writeKeys({
    ...readKeys(),
    [baseUrl]: {
      privateKey: privateKey
        .export({ type: "pkcs8", format: "der" })
        .toString("base64"),
    },
  });
  return privateKey;
}

/** This CLI's public key for `baseUrl` (base64 DER SPKI), made on first use. */
export function signerPublicKey(baseUrl: string): string {
  return createPublicKey(privateKeyFor(baseUrl))
    .export({ type: "spki", format: "der" })
    .toString("base64");
}

/** ECDSA P-256 / SHA-256 over Privy's request payload, base64 DER. */
function signPayload(baseUrl: string, payload: Uint8Array): string {
  return sign("sha256", payload, privateKeyFor(baseUrl)).toString("base64");
}

/**
 * Finishes a payment that waits for this CLI's signature (an agent account
 * paying): signs what Polaris prepared and submits it. Anything else comes
 * back as it is.
 */
export async function signIfNeeded(
  api: Api,
  baseUrl: string,
  payment: Payment,
): Promise<Payment> {
  if (payment.status !== "awaiting_signature" || !payment.signing) {
    return payment;
  }
  const signatures = payment.signing.payloads.map((p) =>
    signPayload(baseUrl, base64ToBytes(p)),
  );
  return api<Payment>(
    `/api/payments/${encodeURIComponent(payment.id)}/submit`,
    {
      method: "POST",
      body: JSON.stringify({ signatures }),
    },
  );
}
